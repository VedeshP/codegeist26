import { sha256Hex } from './provenance.js';
import { evaluateFinTechGate, computeDependencyImpact } from './graphAlgorithms.js';

// A review covers one implementation, its submitting account and the context it used.
export function readiness(graph, issue, policies, submission = null) {
  const issueKey = issue.nodeKey;
  const meta = issue.metadata || {};
  const links = graph.edges.filter(e => e.sourceKey === issueKey);
  const targets = links.map(e => graph.nodes.find(n => n.nodeKey === e.targetKey)).filter(Boolean);
  const linkedAdrs = targets.filter(n => ['CONFLUENCE_POLICY','CONFLUENCE_ADR'].includes(n.nodeType))
    .map(n => ({ nodeKey: n.nodeKey, version: n.versionTag, hash: n.contentHash,
      title: n.nodeKey, status: n.metadata?.adrStatus || n.complianceStatus }))
    .sort((a,b) => a.nodeKey.localeCompare(b.nodeKey));
  const openIncidents = targets.filter(n => n.nodeType === 'JSM_INCIDENT' && n.complianceStatus !== 'RESOLVED')
    .map(n => n.nodeKey);
  const contextDigest = sha256Hex({ issueKey, title: issue.title, labels: meta.labels || [],
    ac: meta.acClauses || [], linkedAdrs, policies: policies.map(p => sha256Hex(p)).sort() });
  const change = submission ? { ...submission, contextDigest, revision: issue.complianceStatus === 'DRIFT_DETECTED' ? (meta.changeManifest?.revision || 0) + 1 : meta.changeManifest?.revision || 0 } : meta.changeManifest || {};
  const stale = !submission && (issue.complianceStatus === 'DRIFT_DETECTED' ||
    (change.contextDigest && change.contextDigest !== contextDigest));
  const artifactVersion = sha256Hex({ contextDigest, change });
  const approval = graph.quorumByIssue?.[issueKey];
  const current = !stale && approval?.artifactVersion === artifactVersion &&
    approval.authorId === change.submittedBy && !!change.submittedBy;
  const impact = computeDependencyImpact({ rootKey: issueKey, ...graph });
  const gate = evaluateFinTechGate({
    issueKey, summary: issue.title, labels: meta.labels || [], acClauses: meta.acClauses || [],
    policies, linkedAdrs, openIncidents, activeFreezeWindow: Boolean(meta.activeFreezeWindow),
    propagationScore: impact.impactScore, staleDriftReasons: stale ? ['Requirements or policy changed. Submit the code again.'] : [],
    quorumState: current ? approval : undefined,
    changeManifest: { ...change, hasTestEvidence: current && approval.decision === 'APPROVED' }
  });
  return { gate: { ...gate, artifactVersion, linkedAdrs, stale: !!stale, codeDigest: change.codeDigest,
    canReview: !!change.parsed && !stale && !current && gate.violations.every(v => v.policyId === 'SOC2-CC8.1-4EYES') },
    impact, linkedAdrs, openIncidents, change };
}
