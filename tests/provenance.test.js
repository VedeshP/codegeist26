import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENESIS_HASH,
  buildMerkleRoot,
  canonicalize,
  computeLedgerEntryHash,
  computeMerkleProof,
  computePolicyBundleHash,
  sha256Hex,
  verifyMerkleProof,
  verifyProvenanceChain
} from '../src/core/provenance.js';
import { DEFAULT_FINTECH_POLICIES } from '../src/db/fintechPolicies.js';

test('canonicalize sorts nested object keys deterministically', () => {
  const a = { z: 1, a: { d: 4, b: 2 }, arr: [{ y: 2, x: 1 }] };
  const b = { a: { b: 2, d: 4 }, arr: [{ x: 1, y: 2 }], z: 1 };
  assert.equal(canonicalize(a), canonicalize(b));
  assert.equal(sha256Hex(a), sha256Hex(b));
});

test('computePolicyBundleHash is order-independent and sensitive to policy mutation', () => {
  const hash1 = computePolicyBundleHash(DEFAULT_FINTECH_POLICIES);
  const hash2 = computePolicyBundleHash([...DEFAULT_FINTECH_POLICIES].reverse());
  assert.equal(hash1, hash2);

  const mutated = DEFAULT_FINTECH_POLICIES.map((p, idx) =>
    idx === 0 ? { ...p, severity: 'LOW' } : p
  );
  assert.notEqual(hash1, computePolicyBundleHash(mutated));
});

test('verifyProvenanceChain validates multi-entry hash chain and detects tampering', () => {
  const policyBundleHash = computePolicyBundleHash(DEFAULT_FINTECH_POLICIES);
  const e1Base = {
    entryId: 'vg_001',
    issueKey: 'PAY-101',
    actorId: 'agent-rovo-dev',
    actorType: 'AI_AGENT',
    eventType: 'MCP_RATIONALE_LOGGED',
    acHash: sha256Hex('Support idempotent settlement retries'),
    policyBundleHash,
    agentRationale: { addedDeps: [], modifiedFiles: ['src/payments/settle.ts'], reason: 'Added idempotency key check' },
    payload: { confidenceScore: 92 },
    prevHash: GENESIS_HASH,
    timestampIso: '2026-12-21T11:00:00.000Z'
  };
  const e1 = { ...e1Base, entryHash: computeLedgerEntryHash(e1Base) };

  const e2Base = {
    entryId: 'vg_002',
    issueKey: 'PAY-101',
    actorId: 'user-reviewer-2',
    actorType: 'HUMAN',
    eventType: 'QUORUM_APPROVED',
    acHash: e1.acHash,
    policyBundleHash,
    agentRationale: {},
    payload: { approvedBy: 'user-reviewer-2' },
    prevHash: e1.entryHash,
    timestampIso: '2026-12-21T11:05:00.000Z'
  };
  const e2 = { ...e2Base, entryHash: computeLedgerEntryHash(e2Base) };

  const ok = verifyProvenanceChain([e1, e2]);
  assert.equal(ok.valid, true);
  assert.equal(ok.checkedCount, 2);
  assert.equal(ok.headHash, e2.entryHash);

  // Tamper payload in entry 1
  const tamperedPayload = [{ ...e1, payload: { confidenceScore: 99 } }, e2];
  const badPayload = verifyProvenanceChain(tamperedPayload);
  assert.equal(badPayload.valid, false);
  assert.equal(badPayload.brokenAtEntryId, 'vg_001');

  // Break chain linkage at entry 2
  const brokenLink = [e1, { ...e2, prevHash: 'f'.repeat(64) }];
  const badLink = verifyProvenanceChain(brokenLink);
  assert.equal(badLink.valid, false);
  assert.equal(badLink.brokenAtEntryId, 'vg_002');
});

test('Merkle root and inclusion proof verify cleanly and reject altered leaves', () => {
  const leaves = ['a', 'b', 'c', 'd', 'e'].map((v) => sha256Hex(v));
  const root = buildMerkleRoot(leaves);
  assert.equal(root.length, 64);

  for (let i = 0; i < leaves.length; i++) {
    const proof = computeMerkleProof(leaves, i);
    assert.equal(verifyMerkleProof(leaves[i], proof, root), true);
    assert.equal(verifyMerkleProof(sha256Hex('tampered'), proof, root), false);
  }
});
