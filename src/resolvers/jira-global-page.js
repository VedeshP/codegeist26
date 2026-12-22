import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { ensureSchema } from '../db/migrations.js';
import { paymentWalkthrough } from '../core/walkthrough.js';
import { readiness } from '../core/readiness.js';
import { verifySubmission } from '../services/verification.js';
import { seedLiveJiraAndConfluenceArtifacts } from '../services/liveSiteSeeder.js';
import {
  buildMerkleRoot,
  computeMerkleProof,
  sha256Hex,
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
import {
  analyzePortfolioGovernance,
  loadGraphSnapshot,
  propagateUpstreamMutation,
  resetPortfolioSandbox,
  upsertArtifactNode,
  upsertDependencyEdge
} from '../db/graphRepository.js';
import {
  acquireSemanticLock,
  broadcastLiveEvent,
  getQuorumForIssue,
  listActiveLocks,
  releaseSemanticLock,
  submitQuorumReview
} from '../db/concurrencyRepository.js';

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

resolver.define('recordAuditCheck', async (req) => {
  const trace = createTracer('recordAuditCheck');
  const accountId = req.context?.accountId || 'unknown-user';
  const issueKey = req.payload?.issueKey || 'PAY-101';
  const summary = req.payload?.summary || 'Manual FinTech provenance checkpoint';

  const entry = await appendProvenanceEntry({
    issueKey,
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'MANUAL_CHECKPOINT',
    acTextOrHash: summary,
    agentRationale: { note: summary },
    payload: { source: 'global-control-plane' }
  });
  trace.add('ledger.appendProvenanceEntry', `Sealed SHA-256 entry ${entry.entryId} (${entry.entryHash.slice(0, 12)}...)`);

  const state = await buildFullState(trace);
  return { ...state, executionTrace: trace.export() };
});

resolver.define('acquireLock', async (req) => {
  const trace = createTracer('acquireLock');
  const accountId = req.context?.accountId || 'human-engineer';
  const result = await acquireSemanticLock({
    resourceKey: req.payload?.resourceKey || 'SVC-PAYMENTS',
    holderId: req.payload?.holderId || accountId,
    holderType: req.payload?.holderType || 'HUMAN',
    issueKey: req.payload?.issueKey || 'PAY-101',
    lockMode: req.payload?.lockMode || 'WRITE_INTENT',
    ttlSeconds: Number(req.payload?.ttlSeconds || 900)
  });
  trace.add(
    'concurrency.acquireSemanticLock',
    `${result.acquired ? 'Acquired' : 'Blocked collision on'} ${req.payload?.resourceKey || 'SVC-PAYMENTS'} (token #${result.fencingToken})`,
    result.acquired ? 'OK' : 'WARN'
  );

  const state = await buildFullState(trace);
  return { lockResult: result, ...state, executionTrace: trace.export() };
});

resolver.define('releaseLock', async (req) => {
  const trace = createTracer('releaseLock');
  const accountId = req.context?.accountId || 'human-engineer';
  const result = await releaseSemanticLock({
    resourceKey: req.payload?.resourceKey || 'SVC-PAYMENTS',
    holderId: req.payload?.holderId || accountId
  });
  trace.add('concurrency.releaseSemanticLock', result.reason || `Released ${req.payload?.resourceKey || 'SVC-PAYMENTS'}`);
  const state = await buildFullState(trace);
  return { releaseResult: result, ...state, executionTrace: trace.export() };
});

resolver.define('submitQuorum', async (req) => {
  const trace = createTracer('submitQuorum');
  const accountId = req.context?.accountId || 'reviewer-user';
  const issueKey = String(req.payload?.issueKey || 'PAY-101').trim().toUpperCase();
  const [graph, existing] = await Promise.all([loadGraphSnapshot(), getQuorumForIssue(issueKey)]);
  const issueNode = graph.nodes.find((n) => n.nodeKey === issueKey);
  const policies = await listPolicies(true);
  const computed = issueNode ? readiness(graph, issueNode, policies) : null;

  const result = await submitQuorumReview({
    issueKey,
    authorId: req.payload?.authorId || issueNode?.metadata?.changeManifest?.submittedBy || issueNode?.metadata?.authorId || 'dev-alice',
    reviewerId: req.payload?.reviewerId || accountId,
    decision: req.payload?.decision || 'APPROVED',
    artifactVersion: req.payload?.artifactVersion || computed?.gate?.artifactVersion || 'v1',
    expectedEtag: req.payload?.expectedEtag ?? existing?.etag ?? null,
    notes: req.payload?.notes || '4-eyes review via VeriGate Control Plane'
  });
  trace.add('concurrency.submitQuorumReview', result.reason || `Quorum ${result.code}`, result.ok ? 'OK' : 'WARN');
  const state = await buildFullState(trace);
  return { quorumResult: result, ...state, executionTrace: trace.export() };
});

resolver.define('seedSamplePortfolioGraph', async () => {
  const trace = createTracer('seedSamplePortfolioGraph');
  let policies = await listPolicies(true);
  if (policies.length === 0) policies = await seedDefaultPolicies();
  trace.add('db.seedDefaultPolicies', `Ensured ${policies.length} active FinTech controls exist`);

  await Promise.all([
    upsertArtifactNode({
      nodeKey: 'ADR-PCI-14',
      nodeType: 'CONFLUENCE_POLICY',
      title: 'PCI-DSS 4.0 Tokenization & Logging Standard',
      versionTag: 'v4',
      complianceStatus: 'ACCEPTED',
      metadata: { adrStatus: 'ACCEPTED' }
    }),
    upsertArtifactNode({
      nodeKey: 'ADR-SETTLE-09',
      nodeType: 'CONFLUENCE_ADR',
      title: 'Idempotent Ledger Settlement Contract',
      versionTag: 'v2',
      complianceStatus: 'ACCEPTED',
      metadata: { adrStatus: 'ACCEPTED' }
    }),
    upsertArtifactNode({
      nodeKey: 'SVC-PAYMENTS',
      nodeType: 'SERVICE_MODULE',
      title: 'payments-settlement-api',
      complianceStatus: 'ACTIVE'
    }),
    upsertArtifactNode({
      nodeKey: 'SVC-KYC',
      nodeType: 'SERVICE_MODULE',
      title: 'kyc-verification-service',
      complianceStatus: 'ACTIVE'
    }),
    upsertArtifactNode({
      nodeKey: 'PAY-101',
      nodeType: 'JIRA_ISSUE',
      title: 'Implement instant ACH settlement retry',
      serviceDomain: 'payments',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['payments', 'settlement'],
        authorId: 'dev-alice',
        acClauses: [
          { id: 'AC-1', text: 'Enforce idempotency key on retry requests', checked: true },
          { id: 'AC-2', text: 'Mask PAN/routingNumber in audit logs', checked: true }
        ],
        changeManifest: {
          modifiedFiles: ['/payments/settle.js'],
          addedPackages: ['zod'],
          maskingVerified: true,
          hasIdempotencyProof: true,
          hasTestEvidence: true,
          parsed: true,
          submittedBy: 'dev-alice',
          codeDigest: sha256Hex('sample-pay-101-settle'),
          rationale: 'Added Idempotency-Key guard + maskPan() per ADR-SETTLE-09'
        }
      }
    }),
    upsertArtifactNode({
      nodeKey: 'PAY-102',
      nodeType: 'JIRA_ISSUE',
      title: 'Add webhook replay queue for settlement',
      serviceDomain: 'payments',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['payments'],
        authorId: 'dev-alice',
        acClauses: [{ id: 'AC-1', text: 'Replay failed webhooks safely', checked: false }],
        changeManifest: {
          modifiedFiles: ['/payments/webhook.js'],
          addedPackages: ['crypto-js'],
          logStatements: ['console.info(`Processing webhook cardNumber=${event.pan} tx=${event.txId}`)'],
          hasTestEvidence: false,
          parsed: true,
          submittedBy: 'dev-alice',
          codeDigest: sha256Hex('sample-pay-102-webhook')
        }
      }
    }),
    upsertArtifactNode({
      nodeKey: 'KYC-201',
      nodeType: 'JIRA_ISSUE',
      title: 'Upgrade KYC sanctions screening threshold',
      serviceDomain: 'kyc',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['compliance', 'kyc'],
        authorId: 'dev-carol',
        acClauses: [
          { id: 'AC-1', text: 'Validate sanctions list checksum before load', checked: true },
          { id: 'AC-2', text: 'Emit signed audit log', checked: true }
        ],
        changeManifest: {
          modifiedFiles: ['/kyc/screen.js'],
          addedPackages: [],
          maskingVerified: true,
          hasTestEvidence: true,
          parsed: true,
          submittedBy: 'dev-carol',
          codeDigest: sha256Hex('sample-kyc-201-screen'),
          rationale: 'Updated OFAC threshold ruleset'
        }
      }
    })
  ]);

  await Promise.all([
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 }),
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'ADR-SETTLE-09', edgeType: 'GOVERNED_BY', weight: 25 }),
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'PAY-101', edgeType: 'BLOCKS', weight: 25 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 }),
    upsertDependencyEdge({ sourceKey: 'KYC-201', targetKey: 'SVC-KYC', edgeType: 'MODIFIES_SERVICE', weight: 20 })
  ]);

  // Seed matching artifactVersion quorum approvals for PAY-101 and KYC-201
  const snapshot = await loadGraphSnapshot();
  for (const [key, author] of [['PAY-101', 'dev-alice'], ['KYC-201', 'dev-carol']]) {
    const node = snapshot.nodes.find((n) => n.nodeKey === key);
    if (node) {
      const res = readiness(snapshot, node, policies);
      const existingQ = snapshot.quorumByIssue?.[key];
      await submitQuorumReview({
        issueKey: key,
        authorId: author,
        reviewerId: 'sec-bob',
        artifactVersion: res.gate.artifactVersion,
        expectedEtag: existingQ?.etag || null,
        decision: 'APPROVED',
        notes: 'Seeded independent 4-eyes peer verification'
      });
    }
  }
  trace.add('graph.seedPortfolio', 'Upserted 7 artifact nodes, 7 typed dependency edges, and 4-eyes approvals');

  const state = await buildFullState(trace);
  return { ...state, executionTrace: trace.export() };
});

resolver.define('simulatePolicyDrift', async (req) => {
  const trace = createTracer('simulatePolicyDrift');
  const accountId = req.context?.accountId || 'system';
  const changedNodeKey = req.payload?.nodeKey || 'ADR-PCI-14';
  const drift = await propagateUpstreamMutation({
    changedNodeKey,
    actorId: accountId,
    reason: `Simulated Confluence revision update on ${changedNodeKey}`
  });
  trace.add('algorithm1A.propagateContextDrift', `Reverse-BFS invalidated ${drift.totalImpacted} downstream item(s) from ${changedNodeKey}`);
  const state = await buildFullState(trace);
  return { drift, ...state, executionTrace: trace.export() };
});

resolver.define('seedLiveAtlassianArtifacts', async (req) => {
  const trace = createTracer('seedLiveAtlassianArtifacts');
  const accountId = req.context?.accountId || 'system';
  const seedResult = await seedLiveJiraAndConfluenceArtifacts(accountId);
  trace.add(
    'service.seedLiveJiraAndConfluenceArtifacts',
    `Created Jira issues [${seedResult.summary.createdJiraIssues.join(', ') || 'none'}] and Confluence node ${seedResult.summary.createdConfluencePage?.nodeKey || 'ADR-PCI-14'}`
  );
  const state = await buildFullState(trace);
  return { seedSummary: seedResult.summary, ...state, executionTrace: trace.export() };
});

resolver.define('evaluateCodeInWorkbench', async ({ context, payload }) => {
  const trace = createTracer('evaluateCodeInWorkbench');
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  trace.add('jira.requireEdit', `Verifying live Jira issue access and EDIT_ISSUES permission for ${issueKey || '(missing)'}`);

  const codeEvaluation = await verifySubmission(issueKey, context?.accountId, {
    codeSnippet: String(payload?.codeSnippet || ''),
    packageJsonText: String(payload?.packageJson || ''),
    claimedFlags: {
      modifiedFiles: [payload?.modifiedFile || '/payments/webhook.js'],
      maskingVerified: payload?.claimedMaskingVerified === true,
      hasIdempotencyProof: payload?.claimedIdempotencyProof === true,
      hasTestEvidence: payload?.claimedTestEvidence === true
    }
  });
  trace.add(
    'core.analyzeAndReadiness',
    `AST scanned ${codeEvaluation.analysis.totalLinesScanned} line(s); decision=${codeEvaluation.gate.decision}; TWG synced=${Boolean(codeEvaluation.twgSync?.synced)}`,
    codeEvaluation.gate.decision === 'PASS' ? 'OK' : 'WARN'
  );

  const state = await buildFullState(trace);
  return { codeEvaluation, ...state, executionTrace: trace.export() };
});

resolver.define('authorPolicyRule', async (req) => {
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

  if (!/^[A-Z0-9-]+$/.test(policyId) || !title) {
    throw Error('Provide an uppercase Policy ID (e.g. CUSTOM-NO-SECRETS) and title.');
  }
  if (ruleType === 'REGEX_CODE_GUARD') new RegExp(rawPattern || 'sk_live_|demo-secret', 'i');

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

resolver.define('resetDemoSandbox', async (req) => {
  const trace = createTracer('resetDemoSandbox');
  const accountId = req.context?.accountId || 'demo-operator';
  await resetPortfolioSandbox({ actorId: accountId });
  trace.add('db.resetPortfolioSandbox', 'Cleared semantic locks, quorum approvals, and stale graph nodes while preserving provenance_ledger chain');

  const state = await buildFullState(trace);
  return { resetComplete: true, ...state, executionTrace: trace.export() };
});

resolver.define('inspectProvenanceEntry', async (req) => {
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
