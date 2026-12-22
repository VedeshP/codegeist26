import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Code,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  xcss
} from '@forge/react';
import { invoke, realtime, view } from '@forge/bridge';

const panelCardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  backgroundColor: 'elevation.surface'
});

const LIVE_CHANNEL = 'verigate-live-events';

const decisionAppearance = (decision) => {
  if (decision === 'PASS') return 'success';
  if (decision === 'BLOCKED') return 'removed';
  return 'moved';
};

const App = () => {
  const [issueKey, setIssueKey] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadPanel = async (keyOverride = null) => {
    try {
      const res = await invoke('getIssueGateStatus', keyOverride ? { issueKey: keyOverride } : {});
      setData(res);
    } catch (err) {
      setNotice({ appearance: 'error', title: 'Load Error', text: err?.message || 'Failed to inspect issue' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    view.getContext().then((ctx) => {
      if (!active) return;
      const key = ctx?.extension?.issue?.key || null;
      setIssueKey(key);
      loadPanel(key);
    });

    const subPromise = realtime.subscribeGlobal(LIVE_CHANNEL, () => {
      loadPanel();
    });

    return () => {
      active = false;
      subPromise.then((s) => s.unsubscribe()).catch(() => {});
    };
  }, []);

  const handleAction = async (fn, payload = {}) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke(fn, { issueKey, ...payload });
      if (res.lockResult) {
        setNotice({
          appearance: res.lockResult.acquired ? 'success' : 'error',
          title: res.lockResult.acquired ? 'Lock Acquired' : 'Lock Collision',
          text: res.lockResult.reason
        });
      }
      if (res.quorumResult && !res.quorumResult.ok) {
        setNotice({
          appearance: 'error',
          title: `Quorum Rejected (${res.quorumResult.code})`,
          text: res.quorumResult.reason
        });
      }
      if (res.commentPosted) {
        setNotice({
          appearance: 'success',
          title: 'Verdict Posted to Jira',
          text: `Structured ADF compliance verdict posted to ${issueKey}.`
        });
      } else if (res.commentError) {
        setNotice({
          appearance: 'error',
          title: 'Comment Failed',
          text: res.commentError
        });
      }
      setData(res);
    } catch (err) {
      setNotice({ appearance: 'error', title: 'Action Failed', text: err?.message || 'Unknown error' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" />
          <Text>Evaluating VeriGate FinTech Gate...</Text>
        </Inline>
      </Box>
    );
  }

  const gate = data?.gate || {};
  const locks = data?.activeLocks || [];
  const ledger = data?.ledger || [];
  const quorum = data?.quorum;

  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Box xcss={panelCardStyle}>
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Inline space="space.100" alignBlock="center">
              <Heading as="h3">Payment readiness</Heading>
              <Lozenge appearance={decisionAppearance(gate.decision)}>{gate.decision || 'PENDING'}</Lozenge>
            </Inline>
            <Inline space="space.150">
              <Text>
                Context: <Badge appearance="primary">{gate.contextQualityScore ?? 0}</Badge>
              </Text>
              <Text>
                Impact: <Badge appearance="important">{data?.impact?.impactScore ?? 0}</Badge>
              </Text>
            </Inline>
          </Inline>
        </Box>

        {gate.codeDigest && <Text>Compare this code digest with the tested submission before approving: {gate.codeDigest}</Text>}
        {gate.linkedAdrs?.map(doc => <Text key={doc.nodeKey}>{doc.nodeKey} · {doc.version}</Text>)}
        {notice && (
          <SectionMessage appearance={notice.appearance} title={notice.title}>
            <Text>{notice.text}</Text>
          </SectionMessage>
        )}

        {gate.violations?.length > 0 ? (
          <SectionMessage appearance="warning" title={`${gate.violations.length} FinTech Control Finding(s)`}>
            <Stack space="space.075">
              {gate.violations.map((v) => (
                <Text key={v.policyId}>
                  • [{v.framework}] {v.policyId}: {v.reason}
                </Text>
              ))}
            </Stack>
          </SectionMessage>
        ) : gate.decision === "PASS" ? (
          <SectionMessage appearance="success" title="Configured checks passed">
            <Text>Confidence Score: {gate.confidenceScore ?? 100}/100</Text>
          </SectionMessage>
        ) : <Text>Refresh to check readiness.</Text>}

        <Inline space="space.100" shouldWrap>
          <Button appearance="primary" isDisabled={busy} onClick={() => handleAction('acquireIssueLock')}>
            Lock Context
          </Button>
          <Button
            appearance="subtle"
            isDisabled={busy || !gate.canReview || data?.authorId === undefined}
            onClick={() =>
              handleAction('approveIssueQuorum', {
                artifactVersion: gate.artifactVersion,
                expectedEtag: quorum?.etag || null
              })
            }
          >
            Confirm tests and approve
          </Button>
          <Button
            appearance="subtle"
            isDisabled={busy}
            onClick={() => handleAction('postGateVerdictComment')}
          >
            Post decision
          </Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => loadPanel(issueKey)}>
            Refresh
          </Button>
        </Inline>

        <Box xcss={panelCardStyle}>
          <Stack space="space.075">
            <Text>
              Active Locks: <Badge>{locks.length}</Badge> | Provenance Entries: <Badge>{ledger.length}</Badge>
              {quorum ? ` | Quorum: ${quorum.decision}` : ''}
            </Text>
            {ledger[0] && (
              <Text>
                Latest Entry Hash: <Code>{`${ledger[0].entryHash.slice(0, 18)}...`}</Code>
              </Text>
            )}
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
