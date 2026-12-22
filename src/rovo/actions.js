import { verifySubmission, issueState, requireEdit } from '../services/verification.js';
import api, { getAppContext, route } from '@forge/api';
import { extractAcceptanceCriteria } from '../core/adf.js';
import { computeDependencyImpact } from '../core/graphAlgorithms.js';
import {
  acquireSemanticLock,
  listActiveLocks,
} from '../db/concurrencyRepository.js';
import {
  analyzePortfolioGovernance,
  loadGraphSnapshot,
} from '../db/graphRepository.js';
import {
  listPolicies,
  seedDefaultPolicies
} from '../db/ledgerRepository.js';
import { fetchTeamworkContext } from '../services/teamworkGraphService.js';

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

async function resolveAccountId(context) {
  if (context?.accountId) return String(context.accountId);
  if (context?.principal?.accountId) return String(context.principal.accountId);
  if (typeof context?.principal === 'string' && context.principal) return context.principal;
  if (context?.principalId) return String(context.principalId);
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
    if (res.ok) {
      const me = await res.json();
      if (me?.accountId) return String(me.accountId);
    }
  } catch (err) {
    console.warn('[VeriGate:MCP:myself]', err?.message || err);
  }
  return null;
}

/**
 * Pure policy-compiler helper used by both Rovo Agent and Dynamic MCP meta-tools.
 */
import { buildDynamicPolicyContext } from '../core/policyContext.js';
/**
 * Rovo & MCP Action 1: Dynamic Policy Compiler (vg-discover-policies)
 */
export async function discoverPoliciesAction(payload, context) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required (e.g., PAY-101).' };
  }

  let policies = await listPolicies(true);
  if (policies.length === 0) policies = await seedDefaultPolicies();

  const accountId = await resolveAccountId(context);
  const [graph, activeLocks, twg] = await Promise.all([
    loadGraphSnapshot(),
    listActiveLocks(),
    fetchTeamworkContext({ issueKey, accountId })
  ]);

  const issueNode = graph.nodes.find((n) => n.nodeKey === issueKey);
  if (!twg.issue && !issueNode) throw Error("Jira access required.");
  const liveState = twg.issue ? await issueState(issueKey) : null;
  const gate = liveState?.gate || null;
  const parsedAc = extractAcceptanceCriteria(twg.issue?.description || '');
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

  return {
    gate,
    assignedWork: twg.userWorkItems,
    relatedAssignments: twg.userWorkItems.filter(item => twg.linkedIssues.some(link => link.key === item.key)),
    contextWarnings: twg.errors,
    ...buildDynamicPolicyContext({
      issueKey,
      policies,
      activeLocks,
      acClauses,
      linkedIssues: twg.linkedIssues || [],
      twgUserWorkItems: twg.userWorkItems || [],
      impactScore: impact.impactScore
    })
  };
}

/**
 * Rovo & MCP Action 2: Semantic Lock Coordinator (vg-acquire-lock)
 */
export async function acquireLockAction(payload, context) {
  const resourceKey = String(payload?.resourceKey || payload?.issueKey || '').trim();
  const issueKey = String(payload?.issueKey || resourceKey).trim().toUpperCase();
  if (!resourceKey) {
    return { error: 'resourceKey and issueKey are required.' };
  }

  await requireEdit(issueKey);
  const rawAgentId = String(payload?.agentId || '').trim();
  const accountId = String((await resolveAccountId(context)) || '').trim();
  if (!accountId && !rawAgentId) throw Error('Sign in to reserve this issue.');
  const holderId = rawAgentId && accountId
    ? `${rawAgentId} (${accountId.slice(-6)})`
    : (rawAgentId || accountId);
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
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return { error: 'issueKey is required.' };
  }

  const accountId = await resolveAccountId(context);
  const { gate: gateResult, ledgerEntry, analysis: codeAnalysis, twgSync, integrity } = await verifySubmission(issueKey, accountId, {
    agentId: String(payload?.agentId || '').trim() || undefined,
    rationale: String(payload?.rationale || '').trim() || undefined,
    codeSnippet: String(payload.codeSnippet || ''), packageJsonText: String(payload.packageJson || ''),
    claimedFlags: { modifiedFiles: parseCsvOrArray(payload.modifiedFiles), addedPackages: parseCsvOrArray(payload.addedPackages),
      maskingVerified: payload.maskingVerified === true, hasTestEvidence: payload.hasTestEvidence === true,
      hasIdempotencyProof: payload.hasIdempotencyProof === true }
  }, true);
  const appCtx = safeGetAppContext();
  console.info('[VeriGate:MCP:submitRationaleGate]', JSON.stringify({
    issueKey,
    installationId: appCtx.installationId,
    environmentType: appCtx.environmentType,
    entryId: ledgerEntry.entryId,
    decision: gateResult.decision,
    teamworkGraphSynced: Boolean(twgSync?.synced)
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
    teamworkGraphSynced: Boolean(twgSync?.synced)
  };
}

/**
 * Rovo & MCP Action 4: Bottleneck & Release Wave Solver (vg-solve-waves-bottlenecks)
 */
export async function solvePortfolioAction(_payload, context) {
  const portfolio = await analyzePortfolioGovernance({
    persist: true,
    actorId: (await resolveAccountId(context)) || 'rovo-agent'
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
