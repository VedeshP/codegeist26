import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Button,
  Code,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text
} from '@forge/react';
import { invoke } from '@forge/bridge';

const policyHead = {
  cells: [
    { key: 'id', content: 'Policy ID' },
    { key: 'framework', content: 'Framework' },
    { key: 'severity', content: 'Severity' },
    { key: 'title', content: 'Control Requirement' }
  ]
};

const ledgerHead = {
  cells: [
    { key: 'seq', content: '#' },
    { key: 'issue', content: 'Work Item' },
    { key: 'event', content: 'Event' },
    { key: 'actor', content: 'Actor' },
    { key: 'hash', content: 'Entry Hash (SHA-256)' }
  ]
};

const App = () => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const loadStatus = async () => {
    try {
      setError(null);
      const data = await invoke('getLedgerStatus');
      setStatus(data);
    } catch (err) {
      setError(err?.message || 'Failed to load VeriGate ledger status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleRecordCheckpoint = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await invoke('recordAuditCheck', {
        issueKey: 'PAY-101',
        summary: 'Verified FinTech policy bundle and ledger integrity'
      });
      setStatus((prev) => ({
        ...prev,
        integrity: updated.integrity,
        entries: updated.entries
      }));
    } catch (err) {
      setError(err?.message || 'Failed to append provenance entry');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Stack space="space.200">
        <Spinner size="large" />
        <Text>Initializing VeriGate Forge SQL Ledger...</Text>
      </Stack>
    );
  }

  const policies = status?.policies || [];
  const integrity = status?.integrity || {};
  const entries = status?.entries || [];

  const policyRows = policies.map((p) => ({
    key: p.policyId,
    cells: [
      { key: 'id', content: <Code>{p.policyId}</Code> },
      { key: 'framework', content: <Lozenge appearance="inprogress">{p.framework}</Lozenge> },
      {
        key: 'severity',
        content: (
          <Lozenge appearance={p.severity === 'CRITICAL' ? 'removed' : 'moved'}>
            {p.severity}
          </Lozenge>
        )
      },
      { key: 'title', content: p.title }
    ]
  }));

  const ledgerRows = entries.map((e) => ({
    key: e.entryId,
    cells: [
      { key: 'seq', content: String(e.seqId) },
      { key: 'issue', content: <Lozenge>{e.issueKey}</Lozenge> },
      { key: 'event', content: e.eventType },
      { key: 'actor', content: `${e.actorType}: ${e.actorId}` },
      { key: 'hash', content: <Code>{`${e.entryHash.slice(0, 14)}...`}</Code> }
    ]
  }));

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading as="h1">VeriGate — FinTech Context & Provenance Control Plane</Heading>
          <Text>
            Tamper-evident Forge SQL provenance ledger and FinTech compliance policy engine.
          </Text>
        </Stack>
        <Inline space="space.100">
          <Button appearance="primary" isDisabled={busy} onClick={handleRecordCheckpoint}>
            {busy ? 'Appending...' : 'Record Signed Checkpoint'}
          </Button>
          <Button appearance="subtle" isDisabled={busy} onClick={loadStatus}>
            Verify Chain
          </Button>
        </Inline>
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="Ledger Error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      <SectionMessage
        appearance={integrity.valid ? 'success' : 'error'}
        title={integrity.valid ? 'Cryptographic Chain & Merkle Root Verified' : 'Integrity Violation Detected'}
      >
        <Stack space="space.100">
          <Text>{integrity.reason}</Text>
          <Inline space="space.200">
            <Text>
              Entries: <Badge appearance="primary">{integrity.totalEntries ?? 0}</Badge>
            </Text>
            <Text>
              Merkle Root: <Code>{integrity.merkleRoot || 'N/A'}</Code>
            </Text>
          </Inline>
        </Stack>
      </SectionMessage>

      <Stack space="space.150">
        <Heading as="h2">Active FinTech Policy Pack ({policies.length})</Heading>
        <DynamicTable head={policyHead} rows={policyRows} emptyView={<Text>No policies seeded.</Text>} />
      </Stack>

      <Stack space="space.150">
        <Heading as="h2">Recent Provenance Ledger Entries ({entries.length})</Heading>
        <DynamicTable
          head={ledgerHead}
          rows={ledgerRows}
          emptyView={<Text>No ledger entries recorded yet.</Text>}
        />
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
