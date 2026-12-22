import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Code,
  DynamicTable,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
  xcss
} from '@forge/react';
import { invoke, realtime } from '@forge/bridge';
import CodeWorkbenchView from './components/CodeWorkbenchView';
import ExecutionTraceView from './components/ExecutionTraceView';
import ProvenanceChainView from './components/ProvenanceChainView';
import AlgorithmTelemetryView from './components/AlgorithmTelemetryView';

const LIVE_CHANNEL = 'verigate-live-events';

const cardBoxStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.250',
  backgroundColor: 'elevation.surface.raised'
});

const metricCardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.200',
  backgroundColor: 'elevation.surface'
});

const policyHead = {
  cells: [
    { key: 'id', content: 'Policy ID', width: 16 },
    { key: 'framework', content: 'Framework', width: 14 },
    { key: 'ruleType', content: 'Rule Type', width: 18 },
    { key: 'severity', content: 'Severity', width: 11 },
    { key: 'conf', content: 'Confluence ADR', width: 13 },
    { key: 'title', content: 'Control Requirement', width: 28 }
  ]
};

const ledgerHead = {
  cells: [
    { key: 'seq', content: '#', width: 7 },
    { key: 'issue', content: 'Work Item', width: 13 },
    { key: 'event', content: 'Event', width: 22 },
    { key: 'actor', content: 'Actor', width: 24 },
    { key: 'hash', content: 'Entry Hash (SHA-256)', width: 18 },
    { key: 'inspect', content: 'Chain Proof', width: 16 }
  ]
};

const evaluationHead = {
  cells: [
    { key: 'issue', content: 'Work Item', width: 12 },
    { key: 'decision', content: 'Gate Decision', width: 12 },
    { key: 'cqs', content: 'Context Score', width: 12 },
    { key: 'impact', content: 'Dep. Impact', width: 12 },
    { key: 'findings', content: 'Top Finding', width: 52 }
  ]
};

const bottleneckHead = {
  cells: [
    { key: 'rank', content: 'Rank', width: 10 },
    { key: 'blocker', content: 'Minimum-Cut Blocker', width: 52 },
    { key: 'count', content: 'Unblocks', width: 12 },
    { key: 'tickets', content: 'Affected Items', width: 26 }
  ]
};

const lockHead = {
  cells: [
    { key: 'resource', content: 'Resource', width: 22 },
    { key: 'holder', content: 'Holder', width: 28 },
    { key: 'issue', content: 'Work Item', width: 14 },
    { key: 'mode', content: 'Mode', width: 18 },
    { key: 'token', content: 'Fencing Token', width: 18 }
  ]
};

const RULE_TYPE_OPTIONS = [
  { label: 'Regex Code Guard (REGEX_CODE_GUARD)', value: 'REGEX_CODE_GUARD' },
  { label: 'Banned Dependency (DEPENDENCY_BAN)', value: 'DEPENDENCY_BAN' },
  { label: 'PII Log Guard (PII_LOG_GUARD)', value: 'PII_LOG_GUARD' },
  { label: 'Idempotency Required (IDEMPOTENCY_REQUIRED)', value: 'IDEMPOTENCY_REQUIRED' }
];

const SEVERITY_OPTIONS = [
  { label: 'CRITICAL (Blocks release)', value: 'CRITICAL' },
  { label: 'HIGH (Holds release)', value: 'HIGH' }
];

const decisionAppearance = (decision) => {
  if (decision === 'PASS') return 'success';
  if (decision === 'BLOCKED') return 'removed';
  return 'moved';
};

const formatScoreAppearance = (score) => {
  if (score >= 80) return 'success';
  if (score >= 50) return 'moved';
  return 'removed';
};

const App = () => {
  const [activeView, setActiveView] = useState('overview');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [lastDrift, setLastDrift] = useState(null);
  const [liveBanner, setLiveBanner] = useState(null);
  const [lockNotice, setLockNotice] = useState(null);
  const [seedNotice, setSeedNotice] = useState(null);
  const [policyNotice, setPolicyNotice] = useState(null);
  const [lastCodeEval, setLastCodeEval] = useState(null);
  const [executionTrace, setExecutionTrace] = useState([]);
  const [selectedInspection, setSelectedInspection] = useState(null);

  // Runtime policy authoring form state
  const [newPolicyId, setNewPolicyId] = useState('CUSTOM-NO-SECRETS');
  const [newFramework, setNewFramework] = useState('PCI-DSS-4.0');
  const [newTitle, setNewTitle] = useState('Block hardcoded API keys or demo secrets in payment handlers');
  const [newRuleType, setNewRuleType] = useState('REGEX_CODE_GUARD');
  const [newSeverity, setNewSeverity] = useState('CRITICAL');
  const [newPattern, setNewPattern] = useState('demo-secret|sk_live_|AKIA[0-9A-Z]{16}');
  const [newConfluenceId, setNewConfluenceId] = useState('');

  const loadStatus = async () => {
    try {
      setError(null);
      const data = await invoke('getLedgerStatus');
      setStatus(data);
      if (Array.isArray(data?.executionTrace)) {
        setExecutionTrace(data.executionTrace);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load VeriGate status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
    const subPromise = realtime.subscribeGlobal(LIVE_CHANNEL, (payload) => {
      let parsed = payload;
      if (typeof payload === 'string') {
        try {
          parsed = JSON.parse(payload);
        } catch {
          parsed = { raw: payload };
        }
      }
      if (parsed && typeof parsed === 'object') {
        setLiveBanner(
          `[LIVE ${parsed.eventType || 'EVENT'}] ${parsed.resourceKey || parsed.issueKey || parsed.changedNodeKey || parsed.policyId || parsed.raw || 'State updated'}`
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
    setPolicyNotice(null);
    try {
      const res = await invoke(fnName, payload);
      if (res.drift) setLastDrift(res.drift);
      if (res.codeEvaluation) setLastCodeEval(res.codeEvaluation);
      if (res.inspection !== undefined) setSelectedInspection(res.inspection);
      if (Array.isArray(res.executionTrace)) setExecutionTrace(res.executionTrace);
      if (res.authoredPolicyId) {
        setPolicyNotice(`Policy ${res.authoredPolicyId} saved to Forge SQL and sealed in provenance_ledger.`);
      }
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
      if (res.resetComplete) {
        setLastDrift(null);
        setLastCodeEval(null);
        setSeedNotice(null);
        setPolicyNotice('Demo graph, locks, and quorum state reset cleanly (provenance chain preserved). Click "Load FinTech Scenario & Solve" or "Seed Live Jira + Confluence Demo".');
      }
      setStatus((prev) => ({
        ...prev,
        policies: res.policies ?? prev?.policies,
        integrity: res.integrity ?? prev?.integrity,
        entries: res.entries ?? prev?.entries,
        portfolio: res.portfolio ?? prev?.portfolio,
        activeLocks: res.activeLocks ?? prev?.activeLocks
      }));
      return true;
    } catch (err) {
      setError(err?.message || `Action ${fnName} failed`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box padding="space.400">
        <Inline space="space.150" alignBlock="center">
          <Spinner size="large" />
          <Text>Initializing VeriGate Forge SQL Control Plane...</Text>
        </Inline>
      </Box>
    );
  }

  const policies = status?.policies || [];
  const integrity = status?.integrity || null;
  const entries = status?.entries || [];
  const portfolio = status?.portfolio || {};
  const evaluations = portfolio.evaluations || [];
  const bottlenecks = portfolio.bottlenecks?.bottlenecks || [];
  const waves = portfolio.waveSchedule?.waves || [];
  const deferredBlocked = portfolio.waveSchedule?.deferredBlocked || [];
  const activeLocks = status?.activeLocks || [];

  const passCount = evaluations.filter((e) => e.decision === 'PASS').length;
  const heldCount = evaluations.length - passCount;

  const policyRows = policies.map((p) => ({
    key: p.policyId,
    cells: [
      { key: 'id', content: <Code>{p.policyId}</Code> },
      { key: 'framework', content: <Lozenge appearance="inprogress">{p.framework}</Lozenge> },
      { key: 'ruleType', content: <Code>{p.ruleType}</Code> },
      {
        key: 'severity',
        content: (
          <Lozenge appearance={p.severity === 'CRITICAL' ? 'removed' : 'moved'}>
            {p.severity}
          </Lozenge>
        )
      },
      {
        key: 'conf',
        content: p.confluencePageId ? <Code>{`${p.confluencePageId} (v${p.confluenceVersion})`}</Code> : 'Built-in'
      },
      { key: 'title', content: p.title }
    ]
  }));

  const openEntryInExplorer = async (entryId, simulateTamper = false) => {
    setActiveView('provenance');
    await runAction('inspectProvenanceEntry', { entryId, simulateTamper });
  };

  const ledgerRows = entries.map((e) => ({
    key: e.entryId,
    cells: [
      { key: 'seq', content: <Badge>{e.seqId}</Badge> },
      { key: 'issue', content: <Lozenge>{e.issueKey}</Lozenge> },
      { key: 'event', content: <Code>{e.eventType}</Code> },
      { key: 'actor', content: `${e.actorType}: ${e.actorId}` },
      { key: 'hash', content: <Code>{`${e.entryHash.slice(0, 14)}...`}</Code> },
      {
        key: 'inspect',
        content: (
          <Button appearance="subtle" isDisabled={busy} onClick={() => openEntryInExplorer(e.entryId)}>
            Inspect Chain
          </Button>
        )
      }
    ]
  }));

  const evalRows = evaluations.map((ev) => {
    const impactScore = ev.impact?.impactScore ?? ev.propagationScore ?? 0;
    return {
      key: ev.issueKey,
      cells: [
        { key: 'issue', content: <Lozenge appearance="inprogress">{ev.issueKey}</Lozenge> },
        {
          key: 'decision',
          content: <Lozenge appearance={decisionAppearance(ev.decision)}>{ev.decision}</Lozenge>
        },
        {
          key: 'cqs',
          content: <Lozenge appearance={formatScoreAppearance(ev.contextQualityScore)}>{`${ev.contextQualityScore}/100`}</Lozenge>
        },
        {
          key: 'impact',
          content: <Lozenge appearance={impactScore >= 75 ? 'removed' : 'default'}>{`${impactScore}/100`}</Lozenge>
        },
        {
          key: 'findings',
          content:
            ev.violations?.length > 0
              ? `${ev.violations[0].policyId}: ${ev.violations[0].reason}`
              : 'All FinTech controls verified'
        }
      ]
    };
  });

  const bottleneckRows = bottlenecks.map((b) => ({
    key: b.blockerKey,
    cells: [
      { key: 'rank', content: <Lozenge appearance="moved">{`#${b.rank}`}</Lozenge> },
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
    <Box paddingBlock="space.300" paddingInline="space.400">
      <Stack space="space.300">
        <Box xcss={cardBoxStyle}>
          <Stack space="space.200">
            <Stack space="space.075">
              <Inline space="space.150" alignBlock="center" shouldWrap>
                <Heading as="h1">VeriGate · FinTech Context & Compliance Control Plane</Heading>
                <Lozenge appearance="inprogress">PCI-DSS 4.0 · SOC 2 CC8.1 · DORA</Lozenge>
              </Inline>
              <Text color="color.text.subtle">
                AST FinTech code verifier, hash-chained provenance ledger, reverse-BFS drift propagation, fencing-token locks, 4-eyes quorum, and real-time event streaming.
              </Text>
            </Stack>

            <Inline space="space.100" shouldWrap>
              <Button appearance={activeView === 'overview' ? 'primary' : 'default'} onClick={() => setActiveView('overview')}>
                Control Plane Overview
              </Button>
              <Button appearance={activeView === 'workbench' ? 'primary' : 'default'} onClick={() => setActiveView('workbench')}>
                Verify Change
              </Button>
              <Button appearance={activeView === 'demo' ? 'primary' : 'default'} onClick={() => setActiveView('demo')}>
                Try the Example
              </Button>
              <Button
                appearance={activeView === 'provenance' ? 'primary' : 'default'}
                onClick={() => {
                  setActiveView('provenance');
                  if (!selectedInspection && entries.length > 0) {
                    runAction('inspectProvenanceEntry', { entryId: entries[0].entryId });
                  }
                }}
              >
                Provenance Chain Explorer ({entries.length})
              </Button>
              <Button appearance={activeView === 'algorithms' ? 'primary' : 'default'} onClick={() => setActiveView('algorithms')}>
                Algorithm Telemetry
              </Button>
              <Button appearance={activeView === 'trace' ? 'primary' : 'default'} onClick={() => setActiveView('trace')}>
                Backend Execution Trace ({executionTrace.length})
              </Button>
            </Inline>

            <Inline space="space.150" shouldWrap>
              <Button appearance="primary" isDisabled={busy} onClick={() => runAction('seedSamplePortfolioGraph')}>
                {busy ? 'Running...' : 'Load FinTech Scenario & Solve'}
              </Button>
              <Button appearance="default" isDisabled={busy} onClick={() => runAction('seedLiveAtlassianArtifacts')}>
                Seed Live Jira + Confluence Demo
              </Button>
              <Button appearance="warning" isDisabled={busy} onClick={() => runAction('simulatePolicyDrift', { nodeKey: 'ADR-PCI-14' })}>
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
              <Button appearance="subtle" isDisabled={busy} onClick={loadStatus}>
                Refresh Live State
              </Button>
              <Button appearance="subtle" isDisabled={busy} onClick={() => runAction('resetDemoSandbox')}>
                Reset Demo State
              </Button>
            </Inline>
          </Stack>
        </Box>

        {error && (
          <SectionMessage appearance="error" title="VeriGate Error">
            <Stack space="space.100">
              <Text>{error}</Text>
              <Inline>
                <Button appearance="subtle" isDisabled={busy} onClick={loadStatus}>
                  Retry Load
                </Button>
              </Inline>
            </Stack>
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
          <SectionMessage appearance="warning" title={`Incremental Drift Propagated from ${lastDrift.changedNodeKey}`}>
            <Text>
              Invalidated {lastDrift.totalImpacted} downstream item(s):{' '}
              {lastDrift.impactedNodes.map((n) => `${n.nodeKey} (hop ${n.hopDistance})`).join(', ') || 'None'}
            </Text>
          </SectionMessage>
        )}

        {['demo', 'workbench'].includes(activeView) && (
          <CodeWorkbenchView
            key={activeView}
            demo={activeView === 'demo'}
            busy={busy}
            lastCodeEval={lastCodeEval}
            onEvaluateCode={(payload) => runAction('evaluateCodeInWorkbench', payload)}
          />
        )}

        {activeView === 'provenance' && (
          <ProvenanceChainView
            entries={entries}
            integrity={integrity}
            selectedInspection={selectedInspection}
            busy={busy}
            onInspectEntry={(entryId) => openEntryInExplorer(entryId, false)}
            onSimulateTamper={(entryId) => openEntryInExplorer(entryId, true)}
          />
        )}

        {activeView === 'algorithms' && (
          <AlgorithmTelemetryView
            portfolio={portfolio}
            lastDrift={lastDrift}
            busy={busy}
            onPreviewDrift={(nodeKey) => runAction('simulatePolicyDrift', { nodeKey })}
          />
        )}

        {activeView === 'trace' && <ExecutionTraceView executionTrace={executionTrace} />}

        {activeView === 'overview' && (
          <Stack space="space.300">
            {evaluations.some((e) => e.decision !== 'PASS') && (
              <Stack space="space.150">
                <Heading as="h2">Needs attention</Heading>
                {evaluations
                  .filter((e) => e.decision !== 'PASS')
                  .slice(0, 5)
                  .map((e) => (
                    <SectionMessage
                      key={e.issueKey}
                      appearance={e.decision === 'BLOCKED' ? 'error' : 'warning'}
                      title={`${e.issueKey} · ${e.decision}`}
                    >
                      <Text>{e.violations[0]?.reason || 'Verification required'}</Text>
                    </SectionMessage>
                  ))}
              </Stack>
            )}

            {integrity && (
              <Inline space="space.200" grow="fill" shouldWrap>
                <Box xcss={metricCardStyle}>
                  <Stack space="space.075">
                    <Text color="color.text.subtle">Provenance Chain</Text>
                    <Inline space="space.100" alignBlock="center">
                      <Lozenge appearance={integrity.valid ? 'success' : 'removed'}>
                        {integrity.valid ? 'VERIFIED' : 'TAMPER ALERT'}
                      </Lozenge>
                      <Badge appearance="primary">{integrity.totalEntries ?? 0}</Badge>
                    </Inline>
                  </Stack>
                </Box>

                <Box xcss={metricCardStyle}>
                  <Stack space="space.075">
                    <Text color="color.text.subtle">Gate Evaluations</Text>
                    <Inline space="space.100" alignBlock="center">
                      <Lozenge appearance="success">{`${passCount} PASS`}</Lozenge>
                      <Lozenge appearance={heldCount > 0 ? 'removed' : 'default'}>{`${heldCount} HELD`}</Lozenge>
                    </Inline>
                  </Stack>
                </Box>

                <Box xcss={metricCardStyle}>
                  <Stack space="space.075">
                    <Text color="color.text.subtle">Active Intent Locks</Text>
                    <Inline space="space.100" alignBlock="center" shouldWrap>
                      <Badge appearance={activeLocks.length > 0 ? 'important' : 'default'}>
                        {activeLocks.length}
                      </Badge>
                      <Text>
                        {activeLocks.length > 0
                          ? activeLocks.map((l) => `${l.resourceKey} (#${l.fencingToken})`).join(', ')
                          : 'No active leases'}
                      </Text>
                    </Inline>
                  </Stack>
                </Box>

                <Box xcss={metricCardStyle}>
                  <Stack space="space.075">
                    <Text color="color.text.subtle">FinTech Policy Pack</Text>
                    <Inline space="space.100" alignBlock="center">
                      <Badge appearance="primary">{policies.length}</Badge>
                      <Text>Active controls</Text>
                    </Inline>
                  </Stack>
                </Box>
              </Inline>
            )}

            {integrity && (
              <SectionMessage
                appearance={integrity.valid ? 'success' : 'error'}
                title={integrity.valid ? 'Cryptographic Chain & Merkle Root Verified' : 'Integrity Violation Detected'}
              >
                <Stack space="space.100">
                  <Text>{integrity.reason}</Text>
                  <Inline space="space.200" shouldWrap>
                    <Text>
                      Ledger Entries: <Badge appearance="primary">{integrity.totalEntries ?? 0}</Badge>
                    </Text>
                    <Text>
                      Ledger Merkle Root: <Code>{integrity.merkleRoot || 'N/A'}</Code>
                    </Text>
                  </Inline>
                </Stack>
              </SectionMessage>
            )}

            <Box xcss={cardBoxStyle}>
              <Tabs id="verigate-tabs">
                <TabList>
                  <Tab>Governance & Release Waves ({evaluations.length})</Tab>
                  <Tab>Locks & 4-Eyes Quorum ({activeLocks.length})</Tab>
                  <Tab>FinTech Policy Pack ({policies.length})</Tab>
                  <Tab>Provenance Ledger ({entries.length})</Tab>
                </TabList>

                <TabPanel>
                  <Box paddingBlockStart="space.250">
                    <Stack space="space.300">
                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Work Item Gate Evaluations & Context Quality</Heading>
                          <DynamicTable
                            head={evaluationHead}
                            rows={evalRows}
                            rowsPerPage={10}
                            isFixedSize
                            emptyView={<Text>Click "Load FinTech Scenario & Solve" above or verify a Jira change in Verify Change.</Text>}
                          />
                        </Stack>
                      </Box>

                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Minimum-Cut Bottleneck Solver (Highest-Leverage Unblocks)</Heading>
                          <DynamicTable
                            head={bottleneckHead}
                            rows={bottleneckRows}
                            rowsPerPage={10}
                            isFixedSize
                            emptyView={<Text>No blocking bottlenecks detected.</Text>}
                          />
                        </Stack>
                      </Box>

                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Conflict-Graph Release Wave Schedule</Heading>
                          {waves.length === 0 ? (
                            <Text color="color.text.subtle">No schedulable waves computed yet.</Text>
                          ) : (
                            <Stack space="space.150">
                              {waves.map((w) => (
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
                              ))}
                            </Stack>
                          )}
                          {deferredBlocked.length > 0 && (
                            <SectionMessage appearance="error" title={`Deferred (Blocked): ${deferredBlocked.length} item(s)`}>
                              <Text>{deferredBlocked.map((d) => `${d.issueKey}: ${d.reason}`).join(' | ')}</Text>
                            </SectionMessage>
                          )}
                        </Stack>
                      </Box>
                    </Stack>
                  </Box>
                </TabPanel>

                <TabPanel>
                  <Box paddingBlockStart="space.250">
                    <Stack space="space.250">
                      <Inline space="space.150" shouldWrap>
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

                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Active Semantic Intent Locks</Heading>
                          <DynamicTable
                            head={lockHead}
                            rows={lockRows}
                            rowsPerPage={10}
                            isFixedSize
                            emptyView={<Text>No active semantic intent locks.</Text>}
                          />
                        </Stack>
                      </Box>
                    </Stack>
                  </Box>
                </TabPanel>

                <TabPanel>
                  <Box paddingBlockStart="space.250">
                    <Stack space="space.250">
                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Author or Bind FinTech Policy Rule at Runtime</Heading>
                          <Text color="color.text.subtle">
                            Create custom Regex, Dependency Ban, PII Log, or Idempotency rules and optionally bind them to a Confluence ADR page ID so ADR updates sync policy versions automatically.
                          </Text>
                          {policyNotice && (
                            <SectionMessage appearance="success" title="Policy Pack Updated">
                              <Text>{policyNotice}</Text>
                            </SectionMessage>
                          )}
                          <Inline space="space.150" grow="fill" shouldWrap>
                            <Stack space="space.050">
                              <Label labelFor="pol-id">Policy ID</Label>
                              <Textfield id="pol-id" value={newPolicyId} onChange={(e) => setNewPolicyId(e?.target?.value ?? '')} />
                            </Stack>
                            <Stack space="space.050">
                              <Label labelFor="pol-fw">Framework</Label>
                              <Textfield id="pol-fw" value={newFramework} onChange={(e) => setNewFramework(e?.target?.value ?? '')} />
                            </Stack>
                            <Stack space="space.050">
                              <Label labelFor="pol-type">Rule Engine</Label>
                              <Select
                                id="pol-type"
                                options={RULE_TYPE_OPTIONS}
                                defaultValue={RULE_TYPE_OPTIONS[0]}
                                onChange={(opt) => setNewRuleType(opt?.value ?? opt?.target?.value ?? 'REGEX_CODE_GUARD')}
                              />
                            </Stack>
                            <Stack space="space.050">
                              <Label labelFor="pol-sev">Severity</Label>
                              <Select
                                id="pol-sev"
                                options={SEVERITY_OPTIONS}
                                defaultValue={SEVERITY_OPTIONS[0]}
                                onChange={(opt) => setNewSeverity(opt?.value ?? opt?.target?.value ?? 'CRITICAL')}
                              />
                            </Stack>
                          </Inline>

                          <Inline space="space.150" grow="fill" shouldWrap>
                            <Stack space="space.050">
                              <Label labelFor="pol-title">Control Requirement Title</Label>
                              <Textfield id="pol-title" value={newTitle} onChange={(e) => setNewTitle(e?.target?.value ?? '')} />
                            </Stack>
                            <Stack space="space.050">
                              <Label labelFor="pol-pattern">Regex or Comma-Separated Patterns</Label>
                              <Textfield id="pol-pattern" value={newPattern} onChange={(e) => setNewPattern(e?.target?.value ?? '')} />
                            </Stack>
                            <Stack space="space.050">
                              <Label labelFor="pol-conf">Confluence Page ID (Optional)</Label>
                              <Textfield
                                id="pol-conf"
                                placeholder="e.g. 123456"
                                value={newConfluenceId}
                                onChange={(e) => setNewConfluenceId(e?.target?.value ?? '')}
                              />
                            </Stack>
                          </Inline>

                          <Inline>
                            <Button
                              appearance="primary"
                              isDisabled={busy || !newPolicyId.trim() || !newTitle.trim()}
                              onClick={() =>
                                runAction('authorPolicyRule', {
                                  policyId: newPolicyId,
                                  framework: newFramework,
                                  title: newTitle,
                                  severity: newSeverity,
                                  ruleType: newRuleType,
                                  rulePattern: newPattern,
                                  confluencePageId: newConfluenceId
                                })
                              }
                            >
                              Save & Seal Policy Rule
                            </Button>
                          </Inline>
                        </Stack>
                      </Box>

                      <Box xcss={metricCardStyle}>
                        <Stack space="space.150">
                          <Heading as="h2">Active FinTech Policy Pack ({policies.length})</Heading>
                          <DynamicTable head={policyHead} rows={policyRows} rowsPerPage={10} isFixedSize emptyView={<Text>No policies seeded.</Text>} />
                        </Stack>
                      </Box>
                    </Stack>
                  </Box>
                </TabPanel>

                <TabPanel>
                  <Box paddingBlockStart="space.250">
                    <Box xcss={metricCardStyle}>
                      <Stack space="space.150">
                        <Heading as="h2">Recent Provenance Ledger Entries ({entries.length})</Heading>
                        <DynamicTable
                          head={ledgerHead}
                          rows={ledgerRows}
                          rowsPerPage={10}
                          isFixedSize
                          emptyView={<Text>No ledger entries recorded yet.</Text>}
                        />
                      </Stack>
                    </Box>
                  </Box>
                </TabPanel>
              </Tabs>
            </Box>
          </Stack>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
