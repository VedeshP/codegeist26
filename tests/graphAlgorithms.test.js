import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDependencyImpact,
  evaluateFinTechGate,
  propagateContextDrift,
  scheduleReleaseWaves,
  solveBottleneckEvidence
} from '../src/core/graphAlgorithms.js';
import { DEFAULT_FINTECH_POLICIES } from '../src/db/fintechPolicies.js';

const sampleNodes = [
  { nodeKey: 'ADR-PCI-14', nodeType: 'CONFLUENCE_POLICY', title: 'PCI-DSS Tokenization Policy' },
  { nodeKey: 'SVC-PAYMENTS', nodeType: 'SERVICE_MODULE', title: 'payments-settlement-api' },
  { nodeKey: 'PAY-101', nodeType: 'JIRA_ISSUE', title: 'Add instant settlement retry' },
  { nodeKey: 'PAY-102', nodeType: 'JIRA_ISSUE', title: 'Update settlement webhook handler' },
  { nodeKey: 'INC-901', nodeType: 'JSM_INCIDENT', title: 'SEV-1 Ledger Timeout', complianceStatus: 'OPEN' }
];

const sampleEdges = [
  { sourceKey: 'PAY-101', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 },
  { sourceKey: 'PAY-101', targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 },
  { sourceKey: 'PAY-102', targetKey: 'PAY-101', edgeType: 'BLOCKS', weight: 25 },
  { sourceKey: 'PAY-102', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 },
  // Intentional cycle edge to prove cycle safety
  { sourceKey: 'ADR-PCI-14', targetKey: 'PAY-102', edgeType: 'IMPACTS', weight: 10 }
];

test('Algorithm 1A: propagateContextDrift walks reverse-BFS incrementally and handles cycles', () => {
  const drift = propagateContextDrift({
    nodes: sampleNodes,
    edges: sampleEdges,
    changedNodeKey: 'ADR-PCI-14'
  });

  const keys = drift.impactedNodes.map((n) => n.nodeKey);
  assert.equal(drift.totalImpacted, 2);
  assert.deepEqual(new Set(keys), new Set(['PAY-101', 'PAY-102']));
});

test('Algorithm 1B: computeDependencyImpact amplifies score under active lock contention', () => {
  const noLocks = computeDependencyImpact({
    rootKey: 'PAY-101',
    nodes: sampleNodes,
    edges: sampleEdges,
    activeLockCounts: {}
  });
  const withLocks = computeDependencyImpact({
    rootKey: 'PAY-101',
    nodes: sampleNodes,
    edges: sampleEdges,
    activeLockCounts: { 'SVC-PAYMENTS': 3, 'ADR-PCI-14': 2 }
  });

  assert.ok(noLocks.impactScore > 0);
  assert.ok(withLocks.impactScore > noLocks.impactScore);
});

test('Algorithm 2: evaluateFinTechGate catches PCI/SOC2/DORA violations and passes compliant work', () => {
  const failRes = evaluateFinTechGate({
    issueKey: 'PAY-101',
    summary: 'Add checkout card log',
    labels: ['payments'],
    policies: DEFAULT_FINTECH_POLICIES,
    openIncidents: ['INC-901'],
    quorumState: { authorId: 'dev-1', reviewerId: 'dev-1', decision: 'APPROVED' }, // self-approval must fail 4-eyes!
    changeManifest: {
      modifiedFiles: ['/payments/charge.ts'],
      addedPackages: ['crypto-js'],
      logStatements: ['logger.info({ cardNumber, amount })'],
      hasTestEvidence: false
    }
  });

  assert.equal(failRes.decision, 'BLOCKED');
  const violatedIds = new Set(failRes.violations.map((v) => v.policyId));
  assert.ok(violatedIds.has('PCI-4.0-LOG'));
  assert.ok(violatedIds.has('PCI-4.0-DEP'));
  assert.ok(violatedIds.has('PCI-4.0-IDEM'));
  assert.ok(violatedIds.has('SOC2-CC8.1-4EYES'));
  assert.ok(violatedIds.has('DORA-SOX-FREEZE'));

  const passRes = evaluateFinTechGate({
    issueKey: 'PAY-103',
    summary: 'Enforce idempotency key on settlement',
    acClauses: [
      { id: 'AC-1', text: 'Require idempotency key header', checked: true },
      { id: 'AC-2', text: 'Mask PAN before audit log write', checked: true }
    ],
    labels: ['payments'],
    policies: DEFAULT_FINTECH_POLICIES,
    linkedAdrs: [{ nodeKey: 'ADR-PCI-14', status: 'ACCEPTED' }],
    openIncidents: [],
    quorumState: { authorId: 'dev-1', reviewerId: 'sec-lead-2', decision: 'APPROVED' },
    changeManifest: {
      parsed: true, codeDigest: 'fixture', modifiedFiles: ['/payments/settle.ts'],
      addedPackages: ['zod'],
      maskingVerified: true,
      hasIdempotencyProof: true,
      hasTestEvidence: true,
      rationale: 'Added deterministic idempotency guard per ADR-PCI-14'
    }
  });

  assert.equal(passRes.decision, 'PASS');
  assert.equal(passRes.violations.length, 0);
  assert.equal(passRes.contextQualityScore, 100);
});

test('Algorithm 3: solveBottleneckEvidence prioritizes single blocker unblocking the most tickets', () => {
  const solved = solveBottleneckEvidence([
    {
      issueKey: 'PAY-101',
      blockers: [
        { blockerKey: 'SOP-PCI-v4', title: 'Approve PCI SOP v4', severityWeight: 3 },
        { blockerKey: 'QA-101', title: 'Missing QA run on PAY-101', severityWeight: 1 }
      ]
    },
    {
      issueKey: 'PAY-102',
      blockers: [{ blockerKey: 'SOP-PCI-v4', title: 'Approve PCI SOP v4', severityWeight: 3 }]
    },
    {
      issueKey: 'PAY-105',
      blockers: [{ blockerKey: 'SOP-PCI-v4', title: 'Approve PCI SOP v4', severityWeight: 3 }]
    }
  ]);

  assert.equal(solved.minimumActionCount, 1);
  assert.equal(solved.bottlenecks[0].blockerKey, 'SOP-PCI-v4');
  assert.equal(solved.bottlenecks[0].totalBlockedCount, 3);
});

test('Algorithm 4: scheduleReleaseWaves enforces topological precedence and zero same-wave resource conflicts', () => {
  const schedule = scheduleReleaseWaves([
    { issueKey: 'PAY-101', decision: 'PASS', impactScore: 40, sharedResources: ['SVC-PAY'], dependsOn: [] },
    { issueKey: 'PAY-102', decision: 'PASS', impactScore: 35, sharedResources: ['SVC-PAY'], dependsOn: ['PAY-101'] },
    { issueKey: 'KYC-201', decision: 'PASS', impactScore: 30, sharedResources: ['SVC-KYC'], dependsOn: [] },
    { issueKey: 'PAY-999', decision: 'BLOCKED', impactScore: 90, sharedResources: ['SVC-PAY'], blockReason: 'Open SEV-1' }
  ]);

  assert.equal(schedule.deferredBlocked.length, 1);
  assert.equal(schedule.deferredBlocked[0].issueKey, 'PAY-999');

  // PAY-101 and KYC-201 share no resources -> Wave 1; PAY-102 depends on PAY-101 & shares SVC-PAY -> Wave 2
  assert.equal(schedule.waves.length, 2);
  const wave1Keys = schedule.waves[0].items.map((i) => i.issueKey);
  const wave2Keys = schedule.waves[1].items.map((i) => i.issueKey);
  assert.deepEqual(new Set(wave1Keys), new Set(['PAY-101', 'KYC-201']));
  assert.deepEqual(wave2Keys, ['PAY-102']);
});

test('Algorithm 2: supports REGEX_CODE_GUARD and fails closed on unknown ruleType', () => {
  const customPolicies = [
    {
      policyId: 'CUSTOM-SECRET-GUARD',
      framework: 'INTERNAL-SEC',
      severity: 'CRITICAL',
      ruleType: 'REGEX_CODE_GUARD',
      ruleConfig: { forbiddenRegex: 'demo-secret|sk_live_' }
    },
    {
      policyId: 'UNKNOWN-FUTURE-RULE',
      framework: 'DORA',
      severity: 'HIGH',
      ruleType: 'UNSUPPORTED_XYZ_CHECK',
      ruleConfig: {}
    }
  ];

  const gate = evaluateFinTechGate({
    issueKey: 'PAY-205',
    summary: 'Add provider secret fallback',
    policies: customPolicies,
    quorumState: { authorId: 'dev-1', reviewerId: 'sec-2', decision: 'APPROVED' },
    changeManifest: {
      sourceCode: "const token = 'demo-secret';",
      hasTestEvidence: true
    }
  });

  assert.equal(gate.decision, 'BLOCKED');
  const ids = new Set(gate.violations.map((v) => v.policyId));
  assert.ok(ids.has('CUSTOM-SECRET-GUARD'));
  assert.ok(ids.has('UNKNOWN-FUTURE-RULE'));
});
