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
  Text, Textfield,
  xcss
} from '@forge/react';
import { invoke, realtime, view } from '@forge/bridge';

const bylineCardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.medium',
  padding: 'space.150',
  backgroundColor: 'elevation.surface'
});

const LIVE_CHANNEL = 'verigate-live-events';

const App = () => {
  const [issueKey, setIssueKey] = useState('');
  const [pageId, setPageId] = useState(null);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadState = async (idOverride = null) => {
    try {
      const res = await invoke('getConfluenceBylineStatus', idOverride ? { pageId: idOverride } : {});
      setState(res);
    } catch (err) {
      setNotice({ appearance: 'error', title: 'Error', text: err?.message || 'Failed to load policy status' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    view.getContext().then((ctx) => {
      if (!active) return;
      const id = ctx?.extension?.content?.id || null;
      setPageId(id);
      loadState(id);
    });

    const subPromise = realtime.subscribeGlobal(LIVE_CHANNEL, () => {
      loadState();
    });
    return () => {
      active = false;
      subPromise.then((s) => s.unsubscribe()).catch(() => {});
    };
  }, []);

  const runAction = async (fnName) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke(fnName, { pageId, issueKey });
      setState(res);
      if (res.drift) {
        setNotice({
          appearance: 'warning',
          title: 'Downstream Drift Propagated',
          text: `Flagged ${res.drift.totalImpacted} downstream Jira item(s) via reverse-BFS.`
        });
      }
    } catch (err) {
      setNotice({ appearance: 'error', title: 'Action Failed', text: err?.message || 'Error' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="small" />
          <Text>Checking VeriGate Policy Graph...</Text>
        </Inline>
      </Box>
    );
  }

  const impacted = state?.downstreamImpacted || [];

  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Box xcss={bylineCardStyle}>
          <Stack space="space.100">
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Heading as="h3">VeriGate FinTech Policy Impact</Heading>
              <Lozenge appearance={state?.tracked ? 'success' : 'default'}>
                {state?.tracked ? `TRACKED v${state?.versionNumber || 1}` : 'UNTRACKED'}
              </Lozenge>
            </Inline>

            <Text>
              Page Node: <Code>{state?.pageNodeKey}</Code> | Visible linked issues:{' '}
              <Badge appearance="important">{impacted.length}</Badge>
            </Text>
          </Stack>
        </Box>

        {notice && (
          <SectionMessage appearance={notice.appearance} title={notice.title}>
            <Text>{notice.text}</Text>
          </SectionMessage>
        )}

        {impacted.length > 0 && (
          <SectionMessage appearance="information" title="Downstream Dependency Graph">
            <Stack space="space.075">
              {impacted.map((item) => (
                <Text key={item.nodeKey}>
                  • {item.nodeKey} (hop {item.hopDistance}, impact {item.propagationScore}) — {item.title}
                </Text>
              ))}
            </Stack>
          </SectionMessage>
        )}

        <Inline space="space.100" shouldWrap>
          <Textfield placeholder="Jira key to link" value={issueKey} onChange={e => setIssueKey(e.target.value)} />
          {issueKey.trim() ? (
            <Button appearance="primary" isDisabled={busy} onClick={() => runAction('registerConfluenceAdr')}>
              Link policy to issue
            </Button>
          ) : (
            <Button appearance="warning" isDisabled={busy || !state?.tracked || !state?.admin} onClick={() => runAction('propagateConfluenceDrift')}>
              Propagate Revision Drift
            </Button>
          )}
          <Button appearance="subtle" isDisabled={busy} onClick={() => loadState(pageId)}>
            Refresh
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
