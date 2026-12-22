import { BUGGY_WEBHOOK, BUGGY_PKG, FIXED_WEBHOOK, FIXED_PKG } from './webhookExamples.js';
import { DEFAULT_FINTECH_POLICIES } from '../db/fintechPolicies.js';
import { analyzeCodeSubmission } from './codeAnalyzer.js';
import { readiness } from './readiness.js';

// This graph lives for one invocation. It cannot change production issues or approvals.
export function paymentWalkthrough() {
  const issue = { nodeKey: 'PAY-102', nodeType: 'JIRA_ISSUE', title: 'Payment webhook', metadata: { labels: ['payments'] } };
  const policy = { nodeKey: 'CONF-DEMO', nodeType: 'CONFLUENCE_POLICY', versionTag: 'v3', complianceStatus: 'ACCEPTED' };
  const graph = { nodes: [issue, policy], edges: [{ sourceKey: issue.nodeKey, targetKey: policy.nodeKey, edgeType: 'GOVERNED_BY' }], quorumByIssue: {} };
  const steps = [];
  function capture(title, source, pkg) {
    const analysis = source && analyzeCodeSubmission({ codeSnippet: source, packageJsonText: pkg,
      claimedFlags: { modifiedFiles: ['/payments/webhook.js'], maskingVerified: true, hasIdempotencyProof: true, hasTestEvidence: true } });
    const { gate, change } = readiness(graph, issue, DEFAULT_FINTECH_POLICIES,
      analysis ? { ...analysis.derivedManifest, submittedBy: 'demo-author' } : null);
    issue.metadata.changeManifest = change;
    steps.push({ title, gate, source: source || FIXED_WEBHOOK, version: policy.versionTag });
  }
  function approve() {
    graph.quorumByIssue[issue.nodeKey] = { authorId: 'demo-author', reviewerId: 'demo-peer',
      artifactVersion: steps.at(-1).gate.artifactVersion, decision: 'APPROVED' };
    capture('Peer confirms tests and approves this version');
  }
  capture('Agent claims the webhook is ready', BUGGY_WEBHOOK, BUGGY_PKG);
  capture('Corrected webhook submitted for review', FIXED_WEBHOOK, FIXED_PKG);
  approve();
  policy.versionTag = 'v4';
  capture('Payment policy changed. Previous evidence is stale.');
  capture('Webhook checked against the revised policy', FIXED_WEBHOOK, FIXED_PKG);
  approve();
  return steps;
}
