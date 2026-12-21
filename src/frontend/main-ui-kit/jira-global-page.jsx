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
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text
} from '@forge/react';
import { invoke, realtime } from '@forge/bridge';

const LIVE_CHANNEL = 'verigate-live-events';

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

const evaluationHead = {
  cells: [
    { key: 'issue', content: 'Work Item' },
    { key: 'decision', content: 'Gate Decision' },
    { key: 'cqs', content: 'Context Score' },
    { key: 'impact', content: 'Dep. Impact' },
    { key: 'findings', content: 'Top Finding' }
  ]
};

const bottleneckHead = {
  cells: [
    { key: 'rank', content: 'Rank' },
    { key: 'blocker', content: 'Minimum-Cut Blocker' },
    { key: 'count', content: 'Unblocks' },
    { key: 'tickets', content: 'Affected Items' }
  ]
};

const lockHead = {
  cells: [
    { key: 'resource', content: 'Resource' },
    { key: 'holder', content: 'Holder' },
    { key: 'issue', content: 'Work Item' },
    { key: 'mode', content: 'Mode' },
    { key: 'token', content: 'Fencing Token' }
  ]
};

const decisionAppearance = (decision) => {
  if (decision === 'PASS') return 'success';
  if (decision === 'BLOCKED') return 'removed';
  return 'moved';
};

const App = () => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [lastDrift, setLastDrift] = useState(null);
  const [liveBanner, setLiveBanner] = useState(null);
  const [lockNotice, setLockNotice] = useState(null);
  const [seedNotice, setSeedNotice] = useState(null);

  const loadStatus = async () => {
    try {
      setError(null);
      const data = await invoke('getLedgerStatus');
      setStatus(data);
    } catch (err) {
      setError(err?.message || 'Failed to load VeriGate status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
    const subPromise = realtime.subscribeGlobal(LIVE_CHANNEL, (payload) => {
      if (payload && typeof payload === 'object') {
        setLiveBanner(
          `[LIVE ${payload.eventType}] ${payload.resourceKey || payload.issueKey || payload.changedNodeKey || 'Event received'}`
        );
        loadStatus();
      }
    });
    return () => {
      subPromise.then((sub) => sub.unsubscribe()).catch(() => {});
    };
  }, []);

  const runAction = async (fnName, payload = {}) => {
    setBusy(true);
    setError(null);
    setLockNotice(null);
    try {
      const res = await invoke(fnName, payload);
      if (res.drift) setLastDrift(res.drift);
      if (res.lockResult) {
        setLockNotice({
          appearance: res.lockResult.acquired ? 'success' : 'error',
          title: res.lockResult.acquired ? 'Semantic Intent Lock Acquired' : 'Concurrent Lock Collision Detected',
          text: `${res.lockResult.reason} (Fencing Token: #${res.lockResult.fencingToken})`
        });
      }
      if (res.quorumResult && !res.quorumResult.ok) {
        setLockNotice({
          appearance: 'error',
          title: `4-Eyes Quorum Blocked (${res.quorumResult.code})`,
          text: res.quorumResult.reason
        });
      }
      if (res.seedSummary) {
        setSeedNotice(res.seedSummary);
      }
      setStatus((prev) => ({
        ...prev,
        integrity: res.integrity ?? prev?.integrity,
        entries: res.entries ?? prev?.entries,
        portfolio: res.portfolio ?? prev?.portfolio,
        activeLocks: res.activeLocks ?? prev?.activeLocks
      }));
    } catch (err) {
      setError(err?.message || `Action ${fnName} failed`);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Stack space="space.200">
        <Spinner size="large" />
        <Text>Initializing VeriGate Forge SQL Control Plane...</Text>
      </Stack>
    );
  }

  const policies = status?.policies || [];
  const integrity = status?.integrity || {};
  const entries = status?.entries || [];
  const portfolio = status?.portfolio || {};
  const evaluations = portfolio.evaluations || [];
  const bottlenecks = portfolio.bottlenecks?.bottlenecks || [];
  const waves = portfolio.waveSchedule?.waves || [];
  const deferredBlocked = portfolio.waveSchedule?.deferredBlocked || [];
  const activeLocks = status?.activeLocks || [];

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

  const evalRows = evaluations.map((ev) => ({
    key: ev.issueKey,
    cells: [
      { key: 'issue', content: <Lozenge>{ev.issueKey}</Lozenge> },
      {
        key: 'decision',
        content: <Lozenge appearance={decisionAppearance(ev.decision)}>{ev.decision}</Lozenge>
      },
      { key: 'cqs', content: `${ev.contextQualityScore}/100` },
      { key: 'impact', content: `${ev.impact?.impactScore ?? ev.propagationScore}/100` },
      {
        key: 'findings',
        content:
          ev.violations?.length > 0
            ? `${ev.violations[0].policyId}: ${ev.violations[0].reason}`
            : 'All FinTech controls verified'
      }
    ]
  }));

  const bottleneckRows = bottlenecks.map((b) => ({
    key: b.blockerKey,
    cells: [
      { key: 'rank', content: `#${b.rank}` },
      { key: 'blocker', content: b.title },
      { key: 'count', content: <Badge appearance="important">{b.totalBlockedCount}</Badge> },
      { key: 'tickets', content: b.allBlockedTickets.join(', ') }
    ]
  }));

  const lockRows = activeLocks.map((l) => ({
    key: l.resourceKey,
    cells: [
      { key: 'resource', content: <Code>{l.resourceKey}</Code> },
      { key: 'holder', content: `${l.holderType}: ${l.holderId}` },
      { key: 'issue', content: <Lozenge>{l.issueKey}</Lozenge> },
      { key: 'mode', content: <Lozenge appearance="moved">{l.lockMode}</Lozenge> },
      { key: 'token', content: <Badge appearance="primary">{`#${l.fencingToken}`}</Badge> }
    ]
  }));

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading as="h1">VeriGate — FinTech Context, Governance & Concurrency Control Plane</Heading>
          <Text>
            Hash-chained provenance ledger, incremental drift propagation, fencing-token locks, 4-eyes quorum, and real-time WebSocket monitoring.
          </Text>
        </Stack>
        <Inline space="space.100">
          <Button
            appearance="primary"
            isDisabled={busy}
            onClick={() => runAction('seedSamplePortfolioGraph')}
          >
            {busy ? 'Running...' : 'Load FinTech Scenario & Solve'}
          </Button>
          <Button
            appearance="default"
            isDisabled={busy}
            onClick={() => runAction('seedLiveAtlassianArtifacts')}
          >
            Seed Live Jira + Confluence Demo
          </Button>
          <Button
            appearance="warning"
            isDisabled={busy}
            onClick={() => runAction('simulatePolicyDrift', { nodeKey: 'ADR-PCI-14' })}
          >
            Simulate PCI ADR Drift
          </Button>
          <Button
            appearance="subtle"
            isDisabled={busy}
            onClick={() =>
              runAction('recordAuditCheck', {
                issueKey: 'PAY-101',
                summary: 'Verified FinTech policy bundle and ledger integrity'
              })
            }
          >
            Sign Checkpoint
          </Button>
        </Inline>
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="VeriGate Error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {liveBanner && (
        <SectionMessage appearance="discovery" title="Real-Time Event Stream (@forge/realtime)">
          <Text>{liveBanner}</Text>
        </SectionMessage>
      )}

      {lockNotice && (
        <SectionMessage appearance={lockNotice.appearance} title={lockNotice.title}>
          <Text>{lockNotice.text}</Text>
        </SectionMessage>
      )}

      {seedNotice && (
        <SectionMessage appearance="success" title="Live Atlassian Artifacts Provisioned">
          <Text>
            Jira Issues: {seedNotice.createdJiraIssues?.join(', ') || 'None'} | Confluence ADR:{' '}
            {seedNotice.createdConfluencePage?.nodeKey || 'Fallback ADR-PCI-14'}
            {seedNotice.warnings?.length ? ` (${seedNotice.warnings.join('; ')})` : ''}
          </Text>
        </SectionMessage>
      )}

      {lastDrift && (
        <SectionMessage
          appearance="warning"
          title={`Incremental Drift Propagated from ${lastDrift.changedNodeKey}`}
        >
          <Text>
            Invalidated {lastDrift.totalImpacted} downstream item(s):{' '}
            {lastDrift.impactedNodes.map((n) => `${n.nodeKey} (hop ${n.hopDistance})`).join(', ') || 'None'}
          </Text>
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
              Ledger Entries: <Badge appearance="primary">{integrity.totalEntries ?? 0}</Badge>
            </Text>
            <Text>
              Ledger Merkle Root: <Code>{integrity.merkleRoot || 'N/A'}</Code>
            </Text>
          </Inline>
        </Stack>
      </SectionMessage>

      <Tabs id="verigate-tabs">
        <TabList>
          <Tab>Governance & Waves ({evaluations.length})</Tab>
          <Tab>Locks & 4-Eyes Quorum ({activeLocks.length})</Tab>
          <Tab>FinTech Policy Pack ({policies.length})</Tab>
          <Tab>Provenance Ledger ({entries.length})</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.250">
            <Stack space="space.100">
              <Heading as="h2">Work Item Gate Evaluations & Context Quality</Heading>
              <DynamicTable
                head={evaluationHead}
                rows={evalRows}
                emptyView={<Text>Click "Load FinTech Scenario & Solve" to evaluate work items.</Text>}
              />
            </Stack>

            <Stack space="space.100">
              <Heading as="h2">Minimum-Cut Bottleneck Solver (Highest-Leverage Unblocks)</Heading>
              <DynamicTable
                head={bottleneckHead}
                rows={bottleneckRows}
                emptyView={<Text>No blocking bottlenecks detected.</Text>}
              />
            </Stack>

            <Stack space="space.100">
              <Heading as="h2">Conflict-Graph Release Wave Schedule</Heading>
              {waves.length === 0 ? (
                <Text>No schedulable waves computed yet.</Text>
              ) : (
                waves.map((w) => (
                  <SectionMessage
                    key={String(w.waveNumber)}
                    appearance="information"
                    title={`Release Wave ${w.waveNumber} — ${w.items.length} item(s) | Impact Budget: ${w.totalImpact}`}
                  >
                    <Text>
                      Items: {w.items.map((i) => `${i.issueKey} (${i.decision})`).join(', ')} | Locked Resources:{' '}
                      {w.lockedResources.join(', ') || 'None'}
                    </Text>
                  </SectionMessage>
                ))
              )}
              {deferredBlocked.length > 0 && (
                <SectionMessage appearance="error" title={`Deferred (Blocked): ${deferredBlocked.length} item(s)`}>
                  <Text>{deferredBlocked.map((d) => `${d.issueKey}: ${d.reason}`).join(' | ')}</Text>
                </SectionMessage>
              )}
            </Stack>
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.200">
            <Inline space="space.100">
              <Button
                appearance="primary"
                isDisabled={busy}
                onClick={() =>
                  runAction('acquireLock', {
                    resourceKey: 'SVC-PAYMENTS',
                    holderId: 'agent-rovo-dev',
                    holderType: 'AI_AGENT',
                    issueKey: 'PAY-101'
                  })
                }
              >
                Acquire Lock: Rovo Dev (PAY-101)
              </Button>
              <Button
                appearance="warning"
                isDisabled={busy}
                onClick={() =>
                  runAction('acquireLock', {
                    resourceKey: 'SVC-PAYMENTS',
                    holderId: 'agent-cursor-2',
                    holderType: 'AI_AGENT',
                    issueKey: 'PAY-102'
                  })
                }
              >
                Simulate Colliding Agent (PAY-102)
              </Button>
              <Button
                appearance="subtle"
                isDisabled={busy}
                onClick={() =>
                  runAction('releaseLock', {
                    resourceKey: 'SVC-PAYMENTS',
                    holderId: 'agent-rovo-dev'
                  })
                }
              >
                Release Lock
              </Button>
              <Button
                appearance="subtle"
                isDisabled={busy}
                onClick={() =>
                  runAction('submitQuorum', {
                    issueKey: 'PAY-102',
                    authorId: 'dev-alice',
                    reviewerId: 'dev-alice',
                    decision: 'APPROVED'
                  })
                }
              >
                Test Self-Approval Block (4-Eyes)
              </Button>
            </Inline>

            <DynamicTable
              head={lockHead}
              rows={lockRows}
              emptyView={<Text>No active semantic intent locks.</Text>}
            />
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <Heading as="h2">Active FinTech Policy Pack ({policies.length})</Heading>
            <DynamicTable head={policyHead} rows={policyRows} emptyView={<Text>No policies seeded.</Text>} />
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            <Heading as="h2">Recent Provenance Ledger Entries ({entries.length})</Heading>
            <DynamicTable
              head={ledgerHead}
              rows={ledgerRows}
              emptyView={<Text>No ledger entries recorded yet.</Text>}
            />
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
