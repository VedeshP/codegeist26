import { requireEdit, isAdmin } from '../services/verification.js';
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { sha256Hex } from '../core/provenance.js';
import { propagateContextDrift } from '../core/graphAlgorithms.js';
import {
  analyzePortfolioGovernance,
  loadGraphSnapshot,
  propagateUpstreamMutation,
  upsertArtifactNode,
  upsertDependencyEdge
} from '../db/graphRepository.js';
import { appendProvenanceEntry } from '../db/ledgerRepository.js';
import { broadcastLiveEvent } from '../db/concurrencyRepository.js';

const resolver = new Resolver();

async function getConfluenceContextState(pageId) {
  const pageNodeKey = `CONF-${pageId}`;
  let pageTitle = pageNodeKey;
  let versionNumber = 1;
  let contentHash = sha256Hex(pageNodeKey);

  try {
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`);
    if (res.ok) {
      const page = await res.json();
      pageTitle = page.title || pageNodeKey;
      versionNumber = page.version?.number || 1;
      contentHash = sha256Hex(page.body?.atlas_doc_format?.value || pageTitle);
    }
  } catch (err) {
    console.warn('Confluence page lookup skipped:', err?.message || err);
  }

  if (pageTitle === pageNodeKey) throw Error('Confluence access required.');
  const graph = await loadGraphSnapshot();
  const admin = await isAdmin();
  const trackedNode = graph.nodes.find((n) => n.nodeKey === pageNodeKey) || null;
  const driftPreview = trackedNode
    ? propagateContextDrift({
        nodes: graph.nodes,
        edges: graph.edges,
        changedNodeKey: pageNodeKey
      })
    : { changedNodeKey: pageNodeKey, impactedNodes: [], totalImpacted: 0 };

  return {
    pageId: String(pageId),
    pageNodeKey,
    pageTitle,
    versionNumber,
    contentHash,
    admin, tracked: Boolean(trackedNode),
    trackedNode,
    downstreamImpacted: admin ? driftPreview.impactedNodes : []
  };
}

resolver.define('getConfluenceBylineStatus', async (req) => {
  const pageId = req.context?.extension?.content?.id || req.payload?.pageId;
  if (!pageId) return { error: 'No Confluence content id in context.' };
  return getConfluenceContextState(pageId);
});

resolver.define('registerConfluenceAdr', async (req) => {
  const pageId = req.context?.extension?.content?.id || req.payload?.pageId;
  const accountId = req.context?.accountId || 'confluence-user';
  if (!pageId) return { error: 'No Confluence content id in context.' };

  const issueKey = String(req.payload.issueKey || '').trim().toUpperCase();
  await requireEdit(issueKey);
  const current = await getConfluenceContextState(pageId);
  await upsertArtifactNode({
    nodeKey: current.pageNodeKey,
    nodeType: 'CONFLUENCE_POLICY',
    title: current.pageTitle,
    versionTag: `v${current.versionNumber}`,
    contentHash: current.contentHash,
    complianceStatus: 'ACCEPTED',
    metadata: { pageId: String(pageId), adrStatus: 'ACCEPTED' }
  });

  await upsertDependencyEdge({ sourceKey: issueKey, targetKey: current.pageNodeKey, edgeType: 'GOVERNED_BY', weight: 30 });

  await appendProvenanceEntry({
    issueKey: current.pageNodeKey,
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'CONFLUENCE_ADR_REGISTERED',
    acTextOrHash: current.contentHash,
    agentRationale: { pageId: String(pageId), versionNumber: current.versionNumber },
    payload: { title: current.pageTitle }
  });

  await broadcastLiveEvent('CONFLUENCE_ADR_REGISTERED', {
    changedNodeKey: current.pageNodeKey,
    title: current.pageTitle
  });

  return getConfluenceContextState(pageId);
});

resolver.define('propagateConfluenceDrift', async (req) => {
  const pageId = req.context?.extension?.content?.id || req.payload?.pageId;
  const accountId = req.context?.accountId || 'confluence-user';
  if (!pageId) return { error: 'No Confluence content id in context.' };

  const pageNodeKey = `CONF-${pageId}`;
  if (!await isAdmin()) throw Error('Only administrators can trigger manual revalidation.');
  await getConfluenceContextState(pageId);
  const drift = await propagateUpstreamMutation({
    changedNodeKey: pageNodeKey,
    actorId: accountId,
    reason: `Manual drift propagation triggered from Confluence page ${pageNodeKey}`
  });

  await analyzePortfolioGovernance({ actorId: accountId });
  await broadcastLiveEvent('DRIFT_PROPAGATED', {
    changedNodeKey: pageNodeKey,
    totalImpacted: drift.totalImpacted
  });

  const state = await getConfluenceContextState(pageId);
  return { drift, ...state };
});

export const handler = resolver.getDefinitions();
