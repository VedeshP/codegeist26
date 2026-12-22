import React, { useState } from 'react';
import { Box, Button, CodeBlock, Heading, Inline, Label, Lozenge, SectionMessage, Stack, Text, TextArea, Textfield } from '@forge/react';
import { invoke } from '@forge/bridge';

// Each node selects the actual decision snapshot returned by the resolver.
function DecisionFlow({ steps, index, onSelect }) {
  const labels = ['Agent submission', 'Fixed webhook', 'Peer approval', 'Policy changed', 'Recheck', 'New approval'];
  const transitions = ['Fix code', 'Review', 'Revise policy', 'Recheck code', 'Review again'];
  return (
    <Stack space="space.100">
      <Heading as="h3">Explore the decision path</Heading>
      {[0, 3].map(start =>
        <Stack key={start} space="space.075">
          <Text>{start === 0 ? 'Policy v3' : 'After the policy changes to v4'}</Text>
          <Inline alignBlock="center" space="space.100" shouldWrap>
            {steps.slice(start, start + 3).map(({ gate }, offset) => {
              const i = start + offset;
              return (
                <Inline key={i} space="space.100" alignBlock="center">
                  {offset > 0 && <Text>{transitions[i-1]} →</Text>}
                  <Button appearance={index === i ? 'primary' : 'default'} onClick={() => onSelect(i)}>
                    {i + 1}. {labels[i]} · {gate.decision}
                  </Button>
                </Inline>
              );
            })}
          </Inline>
          {start === 0 && <Text>↓ {transitions[2]} · The same code now needs a new review</Text>}
        </Stack>
      )}
    </Stack>
  );
}

function Decision({ gate }) {
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={gate.decision === 'PASS' ? 'success' : gate.decision === 'BLOCKED' ? 'removed' : 'moved'}>
          {gate.decision}
        </Lozenge>
        <Text>{gate.passedControls.length} checks passed</Text>
      </Inline>
      {gate.violations.map((v,i) => <Text key={i}>{v.policyId} · {v.reason}</Text>)}
      {gate.canReview && gate.decision === 'HOLD' && <Text>Ask a different reviewer to confirm the tests in the Jira issue panel.</Text>}
      {gate.decision === 'PASS' && <Text>Current evidence and review match this version.</Text>}
    </Stack>
  );
}

export default function CodeWorkbenchView({ demo, busy, lastCodeEval, onEvaluateCode }) {
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [issueKey, setIssue] = useState('');
  const [codeSnippet, setCode] = useState('');
  const [packageJson, setPackage] = useState('');
  const [dirty, setDirty] = useState(true);
  const step = steps[index];
  async function start() {
    setPending(true);
    setError('');
    try { setSteps(await invoke('paymentWalkthrough')); }
    catch { setError('Unable to load the example. Try again.'); }
    finally { setPending(false); }
  }
  if (demo) return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Heading as="h2">PAY-102 · Can this payment webhook ship?</Heading>
        <Text>Guided example with simulated policy revisions and peer reviews. No site data changes.</Text>
        {error && <Text>{error}</Text>}
        {!step ? <Button appearance="primary" isDisabled={pending} onClick={start}>{pending ? 'Checking webhook...' : 'Check the agent submission'}</Button> :
          <Stack space="space.200">
            <DecisionFlow steps={steps} index={index} onSelect={setIndex} />
            <Text>Step {index + 1} of {steps.length} · Payment policy {step.version} · Code {step.gate.codeDigest.slice(0,12)}</Text>
            <Heading as="h3">{step.title}</Heading>
            <Decision gate={step.gate} />
            <Inline space="space.150" shouldWrap>
              <Button appearance="primary" onClick={() => setIndex((index + 1) % steps.length)}>
                {['Apply webhook fix','Simulate peer review','Update policy to v4','Recheck the same code','Renew peer review','Replay example'][index]}
              </Button>
              {index > 0 && <Button onClick={() => setIndex(index - 1)}>Back</Button>}
            </Inline>
            <CodeBlock language="javascript" text={step.source} showLineNumbers />
            <Heading as="h3">Evidence through this step</Heading>
            {steps.slice(0,index+1).map((s,i) => <Text key={i}>{i+1}. {s.gate.decision} · {s.version} · {s.title}</Text>)}
          </Stack>}
      </Stack>
    </Box>
  );
  const change = set => e => { setDirty(true); set(e.target.value); };
  return (
    <Stack space="space.150">
      <Heading as="h2">Verify a Jira change</Heading>
      <Text>Use sanitized JavaScript or TypeScript. The scanner checks patterns and records evidence, without running your code or tests.</Text>
      <Label labelFor="key">Jira issue key</Label>
      <Textfield id="key" value={issueKey} onChange={change(setIssue)} placeholder="PAY-102" />
      <Label labelFor="source">Payment implementation</Label>
      <TextArea id="source" value={codeSnippet} onChange={change(setCode)} minimumRows={10} />
      <Label labelFor="pkg">package.json (optional)</Label>
      <TextArea id="pkg" value={packageJson} onChange={change(setPackage)} minimumRows={3} />
      <Button appearance="primary" isDisabled={busy || !issueKey.trim() || !codeSnippet.trim()}
        onClick={async () => { if (await onEvaluateCode({ issueKey, codeSnippet, packageJson })) setDirty(false); }}>
        {busy ? 'Checking...' : 'Verify change'}
      </Button>
      {!dirty && lastCodeEval && <SectionMessage title={lastCodeEval.issueKey + ' · Last submission'} appearance="information">
        <Decision gate={lastCodeEval.gate} />
        <Text>Code digest {lastCodeEval.gate.codeDigest}</Text>
      </SectionMessage>}
    </Stack>
  );
}
