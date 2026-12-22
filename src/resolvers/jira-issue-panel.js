import { issueState, requireEdit } from '../services/verification.js';
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { buildVeriGateCommentAdf } from '../core/adf.js';
import { appendProvenanceEntry, getLedgerEntries } from '../db/ledgerRepository.js';
import {
  acquireSemanticLock,
  getQuorumForIssue,
  listActiveLocks,
  submitQuorumReview
} from '../db/concurrencyRepository.js';

const resolver = new Resolver();

async function evaluateLiveIssue(issueKey, accountId) {
  const { gate, impact, issue, change } = await issueState(issueKey);
  const [locks, quorum, ledger] = await Promise.all([listActiveLocks(), getQuorumForIssue(issueKey), getLedgerEntries({ issueKey, limit: 10 })]);
  const authorId = change.submittedBy;
  return {
    issueKey,
    authorId,
    acClauses: issue.metadata.acClauses,
    gate: { ...gate, canReview: gate.canReview && authorId !== accountId },
    impact: { impactScore: impact.impactScore },
    quorum: quorum && { ...quorum, decision: quorum.artifactVersion === gate.artifactVersion && !gate.stale ? quorum.decision : "STALE" },
    activeLocks: locks.filter((l) => l.issueKey === issueKey || l.resourceKey === issueKey),
    ledger: ledger.map(({entryId, eventType, timestampIso, entryHash}) => ({entryId, eventType, timestampIso, entryHash}))
  };
}

resolver.define('getIssueGateStatus', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  if (!issueKey) return { error: 'No Jira issue key found in context.' };
  return evaluateLiveIssue(issueKey, req.context?.accountId);
});

resolver.define('acquireIssueLock', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  const accountId = req.context?.accountId || 'jira-user';
  await requireEdit(issueKey);
  const lockResult = await acquireSemanticLock({
    resourceKey: issueKey,
    holderId: accountId,
    holderType: 'HUMAN',
    issueKey,
    lockMode: 'WRITE_INTENT'
  });
  const state = await evaluateLiveIssue(issueKey, accountId);
  return { lockResult, ...state };
});

resolver.define('approveIssueQuorum', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  const reviewerId = req.context.accountId;
  await requireEdit(issueKey);
  const { gate, change } = await issueState(issueKey);
  if (!reviewerId || !gate.canReview || gate.artifactVersion !== req.payload?.artifactVersion || !change.submittedBy) {
    throw Error('Refresh to review the current implementation and resolve outstanding findings.');
  }
  const quorumResult = await submitQuorumReview({
    issueKey, reviewerId, authorId: change.submittedBy, artifactVersion: gate.artifactVersion,
    decision: 'APPROVED', expectedEtag: req.payload.expectedEtag || null,
    notes: 'Independent reviewer confirmed test evidence for this version.'
  });
  const state = await evaluateLiveIssue(issueKey, reviewerId);
  return { quorumResult, ...state };
});

resolver.define('postGateVerdictComment', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  const accountId = req.context?.accountId || 'verigate-user';
  const state = await evaluateLiveIssue(issueKey, accountId);

  const gate = state.gate;
  const bullets =
    gate.violations.length > 0
      ? gate.violations.map((v) => `[${v.framework}] ${v.policyId}: ${v.reason}`)
      : [`All ${gate.passedControls.length} FinTech controls verified (CQS ${gate.contextQualityScore}/100).`];

  const commentAdf = buildVeriGateCommentAdf({
    panelType: gate.decision === 'PASS' ? 'success' : gate.decision === 'BLOCKED' ? 'error' : 'warning',
    title: `VeriGate FinTech Compliance Verdict — Confidence ${gate.confidenceScore}/100`,
    statusText: gate.decision,
    statusColor: gate.decision === 'PASS' ? 'green' : gate.decision === 'BLOCKED' ? 'red' : 'yellow',
    bullets
  });

  const commentRes = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: commentAdf })
  });

  if (!commentRes.ok) {
    const errText = await commentRes.text();
    return { commentPosted: false, commentError: `${commentRes.status}: ${errText.slice(0, 120)}`, ...state };
  }

  await appendProvenanceEntry({
    issueKey,
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'VERDICT_COMMENT_POSTED',
    acTextOrHash: issueKey,
    agentRationale: { decision: gate.decision, confidenceScore: gate.confidenceScore },
    payload: { violationsCount: gate.violations.length }
  });

  const updatedState = await evaluateLiveIssue(issueKey, accountId);
  return { commentPosted: true, ...updatedState };
});

export const handler = resolver.getDefinitions();
