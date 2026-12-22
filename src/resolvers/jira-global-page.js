import { paymentWalkthrough } from '../core/walkthrough.js';
import { verifySubmission, isAdmin } from '../services/verification.js';
import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { ensureSchema } from '../db/migrations.js';
import {
  buildMerkleRoot,
  computeMerkleProof,
  verifyMerkleProof,
  verifyProvenanceChain
} from '../core/provenance.js';
import {
  appendProvenanceEntry,
  getAllLedgerRowsOrdered,
  getLedgerEntries,
  listPolicies,
  seedDefaultPolicies,
  upsertPolicyRule,
  verifyStoredLedgerIntegrity
} from '../db/ledgerRepository.js';
import { analyzePortfolioGovernance } from '../db/graphRepository.js';
import { listActiveLocks, broadcastLiveEvent } from '../db/concurrencyRepository.js';

const resolver = new Resolver();

function createTracer(flowName) {
  const startedAt = Date.now();
  const steps = [];
  return {
    add(step, detail, status = 'OK') {
      steps.push({
        index: steps.length + 1,
        flowName,
        step,
        status,
        detail,
        elapsedMs: Date.now() - startedAt
      });
    },
    export() {
      return steps;
    }
  };
}

async function buildFullState(trace = null) {
  let appCtx = {};
  try {
    appCtx = getAppContext() || {};
  } catch {
    appCtx = {};
  }

  trace?.add('db.ensureSchema', `Verifying 8 Forge SQL tables (install=${appCtx.installationId || 'local'}, env=${appCtx.environmentType || 'dev'})`);
  await ensureSchema();

  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
    trace?.add('db.seedDefaultPolicies', `Seeded ${policies.length} FinTech regulatory controls`);
  } else {
    trace?.add('db.listPolicies', `Loaded ${policies.length} active FinTech policies`);
  }

  if (!await isAdmin()) return { policies, admin: false };
  const [integrity, entries, portfolio, activeLocks] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 50 }),
    analyzePortfolioGovernance({ actorId: 'ui-load' }),
    listActiveLocks()
  ]);

  trace?.add(
    'algorithms.portfolioSolve',
    `Verified ${entries.length} ledger entries (Merkle=${integrity.merkleRoot?.slice(0, 12)}...), evaluated ${portfolio.evaluations.length} work items, computed ${portfolio.waveSchedule.waves.length} wave(s)`
  );

  console.info('[VeriGate:ControlPlane]', JSON.stringify({
    installationId: appCtx.installationId,
    environmentType: appCtx.environmentType,
    moduleKey: appCtx.moduleKey,
    entriesCount: entries.length,
    activeLocksCount: activeLocks.length,
    evaluationsCount: portfolio.evaluations.length
  }));

  return { admin: true, policies, integrity, entries, portfolio, activeLocks };
}

resolver.define('getLedgerStatus', async () => {
  const trace = createTracer('getLedgerStatus');
  const state = await buildFullState(trace);
  return { ...state, executionTrace: trace.export() };
});

resolver.define('paymentWalkthrough', () => paymentWalkthrough());

resolver.define('evaluateCodeInWorkbench', async ({ context, payload }) => {
  const issueKey = String(payload.issueKey || '').trim().toUpperCase();
  const codeEvaluation = await verifySubmission(issueKey, context.accountId, {
    codeSnippet: String(payload.codeSnippet || ''), packageJsonText: String(payload.packageJson || ''),
    claimedFlags: { modifiedFiles: [payload.modifiedFile || '/payments/webhook.js'],
      maskingVerified: payload.claimedMaskingVerified === true, hasIdempotencyProof: payload.claimedIdempotencyProof === true,
      hasTestEvidence: payload.claimedTestEvidence === true }
  });
  return { codeEvaluation };
});

resolver.define('authorPolicyRule', async (req) => {
  if (!await isAdmin()) throw Error('Jira administration required.');
  const trace = createTracer('authorPolicyRule');
  const accountId = req.context?.accountId || 'policy-admin';
  const policyId = String(req.payload?.policyId || '').trim().toUpperCase();
  const framework = String(req.payload?.framework || 'CUSTOM-FINTECH').trim();
  const code = String(req.payload?.code || 'CTRL-CUSTOM').trim();
  const title = String(req.payload?.title || '').trim();
  const severity = String(req.payload?.severity || 'HIGH').trim();
  const ruleType = String(req.payload?.ruleType || 'REGEX_CODE_GUARD').trim();
  const rawPattern = String(req.payload?.rulePattern || '').trim();
  const confluencePageId = String(req.payload?.confluencePageId || '').trim() || null;

  if (!policyId.startsWith('CUSTOM-') || !title) throw Error('Use a CUSTOM- identifier and a title.');
  if (ruleType === 'REGEX_CODE_GUARD') new RegExp(rawPattern, 'i');
  let ruleConfig = {};
  if (ruleType === 'REGEX_CODE_GUARD') {
    ruleConfig = { forbiddenRegex: rawPattern || 'sk_live_|demo-secret' };
  } else if (ruleType === 'DEPENDENCY_BAN') {
    ruleConfig = {
      blockedPackages: rawPattern.split(',').map((s) => s.trim()).filter(Boolean),
      requireSecurityAdrApproval: true
    };
  } else if (ruleType === 'PII_LOG_GUARD') {
    ruleConfig = {
      forbiddenPatterns: rawPattern.split(',').map((s) => s.trim()).filter(Boolean),
      protectedPaths: ['/payments/', '/checkout/', '/ledger/'],
      requireMaskingProof: true
    };
  } else if (ruleType === 'IDEMPOTENCY_REQUIRED') {
    ruleConfig = {
      requiredKeywords: rawPattern.split(',').map((s) => s.trim()).filter(Boolean),
      appliesToLabels: ['payments', 'settlement', 'ledger']
    };
  }

  await upsertPolicyRule({
    policyId,
    framework,
    code,
    title,
    severity,
    ruleType,
    ruleConfig,
    confluencePageId,
    confluenceVersion: 1,
    active: true
  });
  trace.add('db.upsertPolicyRule', `Saved policy ${policyId} (${ruleType}${confluencePageId ? `, bound to Confluence page ${confluencePageId}` : ''})`);

  const entry = await appendProvenanceEntry({
    issueKey: confluencePageId ? `CONF-${confluencePageId}` : 'POLICY-PACK',
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'POLICY_RULE_AUTHORED',
    acTextOrHash: policyId,
    agentRationale: { policyId, framework, ruleType, ruleConfig, confluencePageId },
    payload: { title, severity }
  });
  trace.add('ledger.appendProvenanceEntry', `Sealed policy mutation (${entry.entryId}) with updated policyBundleHash`);

  await broadcastLiveEvent('POLICY_AUTHORED', { policyId, ruleType });
  const state = await buildFullState(trace);
  return { authoredPolicyId: policyId, ...state, executionTrace: trace.export() };
});

resolver.define('inspectProvenanceEntry', async (req) => {
  if (!await isAdmin()) throw Error('Jira administration required.');
  const trace = createTracer('inspectProvenanceEntry');
  await ensureSchema();
  const rows = await getAllLedgerRowsOrdered();
  trace.add('ledger.getAllLedgerRowsOrdered', `Loaded ${rows.length} chronological entries for proof generation`);

  if (rows.length === 0) {
    return {
      inspection: null,
      executionTrace: trace.export()
    };
  }

  const targetEntryId = req.payload?.entryId || rows[rows.length - 1].entryId;
  let targetIdx = rows.findIndex((r) => r.entryId === targetEntryId);
  if (targetIdx === -1) targetIdx = rows.length - 1;

  const hashes = rows.map((r) => r.entryHash);
  const merkleRoot = buildMerkleRoot(hashes);
  const merkleProof = computeMerkleProof(hashes, targetIdx);
  const proofVerified = verifyMerkleProof(hashes[targetIdx], merkleProof, merkleRoot);
  trace.add(
    'provenance.computeMerkleProof',
    `Computed ${merkleProof.length}-step Merkle inclusion proof for ${rows[targetIdx].entryId} (verified=${proofVerified})`
  );

  let tamperSimulation = null;
  if (req.payload?.simulateTamper) {
    const tamperedRows = rows.map((r, idx) =>
      idx === targetIdx
        ? {
            ...r,
            payload: {
              ...(r.payload || {}),
              simulatedTamperByte: 'UNAUTHORIZED_MUTATION'
            }
          }
        : r
    );
    const tamperRes = verifyProvenanceChain(tamperedRows);
    tamperSimulation = {
      targetEntryId: rows[targetIdx].entryId,
      detected: !tamperRes.valid,
      brokenAtEntryId: tamperRes.brokenAtEntryId,
      reason: tamperRes.reason
    };
    trace.add(
      'provenance.simulateTamper',
      `In-memory 1-field mutation detected=${tamperSimulation.detected} at ${tamperSimulation.brokenAtEntryId}`,
      tamperSimulation.detected ? 'OK' : 'WARN'
    );
  }

  return {
    inspection: {
      entry: rows[targetIdx],
      merkleRoot,
      merkleProof,
      proofVerified,
      tamperSimulation
    },
    executionTrace: trace.export()
  };
});

export const handler = resolver.getDefinitions();
