import React from 'react';
import {
  Badge,
  Box,
  Button,
  Code,
  DynamicTable,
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

const cqsHead = {
  cells: [
    { key: 'issue', content: 'Work Item', width: 12 },
    { key: 'decision', content: 'Decision', width: 11 },
    { key: 'comp', content: 'Completeness (/40)', width: 15 },
    { key: 'conn', content: 'Connectedness (/35)', width: 15 },
    { key: 'fresh', content: 'Freshness (/25)', width: 13 },
    { key: 'conf', content: 'Confidence', width: 12 },
    { key: 'checks', content: 'Passed / Total', width: 22 }
  ]
};

const impactHead = {
  cells: [
    { key: 'issue', content: 'Root Item', width: 14 },
    { key: 'score', content: 'Impact (/100)', width: 13 },
    { key: 'reach', content: 'Reachable Nodes', width: 14 },
    { key: 'contrib', content: 'Weighted Dependency Contributions (decay=0.72, lock contention +25%)', width: 59 }
  ]
};

const driftHead = {
  cells: [
    { key: 'node', content: 'Impacted Node', width: 15 },
    { key: 'type', content: 'Node Type', width: 16 },
    { key: 'hop', content: 'Hop', width: 8 },
    { key: 'score', content: 'Decayed Score', width: 14 },
    { key: 'edge', content: 'Via Edge', width: 15 },
    { key: 'path', content: 'Reverse-BFS Traversal Path', width: 32 }
  ]
};

const AlgorithmTelemetryView = ({ portfolio = {}, lastDrift = null, busy, onPreviewDrift }) => {
  const evaluations = portfolio.evaluations || [];
  const bottlenecks = portfolio.bottlenecks || {};
  const waveSchedule = portfolio.waveSchedule || {};
  const waves = waveSchedule.waves || [];
  const deferred = waveSchedule.deferredBlocked || [];

  const cqsRows = evaluations.map((ev) => {
    const b = ev.cqsBreakdown || {};
    return {
      key: ev.issueKey,
      cells: [
        { key: 'issue', content: <Lozenge appearance="inprogress">{ev.issueKey}</Lozenge> },
        {
          key: 'decision',
          content: (
            <Lozenge appearance={ev.decision === 'PASS' ? 'success' : ev.decision === 'BLOCKED' ? 'removed' : 'moved'}>
              {ev.decision}
            </Lozenge>
          )
        },
        { key: 'comp', content: `${b.completeness ?? '-'} / ${b.maxCompleteness ?? 40}` },
        { key: 'conn', content: `${b.connectedness ?? '-'} / ${b.maxConnectedness ?? 35}` },
        { key: 'fresh', content: `${b.freshness ?? '-'} / ${b.maxFreshness ?? 25}` },
        { key: 'conf', content: <Badge appearance="primary">{ev.confidenceScore}</Badge> },
        {
          key: 'checks',
          content: `${ev.passedControls?.length ?? 0} passed / ${ev.totalChecks ?? 0} checked (${ev.violations?.length ?? 0} violations)`
        }
      ]
    };
  });

  const impactRows = evaluations.map((ev) => {
    const imp = ev.impact || {};
    const contribSummary = (imp.contributingNodes || [])
      .map((c) => `${c.nodeKey} [${c.edgeType} hop ${c.depth}, locks=${c.contentionLocks}] => +${c.contribution}`)
      .join(' | ');
    return {
      key: ev.issueKey,
      cells: [
        { key: 'issue', content: <Lozenge>{ev.issueKey}</Lozenge> },
        { key: 'score', content: <Badge appearance="important">{imp.impactScore ?? 0}</Badge> },
        { key: 'reach', content: String(imp.reachableCount ?? 0) },
        { key: 'contrib', content: contribSummary || 'No outgoing dependencies recorded' }
      ]
    };
  });

  const driftRows = (lastDrift?.impactedNodes || []).map((n) => ({
    key: n.nodeKey,
    cells: [
      { key: 'node', content: <Lozenge appearance="moved">{n.nodeKey}</Lozenge> },
      { key: 'type', content: <Code>{n.nodeType}</Code> },
      { key: 'hop', content: <Badge>{n.hopDistance}</Badge> },
      { key: 'score', content: <Badge appearance="important">{n.propagationScore}</Badge> },
      { key: 'edge', content: <Code>{n.viaEdgeType || '-'}</Code> },
      { key: 'path', content: <Code>{(n.path || []).join(' → ')}</Code> }
    ]
  }));

  return (
    <Stack space="space.250">
      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Stack space="space.050">
              <Heading as="h2">Algorithm 1A — Incremental Reverse-BFS Drift Propagation</Heading>
              <Text color="color.text.subtle">
                Walks reverse dependency edges from a mutated Confluence ADR/Policy with decay=0.75 to flag only impacted downstream items.
              </Text>
            </Stack>
            <Button appearance="warning" isDisabled={busy} onClick={() => onPreviewDrift('ADR-PCI-14')}>
              Run Reverse-BFS on ADR-PCI-14
            </Button>
          </Inline>
          <DynamicTable
            head={driftHead}
            rows={driftRows}
            rowsPerPage={10}
            isFixedSize
            emptyView={<Text>Click "Run Reverse-BFS on ADR-PCI-14" or "Simulate PCI ADR Drift" to inspect exact traversal paths.</Text>}
          />
        </Stack>
      </Box>

      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Heading as="h2">Algorithm 1B — Bounded Dependency Impact Telemetry (maxDepth=3, decay=0.72)</Heading>
          <DynamicTable
            head={impactHead}
            rows={impactRows}
            rowsPerPage={10}
            isFixedSize
            emptyView={<Text>No graph evaluations available yet.</Text>}
          />
        </Stack>
      </Box>

      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Heading as="h2">Algorithm 2 — FinTech Gate & Context Quality Score Decomposition</Heading>
          <DynamicTable
            head={cqsHead}
            rows={cqsRows}
            rowsPerPage={10}
            isFixedSize
            emptyView={<Text>No work items evaluated yet.</Text>}
          />
        </Stack>
      </Box>

      <Box xcss={cardStyle}>
        <Stack space="space.150">
          <Heading as="h2">Algorithms 3 & 4 — Bipartite Minimum-Cut & Wave Coloring Telemetry</Heading>
          <Text>
            Wave Run ID: <Code>{portfolio.waveRunId || 'N/A'}</Code> | Portfolio Merkle Root:{' '}
            <Code>{portfolio.merkleRoot || 'N/A'}</Code> | Held Items:{' '}
            <Badge>{bottlenecks.totalHeldTickets ?? 0}</Badge> | Minimum Fix Actions:{' '}
            <Badge appearance="primary">{bottlenecks.minimumActionCount ?? 0}</Badge>
          </Text>
          {waves.map((w) => (
            <SectionMessage
              key={String(w.waveNumber)}
              appearance="information"
              title={`Wave ${w.waveNumber} — Impact Budget ${w.totalImpact}/160 | Shared Resources: ${w.lockedResources.join(', ') || 'None'}`}
            >
              <Text>
                {(w.items || [])
                  .map((it) => `${it.issueKey} [decision=${it.decision}, impact=${it.impactScore}, dependsOn=${(it.dependsOn || []).join(',') || 'none'}]`)
                  .join(' | ')}
              </Text>
            </SectionMessage>
          ))}
          {deferred.length > 0 && (
            <SectionMessage appearance="error" title={`Deferred (Blocked from Waves): ${deferred.length}`}>
              <Text>{deferred.map((d) => `${d.issueKey}: ${d.reason}`).join(' | ')}</Text>
            </SectionMessage>
          )}
        </Stack>
      </Box>
    </Stack>
  );
};

export default AlgorithmTelemetryView;
