import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCodeSubmission } from '../src/core/codeAnalyzer.js';
import { scheduleReleaseWaves } from '../src/core/graphAlgorithms.js';
import { paymentWalkthrough } from '../src/core/walkthrough.js';
import { readiness } from '../src/core/readiness.js';
import { DEFAULT_FINTECH_POLICIES as policies } from '../src/db/fintechPolicies.js';
import { FIXED_WEBHOOK } from '../src/core/webhookExamples.js';

const scan = codeSnippet => analyzeCodeSubmission({ codeSnippet, claimedFlags: { hasTestEvidence: true } }).derivedManifest;
function fixture() {
  const issue = { nodeKey: 'PAY-102', nodeType: 'JIRA_ISSUE', title: 'Payment transaction', metadata: {} };
  const graph = { nodes: [issue], edges: [], quorumByIssue: {} };
  const evaluate = submission => readiness(graph, issue, policies, submission);
  const { gate, change } = evaluate({ ...scan(FIXED_WEBHOOK), submittedBy: 'a' });
  issue.metadata.changeManifest = change;
  graph.quorumByIssue[issue.nodeKey] = { decision: 'APPROVED', authorId: 'a', reviewerId: 'b', artifactVersion: gate.artifactVersion };
  return { issue, graph, evaluate };
}

test('one issue and two policy versions produce six reproducible decisions', () => {
  const steps = paymentWalkthrough();
  assert.deepEqual(steps.map(s => s.gate.decision), ['BLOCKED','HOLD','PASS','HOLD','HOLD','PASS']);
  assert.ok(steps.every(s => s.gate.issueKey === 'PAY-102'));
  assert.equal(steps[3].gate.stale, true);
  assert.equal(steps[2].gate.codeDigest, steps[5].gate.codeDigest);
  assert.notEqual(steps[2].gate.artifactVersion, steps[5].gate.artifactVersion);
});

for (const input of ['', '// nothing', 'const x =', 'function submit() { return 1; }']) {
  test('unsupported or insufficient evidence cannot pass: ' + input, () => {
    const { evaluate } = fixture();
    const result = evaluate(scan(input));
    assert.equal(result.gate.decision, 'HOLD');
    assert.equal(result.gate.canReview, false);
  });
}

test('multiline logging detected without retaining source or raw log arguments', () => {
  const value = scan("console.log(\n request.pan, 'private-value'\n)");
  assert.equal(value.lineFindings[0].lineNumber, 2);
  assert.ok(!JSON.stringify(value).includes('private-value'));
  assert.equal(scan('console.log(maskPan(request.cardNumber))').lineFindings.length, 0);
  assert.equal(scan('console.log(maskPan(a.pan), a.cvc)').lineFindings.length, 1);
});

test('agent claims are insufficient and reviews expire with changed evidence', () => {
  const { evaluate, graph, issue } = fixture();
  assert.equal(evaluate().gate.decision, 'PASS');
  assert.equal(evaluate({ ...scan(FIXED_WEBHOOK + '\n// new'), submittedBy: 'a' }).gate.decision, 'HOLD');
  graph.quorumByIssue['PAY-102'].reviewerId = 'a';
  assert.equal(evaluate().gate.decision, 'HOLD');
  graph.quorumByIssue['PAY-102'].reviewerId = 'b';
  issue.metadata.acClauses = [{ text: 'Changed acceptance criteria' }];
  assert.equal(evaluate().gate.stale, true);
  assert.equal(evaluate().gate.decision, 'HOLD');
});

test('an open incident blocks an approved change until resolution', () => {
  const { evaluate, graph } = fixture();
  graph.nodes.push({ nodeType: 'JSM_INCIDENT', nodeKey: 'INC-1', complianceStatus: 'OPEN' });
  graph.edges.push({ sourceKey: 'PAY-102', targetKey: 'INC-1' });
  assert.equal(evaluate().gate.decision, 'BLOCKED');
  graph.nodes[1].complianceStatus = 'RESOLVED';
  assert.equal(evaluate().gate.decision, 'PASS');
});

test('held, blocked, missing, cyclic and transitively blocked work stays out of waves', () => {
  const task = (issueKey, dependsOn = [], decision = 'PASS') => ({ issueKey, decision, dependsOn });
  const plan = scheduleReleaseWaves([task('a', [], 'BLOCKED'), task('b',['a']), task('c', [], 'HOLD'),
    task('d',['b']), task('e',['f']), task('f',['e']), task('g',['missing'])]);
  assert.equal(plan.waves.length, 0);
  assert.equal(plan.deferredBlocked.length, 7);
});

test('resource contention cannot place a dependent alongside its prerequisite', () => {
  const task = (issueKey, sharedResources, dependsOn = []) => ({ issueKey, sharedResources, dependsOn, decision: 'PASS' });
  const plan = scheduleReleaseWaves([task('a',['x']), task('b',['x']), task('c',[],['b'])]);
  assert.deepEqual(plan.waves.map(w => w.items.map(t => t.issueKey)), [['a'],['b'],['c']]);
});
