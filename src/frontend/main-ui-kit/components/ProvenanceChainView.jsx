import React from 'react';
import {
  Badge,
  Box,
  Button,
  Code,
  CodeBlock,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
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

const chainBlockStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  backgroundColor: 'elevation.surface.raised'
});

const selectedChainBlockStyle = xcss({
  borderColor: 'color.border.selected',
  borderStyle: 'solid',
  borderWidth: 'border.width.selected',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  backgroundColor: 'elevation.surface.raised'
});

const ProvenanceChainView = ({
  entries = [],
  integrity,
  selectedInspection,
  busy,
  onInspectEntry,
  onSimulateTamper
}) => {
  // Display chronological genesis -> head order for visual chain linkage
  const chronological = [...entries].sort((a, b) => a.seqId - b.seqId);
  const inspected = selectedInspection?.entry || chronological[chronological.length - 1] || null;
  const merkleProof = selectedInspection?.merkleProof || [];
  const tamperResult = selectedInspection?.tamperSimulation || null;

  return (
    <Stack space="space.250">
      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Stack space="space.050">
              <Heading as="h2">Interactive Hash-Chained Provenance & Merkle Explorer</Heading>
              <Text color="color.text.subtle">
                Every entry links cryptographically via prevHash → entryHash (SHA-256) and rolls up into the portfolio Merkle Root.
              </Text>
            </Stack>
            <Inline space="space.100" shouldWrap>
              {inspected && (
                <Button
                  appearance="warning"
                  isDisabled={busy}
                  onClick={() => onSimulateTamper(inspected.entryId)}
                >
                  Simulate 1-Byte Tamper Attack
                </Button>
              )}
            </Inline>
          </Inline>

          {integrity && (
            <SectionMessage
              appearance={integrity.valid ? 'success' : 'error'}
              title={integrity.valid ? 'Full Hash Chain & Merkle Root Verified' : 'Chain Integrity Alert'}
            >
              <Text>
                Checked {integrity.checkedCount ?? entries.length} entries | Head Hash:{' '}
                <Code>{integrity.headHash ? `${integrity.headHash.slice(0, 20)}...` : 'GENESIS'}</Code> | Merkle Root:{' '}
                <Code>{integrity.merkleRoot || 'N/A'}</Code>
              </Text>
            </SectionMessage>
          )}

          {tamperResult && (
            <SectionMessage
              appearance={tamperResult.detected ? 'success' : 'error'}
              title={
                tamperResult.detected
                  ? `Tamper Test Passed: Caught In-Memory Mutation at ${tamperResult.brokenAtEntryId}`
                  : 'Tamper Not Detected'
              }
            >
              <Stack space="space.050">
                <Text>
                  Simulated altering 1 field in block <Code>{tamperResult.targetEntryId}</Code> (live Forge SQL ledger remained untouched).
                </Text>
                <Text>
                  Verifier Output: <Code>{tamperResult.reason}</Code>
                </Text>
              </Stack>
            </SectionMessage>
          )}
        </Stack>
      </Box>

      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Heading as="h3">Hash-Chained Flow (GENESIS → Head)</Heading>
          <Box xcss={chainBlockStyle}>
            <Inline space="space.150" alignBlock="center" shouldWrap>
              <Lozenge appearance="inprogress">GENESIS ANCHOR</Lozenge>
              <Code>{'0'.repeat(24)}...</Code>
              <Text color="color.text.subtle">Root cryptographic anchor for block #1</Text>
            </Inline>
          </Box>

          {chronological.length === 0 ? (
            <Text color="color.text.subtle">No provenance entries recorded yet.</Text>
          ) : (
            chronological.map((entry) => {
              const isSelected = inspected?.entryId === entry.entryId;
              return (
                <Box key={entry.entryId} xcss={isSelected ? selectedChainBlockStyle : chainBlockStyle}>
                  <Stack space="space.100">
                    <Inline spread="space-between" alignBlock="center" shouldWrap>
                      <Inline space="space.100" alignBlock="center" shouldWrap>
                        <Badge appearance={isSelected ? 'primary' : 'default'}>{`#${entry.seqId}`}</Badge>
                        <Lozenge appearance="inprogress">{entry.issueKey}</Lozenge>
                        <Code>{entry.eventType}</Code>
                        <Text color="color.text.subtle">
                          {entry.actorType}: {entry.actorId}
                        </Text>
                      </Inline>
                      <Button
                        appearance={isSelected ? 'primary' : 'subtle'}
                        isDisabled={busy}
                        onClick={() => onInspectEntry(entry.entryId)}
                      >
                        {isSelected ? 'Selected Block' : 'Inspect Block & Merkle Proof'}
                      </Button>
                    </Inline>
                    <Text>
                      Link: <Code>{`${entry.prevHash.slice(0, 14)}...`}</Code> → Entry:{' '}
                      <Code>{`${entry.entryHash.slice(0, 14)}...`}</Code> | AC Hash:{' '}
                      <Code>{`${entry.acHash.slice(0, 12)}...`}</Code> | Policy Bundle:{' '}
                      <Code>{`${entry.policyBundleHash.slice(0, 12)}...`}</Code>
                    </Text>
                  </Stack>
                </Box>
              );
            })
          )}
        </Stack>
      </Box>

      {inspected && (
        <Box xcss={cardStyle}>
          <Stack space="space.200">
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Heading as="h3">
                Block #{inspected.seqId} Forensic Record ({inspected.entryId})
              </Heading>
              <Lozenge appearance={selectedInspection?.proofVerified === false ? 'removed' : 'success'}>
                {selectedInspection?.proofVerified === false
                  ? 'PROOF UNVERIFIED'
                  : 'MERKLE INCLUSION PROOF VERIFIED'}
              </Lozenge>
            </Inline>

            <Stack space="space.075">
              <Text>
                Timestamp: <Code>{inspected.timestampIso}</Code> | Work Item: <Lozenge>{inspected.issueKey}</Lozenge>
              </Text>
              <Text>
                Prev Hash: <Code>{inspected.prevHash}</Code>
              </Text>
              <Text>
                Entry Hash: <Code>{inspected.entryHash}</Code>
              </Text>
              <Text>
                AC Digest: <Code>{inspected.acHash}</Code>
              </Text>
              <Text>
                Policy Bundle Hash: <Code>{inspected.policyBundleHash}</Code>
              </Text>
            </Stack>

            <Stack space="space.075">
              <Heading as="h4">Merkle Inclusion Proof Path ({merkleProof.length} Sibling Step(s))</Heading>
              {merkleProof.length === 0 ? (
                <Text color="color.text.subtle">
                  Single-leaf Merkle tree (entryHash == merkleRoot) or click "Inspect Block & Merkle Proof" to expand sibling path.
                </Text>
              ) : (
                <Stack space="space.050">
                  {merkleProof.map((step, idx) => (
                    <Text key={String(idx)}>
                      • Step {idx + 1}: combine with <Lozenge>{step.position.toUpperCase()}</Lozenge> sibling{' '}
                      <Code>{step.hash}</Code>
                    </Text>
                  ))}
                </Stack>
              )}
            </Stack>

            <Stack space="space.075">
              <Heading as="h4">Agent / System Rationale JSON</Heading>
              <CodeBlock
                language="json"
                text={JSON.stringify(inspected.agentRationale || {}, null, 2)}
                showLineNumbers
              />
            </Stack>

            <Stack space="space.075">
              <Heading as="h4">Verified Gate Payload JSON</Heading>
              <CodeBlock
                language="json"
                text={JSON.stringify(inspected.payload || {}, null, 2)}
                showLineNumbers
              />
            </Stack>
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

export default ProvenanceChainView;
