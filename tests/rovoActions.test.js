import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDynamicPolicyContext } from '../src/core/policyContext.js';
import { DEFAULT_FINTECH_POLICIES } from '../src/db/fintechPolicies.js';

test('buildDynamicPolicyContext compiles live FinTech policies, active locks, and TWG links', () => {
  const compiled = buildDynamicPolicyContext({
    issueKey: 'PAY-101',
    policies: DEFAULT_FINTECH_POLICIES,
    activeLocks: [
      {
        resourceKey: 'SVC-PAYMENTS',
        holderId: 'agent-rovo-dev',
        issueKey: 'PAY-101',
        lockMode: 'WRITE_INTENT',
        fencingToken: 2
      },
      {
        resourceKey: 'UNRELATED-OTHER',
        holderId: 'someone',
        issueKey: 'OPS-9',
        lockMode: 'WRITE_INTENT',
        fencingToken: 1
      }
    ],
    acClauses: [{ id: 'AC-1', text: 'Require idempotency key', checked: true }],
    linkedIssues: [{ key: 'PAY-100', summary: 'Base schema', status: 'Done' }],
    twgUserWorkItems: [{ key: 'PAY-101', summary: 'Settlement retry', status: 'In Progress' }],
    impactScore: 52
  });

  assert.equal(compiled.issueKey, 'PAY-101');
  assert.equal(compiled.activePolicyCount, DEFAULT_FINTECH_POLICIES.length);
  assert.equal(compiled.activeSemanticLocks.length, 1);
  assert.equal(compiled.activeSemanticLocks[0].resourceKey, 'SVC-PAYMENTS');
  assert.equal(compiled.teamworkGraphContext.linkedIssuesCount, 1);
  assert.equal(compiled.downstreamImpactScore, 52);
});
