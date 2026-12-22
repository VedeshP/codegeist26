import { sql } from '@forge/sql';
import { publishGlobal } from '@forge/realtime';
import { ensureSchema } from './migrations.js';
import { appendProvenanceEntry } from './ledgerRepository.js';
import { evaluateLockAcquisition, evaluateQuorumDecision } from '../core/concurrency.js';
import { sha256Hex } from '../core/provenance.js';

export const LIVE_CHANNEL = 'verigate-live-events';

/**
 * Safely publishes a real-time WebSocket event to all connected VeriGate UI panels.
 * Never fails the caller if no subscribers or realtime transport encounters a transient warning.
 */
export async function broadcastLiveEvent(eventType, payload = {}) {
  try {
    await publishGlobal(LIVE_CHANNEL, {
      eventType,
      timestampIso: new Date().toISOString(),
      // Global notifications carry no issue details. Views reload authorized state.
    });
  } catch (err) {
    console.warn('Realtime publish warning:', err?.message || err);
  }
}

/**
 * Atomically acquires or renews a Semantic Intent Lock in Forge SQL with fencing tokens
 * and pushes live collision/lock updates over @forge/realtime.
 */
export async function acquireSemanticLock({
  resourceKey,
  holderId,
  holderType = 'HUMAN',
  issueKey,
  lockMode = 'WRITE_INTENT',
  contextDigest = null,
  ttlSeconds = 900
}) {
  await ensureSchema();
  const nowMs = Date.now();

  const existingRes = await sql
    .prepare(
      `SELECT resource_key, holder_id, holder_type, issue_key, lock_mode, fencing_token, context_digest, expires_at_ms
       FROM semantic_locks WHERE resource_key = ?`
    )
    .bindParams(resourceKey)
    .execute();

  const row = existingRes.rows[0];
  const existingLock = row
    ? {
        resourceKey: row.resource_key,
        holderId: row.holder_id,
        holderType: row.holder_type,
        issueKey: row.issue_key,
        lockMode: row.lock_mode,
        fencingToken: Number(row.fencing_token),
        contextDigest: row.context_digest,
        expiresAtMs: Number(row.expires_at_ms)
      }
    : null;

  const evalRes = evaluateLockAcquisition({
    existingLock,
    resourceKey,
    requesterId: holderId,
    requesterType: holderType,
    issueKey,
    lockMode,
    contextDigest: contextDigest || sha256Hex(`${resourceKey}:${issueKey}`),
    ttlMs: ttlSeconds * 1000,
    nowMs
  });

  if (!evalRes.acquired) {
    await appendProvenanceEntry({
      issueKey,
      actorId: holderId,
      actorType: holderType,
      eventType: 'SEMANTIC_LOCK_COLLISION',
      acTextOrHash: resourceKey,
      agentRationale: { resourceKey, conflictingHolder: existingLock.holderId, conflictingIssue: existingLock.issueKey },
      payload: { fencingToken: existingLock.fencingToken, reason: evalRes.reason }
    });

    await broadcastLiveEvent('LOCK_COLLISION', {
      resourceKey,
      issueKey,
      requesterId: holderId,
      conflictingHolder: existingLock.holderId,
      conflictingIssue: existingLock.issueKey,
      reason: evalRes.reason
    });

    return evalRes;
  }

  const next = evalRes.activeLock;

  if (!existingLock) {
    await sql
      .prepare(
        `INSERT INTO semantic_locks (
          resource_key, holder_id, holder_type, issue_key, lock_mode, fencing_token, context_digest, expires_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          holder_id = IF(expires_at_ms <= ?, VALUES(holder_id), holder_id),
          fencing_token = IF(expires_at_ms <= ?, fencing_token + 1, fencing_token)`
      )
      .bindParams(
        next.resourceKey,
        next.holderId,
        next.holderType,
        next.issueKey,
        next.lockMode,
        next.fencingToken,
        next.contextDigest,
        next.expiresAtMs,
        nowMs,
        nowMs
      )
      .execute();
    const winner = await sql.prepare('SELECT holder_id, fencing_token FROM semantic_locks WHERE resource_key=?').bindParams(resourceKey).execute();
    const row = winner.rows[0];
    if (row?.holder_id !== holderId || Number(row.fencing_token) !== next.fencingToken) {
      return { acquired: false, collision: true, reason: 'Another editor reserved this resource.' };
    }
  } else {
    const updateRes = await sql
      .prepare(
        `UPDATE semantic_locks
         SET holder_id = ?, holder_type = ?, issue_key = ?, lock_mode = ?,
             fencing_token = ?, context_digest = ?, expires_at_ms = ?, updated_at = CURRENT_TIMESTAMP
         WHERE resource_key = ? AND fencing_token = ?`
      )
      .bindParams(
        next.holderId,
        next.holderType,
        next.issueKey,
        next.lockMode,
        next.fencingToken,
        next.contextDigest,
        next.expiresAtMs,
        resourceKey,
        existingLock.fencingToken
      )
      .execute();

    // Verify if another concurrent caller beat us to the token increment
    const verifyRes = await sql
      .prepare(`SELECT holder_id, issue_key, fencing_token FROM semantic_locks WHERE resource_key = ?`)
      .bindParams(resourceKey)
      .execute();
    const actual = verifyRes.rows[0];
    if (actual && (actual.holder_id !== next.holderId || Number(actual.fencing_token) !== next.fencingToken)) {
      return {
        acquired: false,
        collision: true,
        reason: `Concurrent race lost on ${resourceKey}; active holder is ${actual.holder_id} (token ${actual.fencing_token}).`,
        fencingToken: Number(actual.fencing_token),
        activeLock: actual
      };
    }
    void updateRes;
  }

  await appendProvenanceEntry({
    issueKey,
    actorId: holderId,
    actorType: holderType,
    eventType: 'SEMANTIC_LOCK_ACQUIRED',
    acTextOrHash: next.contextDigest,
    agentRationale: { resourceKey, lockMode, fencingToken: next.fencingToken },
    payload: { expiresAtMs: next.expiresAtMs }
  });

  await broadcastLiveEvent('LOCK_ACQUIRED', {
    resourceKey,
    issueKey,
    holderId,
    holderType,
    lockMode,
    fencingToken: next.fencingToken
  });

  return evalRes;
}

/**
 * Releases an active semantic lock owned by holderId.
 */
export async function releaseSemanticLock({ resourceKey, holderId }) {
  await ensureSchema();

  const { rows } = await sql
    .prepare(`SELECT issue_key, holder_id, fencing_token FROM semantic_locks WHERE resource_key = ?`)
    .bindParams(resourceKey)
    .execute();

  if (rows.length === 0) {
    return { released: false, reason: `No lock found for ${resourceKey}` };
  }

  const row = rows[0];
  if (row.holder_id !== holderId) {
    return { released: false, reason: `Cannot release lock owned by ${row.holder_id}` };
  }

  await sql.prepare(`DELETE FROM semantic_locks WHERE resource_key = ? AND holder_id = ?`).bindParams(resourceKey, holderId).execute();

  await broadcastLiveEvent('LOCK_RELEASED', {
    resourceKey,
    issueKey: row.issue_key,
    holderId,
    fencingToken: Number(row.fencing_token)
  });

  return { released: true, resourceKey };
}

/**
 * Lists all active (unexpired) semantic locks.
 */
export async function listActiveLocks() {
  await ensureSchema();
  const { rows } = await sql
    .prepare(
      `SELECT resource_key, holder_id, holder_type, issue_key, lock_mode, fencing_token, context_digest, expires_at_ms
       FROM semantic_locks WHERE expires_at_ms > ? ORDER BY updated_at DESC`
    )
    .bindParams(Date.now())
    .execute();

  return rows.map((r) => ({
    resourceKey: r.resource_key,
    holderId: r.holder_id,
    holderType: r.holder_type,
    issueKey: r.issue_key,
    lockMode: r.lock_mode,
    fencingToken: Number(r.fencing_token),
    contextDigest: r.context_digest,
    expiresAtMs: Number(r.expires_at_ms)
  }));
}

/**
 * Retrieves current 4-eyes quorum record for an issue.
 */
export async function getQuorumForIssue(issueKey) {
  await ensureSchema();
  const { rows } = await sql
    .prepare(
      `SELECT approval_id, issue_key, author_id, reviewer_id, artifact_version, etag, decision, notes
       FROM quorum_approvals WHERE issue_key = ?`
    )
    .bindParams(issueKey)
    .execute();

  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    approvalId: r.approval_id,
    issueKey: r.issue_key,
    authorId: r.author_id,
    reviewerId: r.reviewer_id,
    artifactVersion: r.artifact_version,
    etag: r.etag,
    decision: r.decision,
    notes: r.notes
  };
}

/**
 * Submits a 4-Eyes Separation-of-Duties quorum review with optimistic etag concurrency control.
 */
export async function submitQuorumReview({
  issueKey,
  authorId,
  reviewerId,
  decision,
  artifactVersion = 'v1',
  expectedEtag = null,
  notes = ''
}) {
  await ensureSchema();
  const existing = await getQuorumForIssue(issueKey);

  const transition = evaluateQuorumDecision({
    existingQuorum: existing?.artifactVersion === artifactVersion ? existing : null,
    issueKey,
    authorId,
    reviewerId,
    decision,
    artifactVersion,
    expectedEtag,
    notes
  });

  if (!transition.ok) {
    return transition;
  }

  const q = transition.quorum;
  const conflict = { ok: false, code: 'STALE_REVIEW', reason: 'Review changed. Refresh before retrying.' };
  if ((existing?.etag || null) !== expectedEtag) return conflict;
  if (existing) {
    await sql.prepare('UPDATE quorum_approvals SET author_id=?, reviewer_id=?, artifact_version=?, etag=?, decision=?, notes=? WHERE issue_key=? AND etag=?')
      .bindParams(q.authorId, q.reviewerId, q.artifactVersion, q.etag, q.decision, q.notes, issueKey, expectedEtag).execute();
  } else {
    await sql.prepare('INSERT IGNORE INTO quorum_approvals (approval_id, issue_key, author_id, reviewer_id, artifact_version, etag, decision, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bindParams(q.approvalId, issueKey, q.authorId, q.reviewerId, q.artifactVersion, q.etag, q.decision, q.notes).execute();
  }
  if ((await getQuorumForIssue(issueKey))?.etag !== q.etag) return conflict;

  await appendProvenanceEntry({
    issueKey,
    actorId: reviewerId,
    actorType: 'HUMAN',
    eventType: `QUORUM_${q.decision}`,
    acTextOrHash: q.artifactVersion,
    agentRationale: { authorId: q.authorId, reviewerId: q.reviewerId, etag: q.etag },
    payload: { decision: q.decision, notes: q.notes }
  });

  await broadcastLiveEvent('QUORUM_UPDATED', {
    issueKey: q.issueKey,
    decision: q.decision,
    reviewerId: q.reviewerId,
    etag: q.etag
  });

  return transition;
}
