import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCodeSubmission, extractPackagesFromSource } from '../src/core/codeAnalyzer.js';
import { evaluateFinTechGate } from '../src/core/graphAlgorithms.js';
import { DEFAULT_FINTECH_POLICIES } from '../src/db/fintechPolicies.js';

const settleSource = `const processedKeys = new Map();
export function maskPan(pan = '') { return '****'; }
export async function processSettlement(request, store = processedKeys) {
  const idempotencyKey = request?.headers?.['idempotency-key'] || request?.idempotencyKey;
  if (!idempotencyKey) throw new Error('Missing idempotency');
  if (store.has(idempotencyKey)) return store.get(idempotencyKey);
  store.set(idempotencyKey, true);
  const maskedCard = maskPan(request.cardNumber);
  console.info('Settlement authorized', { idempotencyKey, maskedCard });
  return { status: 'SETTLED' };
}`;

const webhookSource = `import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export function handleSettlementWebhook(event) {
  console.info(\`Processing webhook cardNumber=\${event.pan} tx=\${event.txId}\`);
  const CryptoJS = require('crypto-js');
  return { accepted: true, signature: CryptoJS.HmacSHA256(String(event.txId), 'demo-secret').toString() };
}`;

const demoPkgJson = JSON.stringify({
  name: 'demo-fintech-payments-service',
  dependencies: { 'crypto-js': '^4.2.0', zod: '^3.23.8' }
});

test('extractPackagesFromSource detects dependencies from package.json and ES/CJS imports', () => {
  const pkgs = extractPackagesFromSource({
    packageJsonText: demoPkgJson,
    codeText: `import z from 'zod'; const s = require('node-serialize');`
  });
  assert.ok(pkgs.includes('crypto-js'));
  assert.ok(pkgs.includes('zod'));
  assert.ok(pkgs.includes('node-serialize'));
});

test('analyzeCodeSubmission catches unmasked PII logs and overrides false maskingVerified claims', () => {
  const analysis = analyzeCodeSubmission({
    codeSnippet: webhookSource,
    packageJsonText: demoPkgJson,
    claimedFlags: {
      modifiedFiles: ['/payments/webhook.js'],
      maskingVerified: true, // deliberate false agent self-report!
      hasIdempotencyProof: true, // deliberate false agent self-report!
      hasTestEvidence: true,
      rationale: 'Added webhook handler'
    }
  });

  assert.equal(analysis.hasRealCode, true);
  assert.ok(analysis.lineFindings.length >= 1);
  assert.equal(analysis.lineFindings[0].policyHint, 'PCI-4.0-LOG');
  assert.equal(analysis.verifiedMasking, false);
  assert.equal(analysis.verifiedIdempotency, false);
  assert.ok(analysis.discrepancies.length >= 2);

  const gate = evaluateFinTechGate({
    issueKey: 'PAY-102',
    summary: 'Webhook replay handler',
    labels: ['payments'],
    policies: DEFAULT_FINTECH_POLICIES,
    quorumState: { authorId: 'dev-1', reviewerId: 'sec-2', decision: 'APPROVED' },
    changeManifest: analysis.derivedManifest
  });

  assert.equal(gate.decision, 'BLOCKED');
  const ids = new Set(gate.violations.map((v) => v.policyId));
  assert.ok(ids.has('AGENT-DISCREPANCY'));
  assert.ok(ids.has('PCI-4.0-LOG'));
  assert.ok(ids.has('PCI-4.0-DEP'));
  assert.ok(ids.has('PCI-4.0-IDEM'));
});

test('analyzeCodeSubmission holds corrected code until test evidence is reviewed', () => {
  const analysis = analyzeCodeSubmission({
    codeSnippet: settleSource,
    packageJsonText: JSON.stringify({ dependencies: { zod: '^3.23.8' } }),
    claimedFlags: {
      modifiedFiles: ['/payments/settle.js'],
      hasTestEvidence: true,
      rationale: 'Enforces Idempotency-Key and masks PAN before logging'
    }
  });

  assert.equal(analysis.lineFindings.length, 0);
  assert.equal(analysis.discrepancies.length, 0);
  assert.equal(analysis.verifiedMasking, true);
  assert.equal(analysis.verifiedIdempotency, true);

  const gate = evaluateFinTechGate({
    issueKey: 'PAY-101',
    summary: 'Enforce idempotency key on ACH settlement',
    acClauses: [
      { id: 'AC-1', text: 'Require idempotency key', checked: true },
      { id: 'AC-2', text: 'Mask PAN in telemetry', checked: true }
    ],
    labels: ['payments'],
    policies: DEFAULT_FINTECH_POLICIES,
    linkedAdrs: [{ nodeKey: 'ADR-PCI-14', status: 'ACCEPTED' }],
    quorumState: { authorId: 'dev-1', reviewerId: 'sec-2', decision: 'APPROVED' },
    changeManifest: analysis.derivedManifest
  });

  assert.equal(gate.decision, 'HOLD');
  assert.equal(gate.violations.length, 1);
  assert.equal(gate.cqsBreakdown.completeness, 25);
  assert.equal(gate.cqsBreakdown.connectedness, 35);
  assert.equal(gate.cqsBreakdown.freshness, 25);
});
