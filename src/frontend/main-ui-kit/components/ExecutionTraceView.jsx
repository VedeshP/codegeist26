import React from 'react';
import {
  Badge,
  Box,
  Code,
  DynamicTable,
  Heading,
  Lozenge,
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

const traceHead = {
  cells: [
    { key: 'idx', content: 'Step', width: 8 },
    { key: 'flow', content: 'Flow', width: 18 },
    { key: 'fn', content: 'Backend Function', width: 22 },
    { key: 'status', content: 'Status', width: 10 },
    { key: 'ms', content: 'Elapsed', width: 10 },
    { key: 'detail', content: 'Execution Detail', width: 32 }
  ]
};

const ExecutionTraceView = ({ executionTrace = [] }) => {
  const rows = executionTrace.map((t) => ({
    key: `${t.index}-${t.step}`,
    cells: [
      { key: 'idx', content: <Badge>{t.index}</Badge> },
      { key: 'flow', content: <Code>{t.flowName}</Code> },
      { key: 'fn', content: <Code>{t.step}</Code> },
      {
        key: 'status',
        content: <Lozenge appearance={t.status === 'WARN' ? 'moved' : 'success'}>{t.status}</Lozenge>
      },
      { key: 'ms', content: `${t.elapsedMs}ms` },
      { key: 'detail', content: t.detail }
    ]
  }));

  return (
    <Box xcss={cardStyle}>
      <Stack space="space.200">
        <Stack space="space.050">
          <Heading as="h2">Live Backend Execution Trace ({executionTrace.length} Steps)</Heading>
          <Text color="color.text.subtle">
            Exact step-by-step trace returned from the most recent Forge backend resolver invocation.
          </Text>
        </Stack>
        <DynamicTable
          head={traceHead}
          rows={rows}
          rowsPerPage={15}
          isFixedSize
          emptyView={<Text>Trigger any action in VeriGate to inspect real-time backend execution steps.</Text>}
        />
      </Stack>
    </Box>
  );
};

export default ExecutionTraceView;
