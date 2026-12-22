import { getAppContext } from '@forge/api';
import { extractAcceptanceCriteria } from '../core/adf.js';
import { analyzeCodeSubmission } from '../core/codeAnalyzer.js';
import { computeDependencyImpact, evaluateFinTechGate } from '../core/graphAlgorithms.js';
import { sha256Hex } from '../core/provenance.js';
import {
  acquireSemanticLock,
  broadcastLiveEvent,
  getQuorumForIssue,
  listActiveLocks,
  submitQuorumReview
} from '../db/concurrencyRepository.js';
import {
  analyzePortfolioGovernance,
  loadGraphSnapshot,
  upsertArtifactNode
} from '../db/graphRepository.js';
import {
  appendProvenanceEntry,
  listPolicies,
  seedDefaultPolicies,
  verifyStoredLedgerIntegrity
} from '../db/ledgerRepository.js';
import { fetchTeamworkContext } from '../services/teamworkGraphService.js';
import { syncVerificationToTeamworkGraph } from '../triggers/twgConnector.js';

function parseCsvOrArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  return String(val)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

function safeGetAppContext() {
  try {
    return getAppContext() || {};
  } catch {
    return {};
  }
}

/**
 * Pure policy-compiler helper used by both Rovo Agent and Dynamic MCP meta-tools.
 */
export function buildDynamicPolicyContext({
  issueKey,
  policies = [],
  activeLocks = [],
  acClauses = [],
  linkedIssues = [],
  twgUserWorkItems = [],
  impactScore = 0
}) {
  const relevantLocks = activeLocks.filter(
    (l) => l.issueKey === issueKey || l.resourceKey === issueKey || l.resourceKey.startsWith('SVC-')
  );

  return {
    issueKey,
    compiledAt: new Date().toISOString(),
    activePolicyCount: policies.length,
    dynamicChecklist: policies.map((p) => ({
      policyId: p.policyId,
      framework: p.framework,
      severity: p.severity,
      requirement: p.title,
      ruleType: p.ruleType
    })),
    acceptanceCriteria: acClauses,
    activeSemanticLocks: relevantLocks,
    teamworkGraphContext: {
      linkedIssuesCount: linkedIssues.length,
      linkedIssues,
      userAssignedItemsCount: twgUserWorkItems.length
    },
    downstreamImpactScore: impactScore,
    recommendedNextStep:
      relevantLocks.length > 0
        ? 'Check active semantic locks via vg-acquire-lock before modifying shared payment/policy modules.'
        : 'Call vg-acquire-lock before editing, then vg-submit-rationale-gate with test/idempotency evidence.'
  };
}

/**
 * Rovo & MCP Action 1: Dynamic Policy Compiler (vg-discover-policies)
 */
export async function discoverPoliciesAction(payload, context) {
  const issueKey = String(payload?.issueKey || '').trim();
  if (!issueKey) {
    return { error: 'issueKey is required (e.g., PAY-101).' };
  }

  let policies = await listPolicies(true);
  if (policies.length === 0) policies = await seedDefaultPolicies();

  const [graph, activeLocks, twg] = await Promise.all([
    loadGraphSnapshot(),
    listActiveLocks(),
    fetchTeamworkContext({ issueKey, accountId: context?.accountId })
  ]);

  const parsedAc = extractAcceptanceCriteria(twg.issue?.description || '');
  const issueNode = graph.nodes.find((n) => n.nodeKey === issueKey);
  const acClauses = parsedAc.clauses.length > 0 ? parsedAc.clauses : issueNode?.metadata?.acClauses || [];

  const impact = computeDependencyImpact({
    rootKey: issueKey,
    nodes: graph.nodes,
    edges: graph.edges,
    activeLockCounts: graph.activeLockCounts
  });

  const appCtx = safeGetAppContext();
  console.info('[VeriGate:MCP:discoverPolicies]', JSON.stringify({
    issueKey,
    installationId: appCtx.installationId,
    environmentType: appCtx.environmentType,
    moduleKey: appCtx.moduleKey,
    activeLocksCount: activeLocks.length,
    nodesCount: graph.nodes.length
  }));

  return buildDynamicPolicyContext({
    issueKey,
    policies,
    activeLocks,
    acClauses,
    linkedIssues: twg.linkedIssues || [],
    twgUserWorkItems: twg.userWorkItems || [],
    impactScore: impact.impactScore
  });
}

/**
 * Rovo & MCP Action 2: Semantic Lock Coordinator (vg-acquire-lock)
 */
export async function acquireLockAction(payload, context) {
  const resourceKey = String(payload?.resourceKey || payload?.issueKey || '').trim();
  const issueKey = String(payload?.issueKey || resourceKey).trim();
  if (!resourceKey) {
    return { error: 'resourceKey and issueKey are required.' };
  }

  const holderId = String(payload?.agentId || context?.accountId || 'rovo-agent');
  const lockRes = await acquireSemanticLock({
    resourceKey,
    holderId,
    holderType: 'AI_AGENT',
    issueKey,
    lockMode: payload?.lockMode === 'READ_CONTEXT' ? 'READ_CONTEXT' : 'WRITE_INTENT',
    ttlSeconds: 900
  });

  const appCtx = safeGetAppContext();
  console.info('[VeriGate:MCP:acquireLock]', JSON.stringify({
    resourceKey,
    issueKey,
    installationId: appCtx.installationId,
    environmentType: appCtx.environmentType,
    acquired: lockRes.acquired,
    fencingToken: lockRes.fencingToken
  }));

  return lockRes;
}

/**
 * Rovo & MCP Action 3: Agent Rationale Provenance + FinTech Gate Verifier (vg-submit-rationale-gate)
 */
export async function submitRationaleGateAction(payload, context) {
  const issueKey = String(payload?.issueKey || '').trim();
  if (!issueKey) {
    return { error: 'issueKey is required.' };
  }

  let policies = await listPolicies(true);
  if (policies.length === 0) policies = await seedDefaultPolicies();

  const [graph, quorum, twg] = await Promise.all([
    loadGraphSnapshot(),
    getQuorumForIssue(issueKey),
    fetchTeamworkContext({ issueKey, accountId: context?.accountId })
  ]);

  const issueNode = graph.nodes.find((n) => n.nodeKey === issueKey);
  const parsedAc = extractAcceptanceCriteria(twg.issue?.description || '');
  const acClauses = parsedAc.clauses.length > 0 ? parsedAc.clauses : issueNode?.metadata?.acClauses || [];

  const claimedManifest = {
    modifiedFiles: parseCsvOrArray(payload?.modifiedFiles),
    addedPackages: parseCsvOrArray(payload?.addedPackages),
    logStatements: parseCsvOrArray(payload?.logStatements),
    hasIdempotencyProof: Boolean(payload?.hasIdempotencyProof),
    hasTestEvidence: Boolean(payload?.hasTestEvidence),
    maskingVerified: Boolean(payload?.maskingVerified),
    rationale: String(payload?.rationale || 'Submitted via Rovo/MCP agent')
  };

  const codeAnalysis = analyzeCodeSubmission({
    codeSnippet: payload?.codeSnippet || '',
    packageJsonText: payload?.packageJson || '',
    claimedFlags: claimedManifest,
    defaultFilePath: claimedManifest.modifiedFiles[0] || `/payments/${issueKey.toLowerCase()}.js`
  });

  const changeManifest = codeAnalysis.hasRealCode ? codeAnalysis.derivedManifest : claimedManifest;

  const impact = computeDependencyImpact({
    rootKey: issueKey,
    nodes: graph.nodes,
    edges: graph.edges,
    activeLockCounts: graph.activeLockCounts
  });

  const existingMeta = issueNode?.metadata || {};
  const gateResult = evaluateFinTechGate({
    issueKey,
    summary: twg.issue?.summary || issueNode?.title || issueKey,
    acClauses,
    labels: twg.issue?.labels || existingMeta.labels || ['payments'],
    policies,
    openIncidents: [],
    propagationScore: impact.impactScore,
    quorumState: quorum || existingMeta.quorumState || { authorId: twg.issue?.authorId || 'dev-1', reviewerId: null, decision: 'PENDING' },
    changeManifest
  });

  await upsertArtifactNode({
    nodeKey: issueKey,
    nodeType: 'JIRA_ISSUE',
    title: twg.issue?.summary || issueNode?.title || issueKey,
    versionTag: sha256Hex(changeManifest).slice(0, 10),
    contentHash: parsedAc.acHash || sha256Hex(issueKey),
    contextQualityScore: gateResult.contextQualityScore,
    complianceStatus: gateResult.decision,
    metadata: {
      ...existingMeta,
      acClauses,
      changeManifest
    }
  });

  const actorId = String(payload?.agentId || context?.accountId || 'rovo-mcp-agent');
  const ledgerEntry = await appendProvenanceEntry({
    issueKey,
    actorId,
    actorType: 'AI_AGENT',
    eventType: 'MCP_RATIONALE_VERIFIED',
    acTextOrHash: parsedAc.acHash || issueKey,
    agentRationale: {
      rationale: changeManifest.rationale,
      modifiedFiles: changeManifest.modifiedFiles,
      addedPackages: changeManifest.addedPackages,
      codeDigest: codeAnalysis.hasRealCode ? codeAnalysis.codeDigest : null,
      scannedLines: codeAnalysis.totalLinesScanned,
      discrepancies: codeAnalysis.discrepancies
    },
    payload: {
      decision: gateResult.decision,
      confidenceScore: gateResult.confidenceScore,
      lineFindings: codeAnalysis.lineFindings,
      violations: gateResult.violations
    }
  });

  const integrity = await verifyStoredLedgerIntegrity();
  const twgSync = await syncVerificationToTeamworkGraph({
    issueKey,
    gateResult,
    merkleRoot: integrity.merkleRoot
  });

  await broadcastLiveEvent('MCP_GATE_VERIFIED', {
    issueKey,
    decision: gateResult.decision,
    confidenceScore: gateResult.confidenceScore,
    entryHash: ledgerEntry.entryHash
  });

  const appCtx = safeGetAppContext();
  console.info('[VeriGate:MCP:submitRationaleGate]', JSON.stringify({
    issueKey,
    installationId: appCtx.installationId,
    environmentType: appCtx.environmentType,
    entryId: ledgerEntry.entryId,
    decision: gateResult.decision
  }));

  return {
    issueKey,
    gateResult,
    codeAnalysis: {
      hasRealCode: codeAnalysis.hasRealCode,
      totalLinesScanned: codeAnalysis.totalLinesScanned,
      detectedPackages: codeAnalysis.detectedPackages,
      lineFindings: codeAnalysis.lineFindings,
      discrepancies: codeAnalysis.discrepancies,
      codeDigest: codeAnalysis.codeDigest
    },
    provenanceEntryId: ledgerEntry.entryId,
    provenanceEntryHash: ledgerEntry.entryHash,
    ledgerMerkleRoot: integrity.merkleRoot,
    teamworkGraphSynced: twgSync.synced
  };
}

/**
 * Rovo & MCP Action 4: Bottleneck & Release Wave Solver (vg-solve-waves-bottlenecks)
 */
export async function solvePortfolioAction(_payload, context) {
  const portfolio = await analyzePortfolioGovernance({
    actorId: context?.accountId || 'rovo-agent'
  });

  return {
    waveRunId: portfolio.waveRunId,
    merkleRoot: portfolio.merkleRoot,
    summaryCount: portfolio.evaluations.length,
    topBottlenecks: portfolio.bottlenecks.bottlenecks.slice(0, 5),
    releaseWaves: portfolio.waveSchedule.waves,
    deferredBlocked: portfolio.waveSchedule.deferredBlocked
  };
}

/**
 * Rovo Action 5: 4-Eyes Separation-of-Duties Quorum Action (vg-record-quorum)
 */
export async function recordQuorumAction(payload, context) {
  const issueKey = String(payload?.issueKey || '').trim();
  const reviewerId = String(context?.accountId || payload?.reviewerId || '').trim();
  if (!issueKey || !reviewerId) {
    return { error: 'issueKey and reviewerId context are required.' };
  }

  return submitQuorumReview({
    issueKey,
    authorId: String(payload?.authorId || 'dev-alice'),
    reviewerId,
    decision: payload?.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED',
    notes: String(payload?.notes || 'Reviewed via Rovo Agent action')
  });
}
