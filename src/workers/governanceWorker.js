import { sql } from '@forge/sql';
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { extractAcceptanceCriteria } from '../core/adf.js';
import { sha256Hex } from '../core/provenance.js';
import {
  loadGraphSnapshot,
  analyzePortfolioGovernance,
  propagateUpstreamMutation,
  upsertArtifactNode,
  upsertDependencyEdge
} from '../db/graphRepository.js';
import { appendProvenanceEntry, syncPoliciesForConfluencePage } from '../db/ledgerRepository.js';
import { broadcastLiveEvent } from '../db/concurrencyRepository.js';

const resolver = new Resolver();

resolver.define('processGovernanceEvent', async ({ payload }) => {
  const job = payload?.body || payload;
  if (!job?.jobType) return;

  if (job.jobType === 'RECOMPUTE_ISSUE' && job.issueKey) {
    const issueRes = await api
      .asApp()
      .requestJira(
        route`/rest/api/3/issue/${job.issueKey}?fields=summary,description,labels,creator,reporter,issuelinks,issuetype,status,priority`
      );

    if (!issueRes.ok) {
      console.warn(`Unable to fetch Jira issue ${job.issueKey}: ${issueRes.status}`);
      return;
    }

    const issue = await issueRes.json();
    const fields = issue.fields || {};
    const parsedAc = extractAcceptanceCriteria(fields.description);
    const authorId = fields.reporter?.accountId || fields.creator?.accountId || 'jira-author';
    const isIncident = /incident/i.test(fields.issuetype?.name || '');

    const previous = (await loadGraphSnapshot()).nodes.find(n => n.nodeKey === job.issueKey);
    await upsertArtifactNode({
      nodeKey: job.issueKey,
      nodeType: isIncident ? 'JSM_INCIDENT' : 'JIRA_ISSUE',
      title: fields.summary || job.issueKey,
      versionTag: parsedAc.acHash.slice(0, 10),
      contentHash: parsedAc.acHash,
      complianceStatus: isIncident ? (fields.status?.statusCategory?.key === 'done' ? 'RESOLVED' : 'OPEN') : previous?.complianceStatus || 'PENDING',
      metadata: {
        ...previous?.metadata,
        priority: fields.priority?.name || null,
        labels: fields.labels || [],
        authorId,
        acClauses: parsedAc.clauses
      }
    });

    const trackedDependencies = new Set();
    for (const link of fields.issuelinks || []) {
      const relation = link.inwardIssue ? link.type?.inward : link.type?.outward;
      if (!/^(is blocked by|depends on)$/i.test(relation || '')) continue;
      const targetKey = link.inwardIssue?.key || link.outwardIssue?.key;
      if (targetKey) {
        trackedDependencies.add(targetKey);
        await upsertDependencyEdge({
          sourceKey: job.issueKey,
          targetKey,
          edgeType: 'DEPENDS_ON',
          weight: 20
        });
      }
    }

    // Reconcile removed Jira links without touching manually registered policies.
    const snapshot = await loadGraphSnapshot();
    for (const edge of snapshot.edges) {
      if (edge.sourceKey !== job.issueKey || !['DEPENDS_ON', 'BLOCKS'].includes(edge.edgeType)) continue;
      if (edge.edgeType === 'DEPENDS_ON' && trackedDependencies.has(edge.targetKey)) continue;
      await sql.prepare('DELETE FROM dependency_edges WHERE edge_id = ?').bindParams(edge.edgeId).execute();
    }
    await appendProvenanceEntry({
      issueKey: job.issueKey,
      actorId: authorId,
      actorType: 'SYSTEM',
      eventType: 'JIRA_EVENT_SYNCED',
      acTextOrHash: parsedAc.acHash,
      agentRationale: { clauseCount: parsedAc.clauses.length },
      payload: { forgeEventType: job.eventType }
    });

    const portfolio = await analyzePortfolioGovernance({ actorId: 'async-worker' });
    await broadcastLiveEvent('ISSUE_RECOMPUTED', {
      issueKey: job.issueKey,
      merkleRoot: portfolio.merkleRoot
    });
  }

  if (job.jobType === 'PROPAGATE_PAGE_DRIFT' && job.pageId) {
    const pageRes = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/pages/${job.pageId}?body-format=atlas_doc_format`);

    if (!pageRes.ok) {
      console.warn(`Unable to fetch Confluence page ${job.pageId}: ${pageRes.status}`);
      return;
    }

    const page = await pageRes.json();
    const pageNodeKey = `CONF-${job.pageId}`;
    const tracked = (await loadGraphSnapshot()).nodes.find(n => n.nodeKey === pageNodeKey);
    if (!tracked) return;
    const versionNum = page.version?.number || 1;
    if (tracked.versionTag === "v" + versionNum) return;
    const bodyHash = sha256Hex(page.body?.atlas_doc_format?.value || page.title || job.pageId);

    await upsertArtifactNode({
      nodeKey: pageNodeKey,
      nodeType: 'CONFLUENCE_ADR',
      title: page.title || pageNodeKey,
      versionTag: `v${versionNum}`,
      contentHash: bodyHash,
      complianceStatus: 'ACCEPTED',
      metadata: { pageId: job.pageId, adrStatus: 'ACCEPTED' }
    });

    await syncPoliciesForConfluencePage({
      pageId: job.pageId,
      versionNumber: versionNum,
      title: page.title || pageNodeKey,
      contentHash: bodyHash,
      actorId: 'confluence-trigger'
    });

    const drift = await propagateUpstreamMutation({
      changedNodeKey: pageNodeKey,
      actorId: 'confluence-trigger',
      reason: `Confluence page ${page.title} updated to v${versionNum}`
    });

    await broadcastLiveEvent('DRIFT_PROPAGATED', {
      changedNodeKey: pageNodeKey,
      totalImpacted: drift.totalImpacted
    });
  }
});

export const handler = resolver.getDefinitions();
