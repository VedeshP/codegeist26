import { sha256Hex } from './provenance.js';

/**
 * Evaluates a distributed Semantic Intent Lock request against current lock state.
 * Uses monotonic fencing tokens so stalled writers with expired leases cannot commit stale changes.
 */
export function evaluateLockAcquisition({
  existingLock = null,
  resourceKey,
  requesterId,
  requesterType = 'HUMAN',
  issueKey,
  lockMode = 'WRITE_INTENT',
  contextDigest,
  ttlMs = 15 * 60 * 1000,
  nowMs = Date.now()
}) {
  const prevToken = existingLock ? Number(existingLock.fencingToken || 0) : 0;
  const isExpired = !existingLock || Number(existingLock.expiresAtMs || 0) <= nowMs;

  if (!isExpired && existingLock) {
    const sameHolder = existingLock.holderId === requesterId && existingLock.issueKey === issueKey;

    if (!sameHolder) {
      const bothRead =
        existingLock.lockMode === 'READ_CONTEXT' && lockMode === 'READ_CONTEXT';
      if (!bothRead) {
        return {
          acquired: false,
          collision: true,
          reason: `Resource ${resourceKey} is actively locked (${existingLock.lockMode}) by ${existingLock.holderId} for ${existingLock.issueKey}`,
          fencingToken: prevToken,
          activeLock: existingLock
        };
      }
    }
  }

  const nextToken = prevToken + 1;
  const nextLock = {
    resourceKey,
    holderId: requesterId,
    holderType: requesterType,
    issueKey,
    lockMode,
    fencingToken: nextToken,
    contextDigest: contextDigest || sha256Hex(`${resourceKey}:${issueKey}:${nowMs}`),
    expiresAtMs: nowMs + ttlMs
  };

  return {
    acquired: true,
    collision: false,
    reason: isExpired ? 'Lock acquired cleanly.' : 'Re-entrant lock renewed with incremented fencing token.',
    fencingToken: nextToken,
    activeLock: nextLock
  };
}

/**
 * Validates that a presented fencing token is current (non-stale) and owned by the caller.
 */
export function validateFencingToken({ currentLock, presentedToken, holderId, nowMs = Date.now() }) {
  if (!currentLock) {
    return { valid: false, reason: 'No active semantic lock exists for this resource.' };
  }
  if (Number(currentLock.expiresAtMs) <= nowMs) {
    return { valid: false, reason: 'Semantic lock lease has expired; re-acquire lock before committing.' };
  }
  if (currentLock.holderId !== holderId) {
    return {
      valid: false,
      reason: `Lock owned by ${currentLock.holderId}, not ${holderId}.`
    };
  }
  if (Number(presentedToken) < Number(currentLock.fencingToken)) {
    return {
      valid: false,
      reason: `Stale fencing token ${presentedToken} < current ${currentLock.fencingToken}.`
    };
  }
  return { valid: true, reason: 'Fencing token verified.' };
}

/**
 * Evaluates a 4-Eyes Separation-of-Duties quorum review transition with optimistic etag locking.
 */
export function evaluateQuorumDecision({
  existingQuorum = null,
  issueKey,
  authorId,
  reviewerId,
  decision,
  artifactVersion = 'v1',
  expectedEtag = null,
  notes = ''
}) {
  if (!['APPROVED', 'REJECTED', 'PENDING'].includes(decision)) {
    return { ok: false, code: 'INVALID_DECISION', reason: `Unsupported decision: ${decision}` };
  }

  const effectiveAuthor = existingQuorum?.authorId || authorId;
  if (!effectiveAuthor) {
    return { ok: false, code: 'MISSING_AUTHOR', reason: 'Work item authorId is required for 4-eyes validation.' };
  }

  if (existingQuorum && expectedEtag && existingQuorum.etag !== expectedEtag) {
    return {
      ok: false,
      code: 'STALE_ETAG_CONFLICT',
      reason: `Optimistic concurrency conflict: expected etag ${expectedEtag}, current is ${existingQuorum.etag}.`
    };
  }

  if (decision === 'APPROVED' && reviewerId === effectiveAuthor) {
    return {
      ok: false,
      code: 'SEPARATION_OF_DUTIES_VIOLATION',
      reason: `SOC 2 CC8.1 violation: author (${effectiveAuthor}) cannot self-approve ${issueKey}.`
    };
  }

  const nextEtag = sha256Hex({
    issueKey,
    authorId: effectiveAuthor,
    reviewerId,
    decision,
    artifactVersion,
    prevEtag: existingQuorum?.etag || 'init'
  }).slice(0, 16);

  return {
    ok: true,
    code: 'QUORUM_UPDATED',
    quorum: {
      approvalId: existingQuorum?.approvalId || `q_${issueKey}`,
      issueKey,
      authorId: effectiveAuthor,
      reviewerId,
      artifactVersion,
      etag: nextEtag,
      decision,
      notes
    }
  };
}
