import { graph } from '@forge/teamwork-graph';
import { sql } from '@forge/sql';
import { ensureSchema } from '../db/migrations.js';

const CONNECTION_STORE_KEY = 'SYSTEM-TWG-CONNECTION';

/**
 * Handles graph:connector connection lifecycle events (created, updated, deleted)
 * and persists the active connectionId in Forge SQL so verification runs can sync into Teamwork Graph.
 */
export async function onConnectionChange(event) {
  await ensureSchema();
  const connectionId = event?.connectionId || event?.payload?.connectionId;
  const eventType = event?.eventType || event?.payload?.eventType || 'UPDATED';

  if (!connectionId) return { ok: true };

  if (String(eventType).toUpperCase().includes('DELETE')) {
    await sql
      .prepare(`DELETE FROM artifact_nodes WHERE node_key = ?`)
      .bindParams(CONNECTION_STORE_KEY)
      .execute();
    return { ok: true, disconnected: true };
  }

  await sql
    .prepare(
      `INSERT INTO artifact_nodes (
        node_key, node_type, title, version_tag, content_hash, compliance_status, metadata_json
      ) VALUES (?, 'TWG_CONNECTION', 'Teamwork Graph Connector', 'v1', ?, 'ACTIVE', ?)
      ON DUPLICATE KEY UPDATE
        compliance_status = 'ACTIVE',
        metadata_json = VALUES(metadata_json),
        updated_at = CURRENT_TIMESTAMP`
    )
    .bindParams(
      CONNECTION_STORE_KEY,
      connectionId.slice(0, 64),
      JSON.stringify({ connectionId, updatedAt: new Date().toISOString() })
    )
    .execute();

  return { ok: true, connectionId };
}

/**
 * Pushes a VeriGate verification evidence document into Atlassian's Teamwork Graph
 * via @forge/teamwork-graph when a connector connection is configured on the site.
 */
export async function syncVerificationToTeamworkGraph({
  issueKey,
  gateResult,
  merkleRoot,
  siteBaseUrl = 'https://atlassian.net'
}) {
  try {
    await ensureSchema();
    const { rows } = await sql
      .prepare(`SELECT metadata_json FROM artifact_nodes WHERE node_key = ?`)
      .bindParams(CONNECTION_STORE_KEY)
      .execute();

    if (rows.length === 0) {
      return { synced: false, reason: 'No active Teamwork Graph connection configured yet.' };
    }

    const meta = JSON.parse(rows[0].metadata_json || '{}');
    if (!meta.connectionId) {
      return { synced: false, reason: 'Missing connectionId.' };
    }

    const summaryText = [
      `VeriGate FinTech Gate: ${gateResult.decision}`,
      `Confidence: ${gateResult.confidenceScore}/100 | Context Score: ${gateResult.contextQualityScore}/100`,
      `Merkle Root: ${merkleRoot}`,
      ...(gateResult.violations || []).map((v) => `[${v.framework}] ${v.policyId}: ${v.reason}`)
    ].join('\n');

    const response = await graph.setObjects({
      connectionId: meta.connectionId,
      objects: [
        {
          schemaVersion: '2.0',
          id: `verigate-gate-${issueKey}`,
          updateSequenceNumber: Date.now(),
          displayName: `VeriGate Audit: ${issueKey} (${gateResult.decision})`,
          url: `${siteBaseUrl}/browse/${issueKey}`,
          lastUpdatedAt: new Date().toISOString(),
          permissions: [
            {
              accessControls: [{ principals: [{ type: 'EVERYONE' }] }]
            }
          ],
          'atlassian:document': {
            type: { category: 'DOCUMENT' },
            content: {
              mimeType: 'text/plain',
              text: summaryText
            },
            labels: ['verigate', 'fintech-compliance', gateResult.decision.toLowerCase()]
          }
        }
      ]
    });

    return { synced: Boolean(response?.success), response };
  } catch (err) {
    return { synced: false, reason: err?.message || 'Teamwork Graph sync skipped' };
  }
}
