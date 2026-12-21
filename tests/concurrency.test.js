import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLockAcquisition,
  evaluateQuorumDecision,
  validateFencingToken
} from '../src/core/concurrency.js';

test('Semantic intent lock acquires, detects collisions, allows re-entrant renewal, and takes over expired leases', () => {
  const t0 = 1_000_000;

  const first = evaluateLockAcquisition({
    existingLock: null,
    resourceKey: 'SVC-PAYMENTS',
    requesterId: 'agent-rovo-dev',
    requesterType: 'AI_AGENT',
    issueKey: 'PAY-101',
    lockMode: 'WRITE_INTENT',
    nowMs: t0,
    ttlMs: 60_000
  });
  assert.equal(first.acquired, true);
  assert.equal(first.fencingToken, 1);

  // Concurrent second agent collides while lease active
  const collide = evaluateLockAcquisition({
    existingLock: first.activeLock,
    resourceKey: 'SVC-PAYMENTS',
    requesterId: 'agent-cursor-2',
    requesterType: 'AI_AGENT',
    issueKey: 'PAY-102',
    lockMode: 'WRITE_INTENT',
    nowMs: t0 + 10_000
  });
  assert.equal(collide.acquired, false);
  assert.equal(collide.collision, true);

  // Same agent renews -> fencingToken increments
  const renew = evaluateLockAcquisition({
    existingLock: first.activeLock,
    resourceKey: 'SVC-PAYMENTS',
    requesterId: 'agent-rovo-dev',
    issueKey: 'PAY-101',
    lockMode: 'WRITE_INTENT',
    nowMs: t0 + 20_000,
    ttlMs: 60_000
  });
  assert.equal(renew.acquired, true);
  assert.equal(renew.fencingToken, 2);

  // After TTL expires, second agent takes over with monotonic token 3
  const takeover = evaluateLockAcquisition({
    existingLock: renew.activeLock,
    resourceKey: 'SVC-PAYMENTS',
    requesterId: 'agent-cursor-2',
    issueKey: 'PAY-102',
    lockMode: 'WRITE_INTENT',
    nowMs: t0 + 20_000 + 70_000
  });
  assert.equal(takeover.acquired, true);
  assert.equal(takeover.fencingToken, 3);

  // Stale writer presenting token 2 must be rejected
  const staleCheck = validateFencingToken({
    currentLock: takeover.activeLock,
    presentedToken: 2,
    holderId: 'agent-cursor-2',
    nowMs: t0 + 95_000
  });
  assert.equal(staleCheck.valid, false);
});

test('4-Eyes quorum enforces author != reviewer and optimistic etag concurrency', () => {
  const selfApprove = evaluateQuorumDecision({
    issueKey: 'PAY-101',
    authorId: 'dev-alice',
    reviewerId: 'dev-alice',
    decision: 'APPROVED'
  });
  assert.equal(selfApprove.ok, false);
  assert.equal(selfApprove.code, 'SEPARATION_OF_DUTIES_VIOLATION');

  const validApprove = evaluateQuorumDecision({
    issueKey: 'PAY-101',
    authorId: 'dev-alice',
    reviewerId: 'sec-bob',
    decision: 'APPROVED',
    artifactVersion: 'v1'
  });
  assert.equal(validApprove.ok, true);
  assert.equal(validApprove.quorum.decision, 'APPROVED');

  const staleEtag = evaluateQuorumDecision({
    existingQuorum: validApprove.quorum,
    issueKey: 'PAY-101',
    authorId: 'dev-alice',
    reviewerId: 'sec-carol',
    decision: 'REJECTED',
    expectedEtag: 'wrong-etag-0000'
  });
  assert.equal(staleEtag.ok, false);
  assert.equal(staleEtag.code, 'STALE_ETAG_CONFLICT');
});
