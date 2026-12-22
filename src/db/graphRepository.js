import { randomUUID } from 'node:crypto';
import { sql } from '@forge/sql';
import { ensureSchema } from './migrations.js';
import {
  buildMerkleRoot,
  sha256Hex
} from '../core/provenance.js';
import {
  computeDependencyImpact,
  evaluateFinTechGate,
  propagateContextDrift,
  scheduleReleaseWaves,
  solveBottleneckEvidence
} from '../core/graphAlgorithms.js';
import { appendProvenanceEntry, listPolicies, seedDefaultPolicies } from './ledgerRepository.js';

/**
 * Inserts or updates an artifact node in Forge SQL.
 */
export async function upsertArtifactNode({
  nodeKey,
  nodeType,
  title,
  serviceDomain = null,
  versionTag = 'v1',
  contentHash = null,
  contextQualityScore = 0,
  complianceStatus = 'PENDING',
  metadata = {}
}) {
  await ensureSchema();
  const digest = contentHash || sha256Hex({ nodeKey, title, versionTag, metadata });

  await sql
    .prepare(
      `INSERT INTO artifact_nodes (
        node_key, node_type, title, service_domain, version_tag,
        content_hash, context_quality_score, compliance_status, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        node_type = VALUES(node_type),
        title = VALUES(title),
        service_domain = VALUES(service_domain),
        version_tag = VALUES(version_tag),
        content_hash = VALUES(content_hash),
        context_quality_score = VALUES(context_quality_score),
        compliance_status = VALUES(compliance_status),
        metadata_json = VALUES(metadata_json),
        updated_at = CURRENT_TIMESTAMP`
    )
    .bindParams(
      nodeKey,
      nodeType,
      title,
      serviceDomain,
      versionTag,
      digest,
      contextQualityScore,
      complianceStatus,
      JSON.stringify(metadata)
    )
    .execute();

  return { nodeKey, nodeType, title, versionTag, contentHash: digest, complianceStatus };
}

/**
 * Inserts or updates a typed directed edge between two artifact nodes.
 */
export async function upsertDependencyEdge({ sourceKey, targetKey, edgeType, weight = 15 }) {
  await ensureSchema();
  const edgeId = `${sourceKey}__${edgeType}__${targetKey}`.slice(0, 128);

  await sql
    .prepare(
      `INSERT INTO dependency_edges (edge_id, source_key, target_key, edge_type, weight)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE edge_type = VALUES(edge_type), weight = VALUES(weight)`
    )
    .bindParams(edgeId, sourceKey, targetKey, edgeType, weight)
    .execute();

  return { edgeId, sourceKey, targetKey, edgeType, weight };
}

/**
 * Loads the current dependency graph + active lock contention counts from Forge SQL.
 */
export async function loadGraphSnapshot() {
  await ensureSchema();

  const [nodesRes, edgesRes, locksRes, quorumRes] = await Promise.all([
    sql
      .prepare(
        `SELECT node_key, node_type, title, service_domain, version_tag, content_hash, context_quality_score, compliance_status, metadata_json
         FROM artifact_nodes`
      )
      .execute(),
    sql
      .prepare(`SELECT edge_id, source_key, target_key, edge_type, weight FROM dependency_edges`)
      .execute(),
    sql
      .prepare(`SELECT resource_key, issue_key, expires_at_ms FROM semantic_locks WHERE expires_at_ms > ?`)
      .bindParams(Date.now())
      .execute(),
    sql
      .prepare(`SELECT issue_key, author_id, reviewer_id, decision, artifact_version FROM quorum_approvals`)
      .execute()
  ]);

  const nodes = nodesRes.rows.map((r) => ({
    nodeKey: r.node_key,
    nodeType: r.node_type,
    title: r.title,
    serviceDomain: r.service_domain,
    versionTag: r.version_tag,
    contentHash: r.content_hash,
    contextQualityScore: Number(r.context_quality_score),
    complianceStatus: r.compliance_status,
    metadata: r.metadata_json ? JSON.parse(r.metadata_json) : {}
  }));

  const edges = edgesRes.rows.map((e) => ({
    edgeId: e.edge_id,
    sourceKey: e.source_key,
    targetKey: e.target_key,
    edgeType: e.edge_type,
    weight: Number(e.weight)
  }));

  const activeLockCounts = {};
  for (const l of locksRes.rows) {
    activeLockCounts[l.resource_key] = (activeLockCounts[l.resource_key] || 0) + 1;
  }

  const quorumByIssue = {};
  for (const q of quorumRes.rows) {
    quorumByIssue[q.issue_key] = {
      authorId: q.author_id,
      reviewerId: q.reviewer_id,
      decision: q.decision,
      artifactVersion: q.artifact_version
    };
  }

  return { nodes, edges, activeLockCounts, quorumByIssue };
}

/**
 * Runs incremental reverse-BFS drift propagation when an upstream Confluence SOP/ADR or incident mutates,
 * updates only affected downstream nodes in Forge SQL, and logs a provenance ledger event.
 */
export async function propagateUpstreamMutation({ changedNodeKey, actorId = 'system', reason = 'Upstream spec updated' }) {
  const { nodes, edges } = await loadGraphSnapshot();
  const result = propagateContextDrift({ nodes, edges, changedNodeKey });

  for (const impacted of result.impactedNodes) {
    if (impacted.nodeType === 'JIRA_ISSUE') {
      await sql
        .prepare(`UPDATE artifact_nodes SET compliance_status = 'DRIFT_DETECTED', updated_at = CURRENT_TIMESTAMP WHERE node_key = ?`)
        .bindParams(impacted.nodeKey)
        .execute();
    }
  }

  await appendProvenanceEntry({
    issueKey: changedNodeKey,
    actorId,
    actorType: 'SYSTEM',
    eventType: 'CONTEXT_DRIFT_PROPAGATED',
    acTextOrHash: reason,
    agentRationale: {
      changedNodeKey,
      impactedKeys: result.impactedNodes.map((n) => n.nodeKey)
    },
    payload: {
      totalImpacted: result.totalImpacted,
      reason
    }
  });

  return result;
}

/**
 * Runs full FinTech Gate + Dependency Impact + Bottleneck Solver + Release Wave Scheduler
 * across all stored JIRA_ISSUE nodes and persists the Wave Schedule snapshot.
 */
export async function analyzePortfolioGovernance({ actorId = 'verigate-engine' } = {}) {
  await ensureSchema();
  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
  }

  const { nodes, edges, activeLockCounts, quorumByIssue } = await loadGraphSnapshot();
  const nodeMap = new Map(nodes.map((n) => [n.nodeKey, n]));
  const issueNodes = nodes.filter((n) => n.nodeType === 'JIRA_ISSUE');

  const evaluations = [];
  const heldItemsForBottleneck = [];
  const waveInputs = [];

  for (const issue of issueNodes) {
    const meta = issue.metadata || {};
    const impact = computeDependencyImpact({
      rootKey: issue.nodeKey,
      nodes,
      edges,
      activeLockCounts
    });

    const outEdges = edges.filter((e) => e.sourceKey === issue.nodeKey);
    const linkedAdrs = outEdges
      .map((e) => nodeMap.get(e.targetKey))
      .filter((n) => n && (n.nodeType === 'CONFLUENCE_ADR' || n.nodeType === 'CONFLUENCE_POLICY'))
      .map((n) => ({
        nodeKey: n.nodeKey,
        title: n.title,
        status: n.metadata?.adrStatus || n.complianceStatus
      }));

    const openIncidents = outEdges
      .map((e) => nodeMap.get(e.targetKey))
      .filter((n) => n && n.nodeType === 'JSM_INCIDENT' && n.complianceStatus !== 'RESOLVED')
      .map((n) => n.nodeKey);

    const staleDriftReasons = issue.complianceStatus === 'DRIFT_DETECTED'
      ? ['Upstream Confluence ADR/Policy updated after initial snapshot']
      : [];

    const gate = evaluateFinTechGate({
      issueKey: issue.nodeKey,
      summary: issue.title,
      acClauses: meta.acClauses || [],
      labels: meta.labels || [],
      policies,
      linkedAdrs,
      openIncidents,
      activeFreezeWindow: Boolean(meta.activeFreezeWindow),
      propagationScore: impact.impactScore,
      staleDriftReasons,
      quorumState: quorumByIssue[issue.nodeKey] || meta.quorumState || { authorId: meta.authorId || 'dev-1', reviewerId: null, decision: 'PENDING' },
      changeManifest: meta.changeManifest || {}
    });

    evaluations.push({ ...gate, impact });

    if (gate.decision !== 'PASS') {
      heldItemsForBottleneck.push({
        issueKey: issue.nodeKey,
        blockers: gate.violations.map((v) => ({
          blockerKey: `${v.policyId}:${linkedAdrs[0]?.nodeKey || openIncidents[0] || issue.nodeKey}`,
          blockerType: v.framework,
          title: `${v.policyId} — ${v.reason}`,
          severityWeight: v.severity === 'CRITICAL' ? 3 : 2
        }))
      });
    }

    const dependsOn = outEdges
      .filter((e) => e.edgeType === 'BLOCKS' || e.edgeType === 'DEPENDS_ON')
      .map((e) => e.targetKey)
      .filter((k) => nodeMap.get(k)?.nodeType === 'JIRA_ISSUE');

    const sharedResources = outEdges
      .filter((e) => e.edgeType === 'MODIFIES_SERVICE' || e.edgeType === 'GOVERNED_BY')
      .map((e) => e.targetKey);

    waveInputs.push({
      issueKey: issue.nodeKey,
      decision: gate.decision,
      impactScore: impact.impactScore,
      dependsOn,
      sharedResources,
      blockReason: gate.violations[0]?.reason
    });
  }

  const bottlenecks = solveBottleneckEvidence(heldItemsForBottleneck);
  const waveSchedule = scheduleReleaseWaves(waveInputs);

  const waveRunId = `wave_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const merkleRoot = buildMerkleRoot(evaluations.map((e) => sha256Hex(e)));

  await sql
    .prepare(
      `INSERT INTO release_waves (wave_run_id, merkle_root, schedule_json, created_by)
       VALUES (?, ?, ?, ?)`
    )
    .bindParams(waveRunId, merkleRoot, JSON.stringify({ waveSchedule, bottlenecks }), actorId)
    .execute();

  return {
    waveRunId,
    merkleRoot,
    evaluations,
    bottlenecks,
    waveSchedule
  };
}

/**
 * Resets active locks, quorum approvals, and graph nodes/edges for clean demo rehearsals
 * while preserving the cryptographic provenance_ledger chain and TWG connection record.
 */
export async function resetPortfolioSandbox({ actorId = 'demo-reset' } = {}) {
  await ensureSchema();

  await Promise.all([
    sql.prepare(`DELETE FROM semantic_locks`).execute(),
    sql.prepare(`DELETE FROM quorum_approvals`).execute(),
    sql.prepare(`DELETE FROM dependency_edges`).execute(),
    sql.prepare(`DELETE FROM artifact_nodes WHERE node_key <> 'SYSTEM-TWG-CONNECTION'`).execute()
  ]);

  await appendProvenanceEntry({
    issueKey: 'SYSTEM-RESET',
    actorId,
    actorType: 'HUMAN',
    eventType: 'DEMO_SANDBOX_RESET',
    acTextOrHash: 'Reset portfolio graph, semantic locks, and quorum state for fresh demo run',
    agentRationale: { preservedLedgerChain: true, preservedTwgConnection: true },
    payload: { resetAt: new Date().toISOString() }
  });

  return { ok: true };
}
