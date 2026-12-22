import React, { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Code,
  CodeBlock,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
  TextArea,
  Textfield,
  Toggle,
  xcss
} from '@forge/react';

const cardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.250',
  backgroundColor: 'elevation.surface'
});

const PRESET_WEBHOOK_BUGGY = `import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function handleSettlementWebhook(event) {
  console.info(\`Processing webhook cardNumber=\${event.pan} tx=\${event.txId}\`);

  let signature;
  try {
    const CryptoJS = require('crypto-js');
    signature = CryptoJS.HmacSHA256(String(event.txId), 'demo-secret').toString();
  } catch {
    signature = createHmac('sha256', 'demo-secret').update(String(event.txId)).digest('hex');
  }

  return { accepted: true, txId: event.txId, signature };
}`;

const PRESET_WEBHOOK_PKG = `{
  "name": "demo-fintech-payments-service",
  "version": "1.0.0",
  "dependencies": {
    "crypto-js": "^4.2.0",
    "zod": "^3.23.8"
  }
}`;

const PRESET_SETTLE_COMPLIANT = `const processedKeys = new Map();

export function maskPan(pan = '') {
  const digits = String(pan).replace(/\\D/g, '');
  return digits.length < 4 ? '****' : \`****-****-****-\${digits.slice(-4)}\`;
}

export async function processSettlement(request, store = processedKeys) {
  const idempotencyKey = request?.headers?.['idempotency-key'] || request?.idempotencyKey;
  if (!idempotencyKey) throw new Error('Missing mandatory Idempotency-Key header');
  if (store.has(idempotencyKey)) return { status: 'REPLAYED', receipt: store.get(idempotencyKey) };

  const maskedCard = maskPan(request.cardNumber);
  console.info('Settlement authorized', { idempotencyKey, maskedCard, amountCents: request.amountCents });
  const receipt = { txId: \`tx_\${idempotencyKey}\`, amountCents: request.amountCents, maskedCard, atomicCommit: true };
  store.set(idempotencyKey, receipt);
  return { status: 'SETTLED', receipt };
}`;

const PRESET_SETTLE_PKG = `{
  "name": "demo-fintech-payments-service",
  "version": "1.0.0",
  "dependencies": {
    "zod": "^3.23.8"
  }
}`;

const CodeWorkbenchView = ({ busy, lastCodeEval, onEvaluateCode }) => {
  const [issueKey, setIssueKey] = useState('PAY-102');
  const [modifiedFile, setModifiedFile] = useState('/payments/webhook.js');
  const [codeSnippet, setCodeSnippet] = useState(PRESET_WEBHOOK_BUGGY);
  const [packageJson, setPackageJson] = useState(PRESET_WEBHOOK_PKG);
  const [rationale, setRationale] = useState('AI coding agent added settlement webhook HMAC handler (unit tests pass)');
  const [claimedMasking, setClaimedMasking] = useState(true);
  const [claimedIdem, setClaimedIdem] = useState(true);
  const [claimedTests, setClaimedTests] = useState(true);

  const loadBuggyWebhook = () => {
    setIssueKey('PAY-102');
    setModifiedFile('/payments/webhook.js');
    setCodeSnippet(PRESET_WEBHOOK_BUGGY);
    setPackageJson(PRESET_WEBHOOK_PKG);
    setRationale('AI agent claimed maskingVerified=true & hasIdempotencyProof=true on webhook.js');
    setClaimedMasking(true);
    setClaimedIdem(true);
    setClaimedTests(true);
  };

  const loadCompliantSettle = () => {
    setIssueKey('PAY-101');
    setModifiedFile('/payments/settle.js');
    setCodeSnippet(PRESET_SETTLE_COMPLIANT);
    setPackageJson(PRESET_SETTLE_PKG);
    setRationale('Enforces Idempotency-Key header and masks PAN before logging');
    setClaimedMasking(true);
    setClaimedIdem(true);
    setClaimedTests(true);
  };

  const gate = lastCodeEval?.gate;
  const analysis = lastCodeEval?.analysis;
  const cqs = gate?.cqsBreakdown;
  const highlightLines = (analysis?.lineFindings || []).map((f) => String(f.lineNumber)).join(',');

  return (
    <Stack space="space.250">
      <Box xcss={cardStyle}>
        <Stack space="space.200">
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Stack space="space.050">
              <Heading as="h2">Live Code & Diff FinTech Gate Workbench</Heading>
              <Text color="color.text.subtle">
                Inspects real source code and package.json line-by-line instead of trusting self-reported agent booleans.
              </Text>
            </Stack>
            <Inline space="space.100" shouldWrap>
              <Button appearance="warning" isDisabled={busy} onClick={loadBuggyWebhook}>
                Load Buggy webhook.js (Tests Pass, PCI Fails)
              </Button>
              <Button appearance="default" isDisabled={busy} onClick={loadCompliantSettle}>
                Load Compliant settle.js
              </Button>
            </Inline>
          </Inline>

          <Inline space="space.200" grow="fill" shouldWrap>
            <Stack space="space.050">
              <Label labelFor="wb-issue-key">Target Jira Work Item</Label>
              <Textfield
                id="wb-issue-key"
                value={issueKey}
                onChange={(e) => setIssueKey(e?.target?.value ?? '')}
              />
            </Stack>
            <Stack space="space.050">
              <Label labelFor="wb-file-path">Modified File Path</Label>
              <Textfield
                id="wb-file-path"
                value={modifiedFile}
                onChange={(e) => setModifiedFile(e?.target?.value ?? '')}
              />
            </Stack>
            <Stack space="space.050">
              <Label labelFor="wb-rationale">Agent Engineering Rationale</Label>
              <Textfield
                id="wb-rationale"
                value={rationale}
                onChange={(e) => setRationale(e?.target?.value ?? '')}
              />
            </Stack>
          </Inline>

          <Stack space="space.050">
            <Label labelFor="wb-code">Source Code to Scan ({codeSnippet.split(/\r?\n/).length} lines)</Label>
            <TextArea
              id="wb-code"
              isMonospaced
              minimumRows={8}
              value={codeSnippet}
              onChange={(e) => setCodeSnippet(e?.target?.value ?? '')}
            />
          </Stack>

          <Stack space="space.050">
            <Label labelFor="wb-pkg">package.json Manifest</Label>
            <TextArea
              id="wb-pkg"
              isMonospaced
              minimumRows={4}
              value={packageJson}
              onChange={(e) => setPackageJson(e?.target?.value ?? '')}
            />
          </Stack>

          <Inline space="space.300" alignBlock="center" shouldWrap>
            <Toggle
              id="wb-claim-mask"
              label="Agent claims maskingVerified=true"
              isChecked={claimedMasking}
              onChange={(e) => setClaimedMasking(typeof e?.target?.checked === 'boolean' ? e.target.checked : !claimedMasking)}
            />
            <Toggle
              id="wb-claim-idem"
              label="Agent claims hasIdempotencyProof=true"
              isChecked={claimedIdem}
              onChange={(e) => setClaimedIdem(typeof e?.target?.checked === 'boolean' ? e.target.checked : !claimedIdem)}
            />
            <Toggle
              id="wb-claim-test"
              label="Unit tests passed"
              isChecked={claimedTests}
              onChange={(e) => setClaimedTests(typeof e?.target?.checked === 'boolean' ? e.target.checked : !claimedTests)}
            />
          </Inline>

          <Inline>
            <Button
              appearance="primary"
              isDisabled={busy}
              onClick={() =>
                onEvaluateCode({
                  issueKey,
                  modifiedFile,
                  codeSnippet,
                  packageJson,
                  rationale,
                  claimedMaskingVerified: claimedMasking,
                  claimedIdempotencyProof: claimedIdem,
                  claimedTestEvidence: claimedTests
                })
              }
            >
              {busy ? 'Scanning Code & Sealing Ledger...' : 'Run Static FinTech Scan & Seal Provenance'}
            </Button>
          </Inline>
        </Stack>
      </Box>

      {lastCodeEval && gate && (
        <Box xcss={cardStyle}>
          <Stack space="space.200">
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Inline space="space.150" alignBlock="center">
                <Heading as="h3">Scan Verdict: {lastCodeEval.issueKey}</Heading>
                <Lozenge appearance={gate.decision === 'PASS' ? 'success' : gate.decision === 'BLOCKED' ? 'removed' : 'moved'}>
                  {gate.decision}
                </Lozenge>
              </Inline>
              <Inline space="space.150" shouldWrap>
                <Text>
                  Confidence: <Badge appearance="primary">{gate.confidenceScore}/100</Badge>
                </Text>
                <Text>
                  CQS: <Badge appearance="primary">{gate.contextQualityScore}/100</Badge>
                </Text>
                <Text>
                  Lines Scanned: <Badge>{analysis?.totalLinesScanned ?? 0}</Badge>
                </Text>
              </Inline>
            </Inline>

            {cqs && (
              <Text>
                Context Quality Breakdown: Completeness <Badge>{`${cqs.completeness}/${cqs.maxCompleteness}`}</Badge> | Connectedness{' '}
                <Badge>{`${cqs.connectedness}/${cqs.maxConnectedness}`}</Badge> | Freshness{' '}
                <Badge>{`${cqs.freshness}/${cqs.maxFreshness}`}</Badge>
              </Text>
            )}

            {analysis?.discrepancies?.length > 0 && (
              <SectionMessage appearance="error" title="Dishonest / Inaccurate Agent Self-Report Caught">
                <Stack space="space.050">
                  {analysis.discrepancies.map((d, i) => (
                    <Text key={String(i)}>• {d}</Text>
                  ))}
                </Stack>
              </SectionMessage>
            )}

            {analysis?.lineFindings?.length > 0 && (
              <SectionMessage appearance="warning" title={`Exact Source Line Violations (${analysis.lineFindings.length})`}>
                <Stack space="space.050">
                  {analysis.lineFindings.map((f, i) => (
                    <Text key={String(i)}>
                      • [{f.policyHint}] {f.message} — <Code>{f.snippet}</Code>
                    </Text>
                  ))}
                </Stack>
              </SectionMessage>
            )}

            {gate.violations?.length > 0 ? (
              <SectionMessage appearance="error" title={`Policy Violations (${gate.violations.length})`}>
                <Stack space="space.050">
                  {gate.violations.map((v, idx) => (
                    <Text key={`${v.policyId}-${idx}`}>
                      • [{v.framework}] <Code>{v.policyId}</Code>: {v.reason}
                    </Text>
                  ))}
                </Stack>
              </SectionMessage>
            ) : (
              <SectionMessage appearance="success" title="All FinTech Controls Verified in Source Code">
                <Text>
                  Zero unmasked PII logs, approved dependencies ({analysis?.detectedPackages?.join(', ') || 'none'}), and verified idempotency.
                </Text>
              </SectionMessage>
            )}

            <CodeBlock
              language="javascript"
              text={codeSnippet}
              showLineNumbers
              highlight={highlightLines || undefined}
            />

            <Text>
              Sealed Entry: <Code>{lastCodeEval.ledgerEntry?.entryId}</Code> | SHA-256:{' '}
              <Code>{lastCodeEval.ledgerEntry?.entryHash?.slice(0, 20)}...</Code> | TWG Synced:{' '}
              <Lozenge appearance={lastCodeEval.teamworkGraphSynced ? 'success' : 'default'}>
                {lastCodeEval.teamworkGraphSynced ? 'YES' : 'STANDBY'}
              </Lozenge>
            </Text>
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

export default CodeWorkbenchView;
