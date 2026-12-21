import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { extractAcceptanceCriteria } from '../core/adf.js';
import { evaluateFinTechGate, computeDependencyImpact } from '../core/graphAlgorithms.js';
import { listPolicies, seedDefaultPolicies, getLedgerEntries } from '../db/ledgerRepository.js';
import { loadGraphSnapshot, upsertArtifactNode } from '../db/graphRepository.js';
import {
  acquireSemanticLock,
  getQuorumForIssue,
  listActiveLocks,
  submitQuorumReview
} from '../db/concurrencyRepository.js';

const resolver = new Resolver();

async function evaluateLiveIssue(issueKey, accountId) {
  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
  }

  let issueData = null;
  try {
    const res = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,creator,reporter,issuelinks`);
    if (res.ok) issueData = await res.json();
  } catch (err) {
    console.warn('Live Jira fetch skipped:', err?.message || err);
  }

  const fields = issueData?.fields || {};
  const parsedAc = extractAcceptanceCriteria(fields.description || '');
  const authorId = fields.reporter?.accountId || fields.creator?.accountId || accountId || 'jira-author';

  if (issueData) {
    await upsertArtifactNode({
      nodeKey: issueKey,
      nodeType: 'JIRA_ISSUE',
      title: fields.summary || issueKey,
      versionTag: parsedAc.acHash.slice(0, 10),
      contentHash: parsedAc.acHash,
      complianceStatus: 'PENDING',
      metadata: {
        labels: fields.labels || [],
        authorId,
        acClauses: parsedAc.clauses
      }
    });
  }

  const [graph, locks, quorum, ledger] = await Promise.all([
    loadGraphSnapshot(),
    listActiveLocks(),
    getQuorumForIssue(issueKey),
    getLedgerEntries({ issueKey, limit: 10 })
  ]);

  const impact = computeDependencyImpact({
    rootKey: issueKey,
    nodes: graph.nodes,
    edges: graph.edges,
    activeLockCounts: graph.activeLockCounts
  });

  const issueNode = graph.nodes.find((n) => n.nodeKey === issueKey);
  const meta = issueNode?.metadata || {};

  const gate = evaluateFinTechGate({
    issueKey,
    summary: fields.summary || issueNode?.title || issueKey,
    acClauses: parsedAc.clauses.length > 0 ? parsedAc.clauses : meta.acClauses || [],
    labels: fields.labels || meta.labels || [],
    policies,
    linkedAdrs: [],
    openIncidents: [],
    propagationScore: impact.impactScore,
    staleDriftReasons:
      issueNode?.complianceStatus === 'DRIFT_DETECTED'
        ? ['Upstream Confluence ADR/Policy updated after initial snapshot']
        : [],
    quorumState: quorum || meta.quorumState || { authorId, reviewerId: null, decision: 'PENDING' },
    changeManifest: meta.changeManifest || {}
  });

  return {
    issueKey,
    authorId,
    acClauses: parsedAc.clauses,
    gate,
    impact,
    quorum,
    activeLocks: locks.filter((l) => l.issueKey === issueKey || l.resourceKey === issueKey),
    ledger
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
  const lockResult = await acquireSemanticLock({
    resourceKey: req.payload?.resourceKey || issueKey,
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
  const reviewerId = req.context?.accountId || 'reviewer';
  const authorId = req.payload?.authorId || 'unknown-author';
  const quorumResult = await submitQuorumReview({
    issueKey,
    authorId,
    reviewerId,
    decision: req.payload?.decision || 'APPROVED',
    expectedEtag: req.payload?.expectedEtag || null,
    notes: '4-eyes review submitted from Jira Issue Panel'
  });
  const state = await evaluateLiveIssue(issueKey, reviewerId);
  return { quorumResult, ...state };
});

export const handler = resolver.getDefinitions();
