import api, { route } from '@forge/api';
import { extractAcceptanceCriteria } from '../core/adf.js';
import { readiness } from '../core/readiness.js';
import { analyzeCodeSubmission } from '../core/codeAnalyzer.js';
import { loadGraphSnapshot, upsertArtifactNode } from '../db/graphRepository.js';
import { listPolicies, seedDefaultPolicies, appendProvenanceEntry, verifyStoredLedgerIntegrity } from '../db/ledgerRepository.js';
import { broadcastLiveEvent } from '../db/concurrencyRepository.js';
import { syncVerificationToTeamworkGraph } from '../triggers/twgConnector.js';

export async function isAdmin() {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return res.ok && (await res.json()).permissions?.ADMINISTER?.havePermission === true;
}

export async function requireEdit(issueKey) {
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey)) throw Error('Enter a Jira issue key.');
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=EDIT_ISSUES`);
  if (!res.ok || !(await res.json()).permissions?.EDIT_ISSUES?.havePermission) throw Error('Jira edit permission required.');
}

export async function issueState(issueKey, submission) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,labels,description`);
  if (!res.ok) throw Error('Check the Jira key and your access.');
  const { key, fields } = await res.json();
  if (key !== issueKey) throw Error('Use the current Jira issue key.');
  const graph = await loadGraphSnapshot();
  const existing = graph.nodes.find(n => n.nodeKey === issueKey);
  if (existing && existing.nodeType !== 'JIRA_ISSUE') throw Error('Choose a payment task.');
  const ac = extractAcceptanceCriteria(fields.description || '');
  const issue = { nodeKey: key, nodeType: 'JIRA_ISSUE', title: fields.summary, contentHash: ac.acHash,
    complianceStatus: existing?.complianceStatus, serviceDomain: existing?.serviceDomain || null,
    metadata: { ...existing?.metadata, labels: fields.labels || [], acClauses: ac.clauses } };
  let policies = await listPolicies(true);
  if (!policies.length) policies = await seedDefaultPolicies();
  const analysis = submission && analyzeCodeSubmission({ ...submission, sensitiveFields: policies.filter(p => p.ruleType === "PII_LOG_GUARD").flatMap(p => p.ruleConfig.forbiddenPatterns || []) });
  if (analysis) {
    const manifest = analysis.derivedManifest;
    manifest.submittedBy = submission.actorId;
    manifest.customChecks = {};
    for (const p of policies.filter(p => p.ruleType === 'REGEX_CODE_GUARD')) {
      const { forbiddenRegex, requiredRegex } = p.ruleConfig;
      manifest.customChecks[p.policyId] = Boolean(
        (forbiddenRegex && new RegExp(forbiddenRegex,'i').test(submission.codeSnippet)) ||
        (requiredRegex && !new RegExp(requiredRegex,'i').test(submission.codeSnippet)));
    }
  }
  const result = readiness(graph, issue, policies, analysis?.derivedManifest);
  return { ...result, issue, analysis };
}

export async function verifySubmission(issueKey, actorId, input, agent = false) {
  if (!actorId) throw Error('Sign in to submit evidence.');
  if (input.codeSnippet.length > 120000 || input.packageJsonText.length > 32000) throw Error('Use a smaller payment handler and package manifest.');
  await requireEdit(issueKey);
  const { gate, change, issue, analysis } = await issueState(issueKey, { ...input, actorId });
  const ledgerEntry = await appendProvenanceEntry({ issueKey, actorId, actorType: agent ? 'AI_AGENT' : 'HUMAN',
    eventType: agent ? 'MCP_RATIONALE_VERIFIED' : 'WORKBENCH_CODE_VERIFIED',
    acTextOrHash: issue.contentHash,
    agentRationale: {
      codeDigest: change.codeDigest,
      artifactVersion: gate.artifactVersion,
      ...(input.agentId ? { agentId: input.agentId } : {}),
      ...(input.rationale ? { rationale: input.rationale } : {})
    },
    payload: { decision: gate.decision, checks: gate.violations.map(v => v.policyId) } });
  await upsertArtifactNode({ ...issue, versionTag: change.codeDigest.slice(0, 12),
    contextQualityScore: gate.contextQualityScore, complianceStatus: gate.decision,
    metadata: { ...issue.metadata, changeManifest: change } });
  const integrity = await verifyStoredLedgerIntegrity();
  const twgSync = await syncVerificationToTeamworkGraph({
    issueKey,
    gateResult: gate,
    merkleRoot: integrity.merkleRoot
  });
  await broadcastLiveEvent('WORKBENCH_GATE_EVALUATED');
  return { issueKey, analysis, gate, ledgerEntry, twgSync, integrity };
}
