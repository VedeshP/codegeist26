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
