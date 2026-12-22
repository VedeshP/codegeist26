import { migrationRunner } from '@forge/sql';

/**
 * Single-statement, idempotent DDL migrations for VeriGate's Forge SQL (TiDB/MySQL) database.
 * Note: Forge SQL prohibits foreign keys and multi-statement queries per enqueue call.
 */
const MIGRATIONS = [
  {
    name: 'v001_create_policy_rules',
    sql: `CREATE TABLE IF NOT EXISTS policy_rules (
      policy_id VARCHAR(64) PRIMARY KEY,
      framework VARCHAR(32) NOT NULL,
      code VARCHAR(32) NOT NULL,
      title VARCHAR(255) NOT NULL,
      severity VARCHAR(16) NOT NULL,
      rule_type VARCHAR(64) NOT NULL,
      rule_config_json TEXT NOT NULL,
      confluence_page_id VARCHAR(64) NULL,
      confluence_version INT NOT NULL DEFAULT 1,
      content_hash VARCHAR(64) NOT NULL,
      active TINYINT NOT NULL DEFAULT 1,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  },
  {
    name: 'v002_create_artifact_nodes',
    sql: `CREATE TABLE IF NOT EXISTS artifact_nodes (
      node_key VARCHAR(128) PRIMARY KEY,
      node_type VARCHAR(32) NOT NULL,
      title VARCHAR(255) NOT NULL,
      service_domain VARCHAR(64) NULL,
      version_tag VARCHAR(64) NOT NULL,
      content_hash VARCHAR(64) NOT NULL,
      context_quality_score INT NOT NULL DEFAULT 0,
      compliance_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
      metadata_json TEXT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  },
  {
    name: 'v003_create_dependency_edges',
    sql: `CREATE TABLE IF NOT EXISTS dependency_edges (
      edge_id VARCHAR(128) PRIMARY KEY,
      source_key VARCHAR(128) NOT NULL,
      target_key VARCHAR(128) NOT NULL,
      edge_type VARCHAR(32) NOT NULL,
      weight INT NOT NULL DEFAULT 10,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_dep_source (source_key),
      INDEX idx_dep_target (target_key)
    )`
  },
  {
    name: 'v004_create_provenance_ledger',
    sql: `CREATE TABLE IF NOT EXISTS provenance_ledger (
      seq_id BIGINT AUTO_INCREMENT PRIMARY KEY,
      entry_id VARCHAR(64) NOT NULL UNIQUE,
      issue_key VARCHAR(64) NOT NULL,
      actor_id VARCHAR(128) NOT NULL,
      actor_type VARCHAR(16) NOT NULL,
      event_type VARCHAR(64) NOT NULL,
      ac_hash VARCHAR(64) NOT NULL,
      policy_bundle_hash VARCHAR(64) NOT NULL,
      agent_rationale_json TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      prev_hash VARCHAR(64) NOT NULL,
      entry_hash VARCHAR(64) NOT NULL,
      timestamp_iso VARCHAR(40) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ledger_issue (issue_key, seq_id)
    )`
  },
  {
    name: 'v005_create_semantic_locks',
    sql: `CREATE TABLE IF NOT EXISTS semantic_locks (
      resource_key VARCHAR(128) PRIMARY KEY,
      holder_id VARCHAR(128) NOT NULL,
      holder_type VARCHAR(16) NOT NULL,
      issue_key VARCHAR(64) NOT NULL,
      lock_mode VARCHAR(24) NOT NULL,
      fencing_token BIGINT NOT NULL,
      context_digest VARCHAR(64) NOT NULL,
      expires_at_ms BIGINT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_locks_issue (issue_key)
    )`
  },
  {
    name: 'v006_create_quorum_approvals',
    sql: `CREATE TABLE IF NOT EXISTS quorum_approvals (
      approval_id VARCHAR(128) PRIMARY KEY,
      issue_key VARCHAR(64) NOT NULL,
      author_id VARCHAR(128) NOT NULL,
      reviewer_id VARCHAR(128) NULL,
      artifact_version VARCHAR(64) NOT NULL,
      etag VARCHAR(64) NOT NULL,
      decision VARCHAR(24) NOT NULL,
      notes TEXT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_quorum_issue (issue_key)
    )`
  },
  {
    name: 'v007_create_release_waves',
    sql: `CREATE TABLE IF NOT EXISTS release_waves (
      wave_run_id VARCHAR(64) PRIMARY KEY,
      merkle_root VARCHAR(64) NOT NULL,
      schedule_json TEXT NOT NULL,
      created_by VARCHAR(128) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  },
  {
    name: 'v008_create_ledger_head',
    sql: `CREATE TABLE IF NOT EXISTS ledger_head (
      id INT PRIMARY KEY,
      head_hash VARCHAR(64) NOT NULL,
      seq_count BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  }
];

let pendingMigrationPromise = null;

/**
 * Runs Forge SQL schema migrations once per cold start with retry protection.
 */
export async function ensureSchema() {
  if (pendingMigrationPromise) {
    return pendingMigrationPromise;
  }

  pendingMigrationPromise = (async () => {
    for (const migration of MIGRATIONS) {
      migrationRunner.enqueue(migration.name, migration.sql);
    }

    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await migrationRunner.run();
      } catch (err) {
        lastErr = err;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
    throw lastErr;
  })().catch((err) => {
    pendingMigrationPromise = null;
    throw err;
  });

  return pendingMigrationPromise;
}
