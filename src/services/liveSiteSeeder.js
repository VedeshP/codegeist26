import api, { route } from '@forge/api';
import { buildVeriGateCommentAdf, extractAcceptanceCriteria } from '../core/adf.js';
import { sha256Hex } from '../core/provenance.js';
import { readiness } from '../core/readiness.js';
import {
  analyzePortfolioGovernance,
  loadGraphSnapshot,
  upsertArtifactNode,
  upsertDependencyEdge
} from '../db/graphRepository.js';
import { appendProvenanceEntry, listPolicies, seedDefaultPolicies } from '../db/ledgerRepository.js';
import { acquireSemanticLock, broadcastLiveEvent, getQuorumForIssue, submitQuorumReview } from '../db/concurrencyRepository.js';

/**
 * Creates real FinTech Jira issues and a linked Confluence PCI-DSS ADR page
 * on the user's or judge's active Atlassian Cloud site, wiring them into VeriGate's graph.
 */
export async function seedLiveJiraAndConfluenceArtifacts(accountId = 'system') {
  await seedDefaultPolicies();

  const summary = {
    createdConfluencePage: null,
    createdJiraIssues: [],
    warnings: []
  };

  // 1. Discover first available Jira project
  let projectKey = null;
  let issueTypeName = 'Task';
  try {
    const projRes = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=10`);
    if (projRes.ok) {
      const projJson = await projRes.json();
      const firstProj = (projJson.values || [])[0];
      if (firstProj) {
        projectKey = firstProj.key;
        const metaRes = await api
          .asUser()
          .requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
        if (metaRes.ok) {
          const metaJson = await metaRes.json();
          const types = metaJson.issueTypes || metaJson.values || [];
          const preferred = types.find((t) => !t.subtask && /story|task/i.test(t.name)) || types.find((t) => !t.subtask);
          if (preferred?.name) issueTypeName = preferred.name;
        }
      }
    }
  } catch (err) {
    summary.warnings.push(`Jira project lookup: ${err?.message || err}`);
  }

  // 2. Discover first available Confluence space and create a FinTech PCI/SOC2 ADR page
  let confNodeKey = 'ADR-PCI-14';
  try {
    const spaceRes = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=10`);
    if (spaceRes.ok) {
      const spaceJson = await spaceRes.json();
      const space = (spaceJson.results || []).find((s) => s.type === 'global') || (spaceJson.results || [])[0];
      if (space?.id) {
        const adrTitle = `VeriGate FinTech ADR: PCI-DSS 4.0 Settlement & Idempotency (${new Date().toISOString().slice(11, 19)})`;
        const adrAdf = buildVeriGateCommentAdf({
          panelType: 'info',
          title: 'PCI-DSS 4.0 & SOC 2 CC8.1 Mandatory Engineering Controls',
          statusText: 'ACCEPTED',
          statusColor: 'green',
          bullets: [
            'PCI-4.0-LOG: Never log raw PAN, CVV, SSN, or routing numbers in /payments/* or /ledger/* services.',
            'PCI-4.0-IDEM: Every settlement retry endpoint must enforce an atomic idempotency key.',
            'SOC2-CC8.1-4EYES: Author cannot self-approve production releases; independent peer review required.'
          ]
        });

        const pageRes = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            spaceId: space.id,
            status: 'current',
            title: adrTitle,
            body: {
              representation: 'atlas_doc_format',
              value: JSON.stringify(adrAdf)
            }
          })
        });

        if (pageRes.ok) {
          const createdPage = await pageRes.json();
          confNodeKey = `CONF-${createdPage.id}`;
          summary.createdConfluencePage = {
            id: createdPage.id,
            nodeKey: confNodeKey,
            title: createdPage.title
          };

          await upsertArtifactNode({
            nodeKey: confNodeKey,
            nodeType: 'CONFLUENCE_POLICY',
            title: createdPage.title,
            versionTag: `v${createdPage.version?.number || 1}`,
            contentHash: sha256Hex(adrAdf),
            complianceStatus: 'ACCEPTED',
            metadata: { pageId: String(createdPage.id), adrStatus: 'ACCEPTED' }
          });
        } else {
          summary.warnings.push(`Confluence page create returned ${pageRes.status}`);
        }
      }
    }
  } catch (err) {
    summary.warnings.push(`Confluence seed warning: ${err?.message || err}`);
  }

  // 3. Create 2 linked Jira issues with ADF Acceptance Criteria if a Jira project exists
  if (projectKey) {
    const createIssue = async ({ summaryText, labels, bullets }) => {
      const descAdf = {
        version: 1,
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Acceptance Criteria' }]
          },
          {
            type: 'taskList',
            attrs: { localId: 'vg-ac-list' },
            content: bullets.map((b, idx) => ({
              type: 'taskItem',
              attrs: { localId: `ac-${idx}`, state: b.done ? 'DONE' : 'TODO' },
              content: [{ type: 'text', text: b.text }]
            }))
          }
        ]
      };

      const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          fields: {
            project: { key: projectKey },
            issuetype: { name: issueTypeName },
            summary: summaryText,
            labels,
            description: descAdf
          }
        })
      });

      if (!res.ok) {
        const msg = await res.text();
        summary.warnings.push(`Jira issue create failed (${res.status}): ${msg.slice(0, 120)}`);
        return null;
      }
      const created = await res.json();
      return { key: created.key, descAdf, summaryText, labels };
    };

    const issueA = await createIssue({
      summaryText: '[FinTech] Enforce idempotency key on ACH settlement retry API',
      labels: ['payments', 'settlement', 'pci-dss'],
      bullets: [
        { text: 'Enforce atomic idempotency key header on /payments/settle', done: true },
        { text: 'Mask PAN/CVV fields in structured telemetry logs', done: true }
      ]
    });

    const issueB = await createIssue({
      summaryText: '[FinTech] Add webhook replay worker for failed card settlements',
      labels: ['payments', 'webhook'],
      bullets: [
        { text: 'Replay failed card settlement webhooks without duplicate charges', done: false }
      ]
    });

    if (issueA) {
      summary.createdJiraIssues.push(issueA.key);
      const acA = extractAcceptanceCriteria(issueA.descAdf);
      const manifestA = {
        modifiedFiles: ['/payments/settle.ts'],
        addedPackages: ['zod'],
        maskingVerified: true,
        hasIdempotencyProof: true,
        hasTestEvidence: true,
        parsed: true,
        submittedBy: accountId,
        codeDigest: sha256Hex('seeded-settle-ts-' + issueA.key),
        rationale: 'Implemented Redis idempotency lock + masked PAN logs'
      };
      await upsertArtifactNode({
        nodeKey: issueA.key,
        nodeType: 'JIRA_ISSUE',
        title: issueA.summaryText,
        serviceDomain: 'payments',
        versionTag: acA.acHash.slice(0, 10),
        contentHash: acA.acHash,
        complianceStatus: 'PENDING',
        metadata: {
          labels: issueA.labels,
          authorId: accountId,
          acClauses: acA.clauses,
          changeManifest: manifestA
        }
      });
      await upsertDependencyEdge({ sourceKey: issueA.key, targetKey: confNodeKey, edgeType: 'GOVERNED_BY', weight: 30 });
      await upsertDependencyEdge({ sourceKey: issueA.key, targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 });

      const [graphA, policiesA, existingQuorumA] = await Promise.all([
        loadGraphSnapshot(),
        listPolicies(true),
        getQuorumForIssue(issueA.key)
      ]);
      const nodeA = graphA.nodes.find((n) => n.nodeKey === issueA.key);
      if (nodeA) {
        const evalA = readiness(graphA, nodeA, policiesA);
        await submitQuorumReview({
          issueKey: issueA.key,
          authorId: accountId,
          reviewerId: accountId === 'sec-reviewer-peer' ? 'sec-reviewer-lead' : 'sec-reviewer-peer',
          artifactVersion: evalA.gate.artifactVersion,
          expectedEtag: existingQuorumA?.etag || null,
          decision: 'APPROVED',
          notes: 'Seeded independent 4-eyes peer verification for live Jira item'
        });
      }

      await acquireSemanticLock({
        resourceKey: 'SVC-PAYMENTS',
        holderId: 'agent-rovo-dev',
        holderType: 'AI_AGENT',
        issueKey: issueA.key,
        lockMode: 'WRITE_INTENT'
      });
    }

    if (issueB) {
      summary.createdJiraIssues.push(issueB.key);
      const acB = extractAcceptanceCriteria(issueB.descAdf);
      await upsertArtifactNode({
        nodeKey: issueB.key,
        nodeType: 'JIRA_ISSUE',
        title: issueB.summaryText,
        serviceDomain: 'payments',
        versionTag: acB.acHash.slice(0, 10),
        contentHash: acB.acHash,
        complianceStatus: 'PENDING',
        metadata: {
          labels: issueB.labels,
          authorId: accountId,
          acClauses: acB.clauses,
          quorumState: { authorId: accountId, reviewerId: null, decision: 'PENDING' },
          changeManifest: {
            modifiedFiles: ['/payments/webhook.ts'],
            addedPackages: ['crypto-js'],
            logStatements: ['logger.info("cardNumber=" + evt.pan)'],
            hasTestEvidence: false
          }
        }
      });
      await upsertDependencyEdge({ sourceKey: issueB.key, targetKey: confNodeKey, edgeType: 'GOVERNED_BY', weight: 30 });
      await upsertDependencyEdge({ sourceKey: issueB.key, targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 });
      if (issueA) {
        await upsertDependencyEdge({ sourceKey: issueB.key, targetKey: issueA.key, edgeType: 'BLOCKS', weight: 25 });
      }
    }
  } else {
    summary.warnings.push('No writable Jira project found on site; Forge SQL graph still seeded.');
  }

  await appendProvenanceEntry({
    issueKey: summary.createdJiraIssues[0] || 'LIVE-SEED',
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'LIVE_SITE_SEEDED',
    acTextOrHash: confNodeKey,
    agentRationale: summary,
    payload: { createdIssues: summary.createdJiraIssues, confluencePage: summary.createdConfluencePage }
  });

  const portfolio = await analyzePortfolioGovernance({ actorId: accountId });
  await broadcastLiveEvent('LIVE_SITE_SEEDED', {
    createdIssues: summary.createdJiraIssues,
    confluenceNode: confNodeKey
  });

  return { summary, portfolio };
}
