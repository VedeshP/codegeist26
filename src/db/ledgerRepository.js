import { randomUUID } from 'node:crypto';
import { sql } from '@forge/sql';
import { ensureSchema } from './migrations.js';
import { DEFAULT_FINTECH_POLICIES } from './fintechPolicies.js';
import {
  GENESIS_HASH,
  buildMerkleRoot,
  computeLedgerEntryHash,
  computePolicyBundleHash,
  sha256Hex,
  verifyProvenanceChain
} from '../core/provenance.js';

/**
 * Idempotently seeds VeriGate's default FinTech policy pack (PCI-DSS 4.0, SOC 2 CC8.1, DORA/SOX).
 */
export async function seedDefaultPolicies() {
  await ensureSchema();

  for (const p of DEFAULT_FINTECH_POLICIES) {
    await sql
      .prepare(
        `INSERT INTO policy_rules (
          policy_id, framework, code, title, severity, rule_type,
          rule_config_json, confluence_page_id, confluence_version, content_hash, active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE
          framework = VALUES(framework),
          code = VALUES(code),
          title = VALUES(title),
          severity = VALUES(severity),
          rule_type = VALUES(rule_type),
          rule_config_json = VALUES(rule_config_json),
          content_hash = VALUES(content_hash),
          active = 1`
      )
      .bindParams(
        p.policyId,
        p.framework,
        p.code,
        p.title,
        p.severity,
        p.ruleType,
        JSON.stringify(p.ruleConfig),
        p.confluencePageId,
        p.confluenceVersion,
        p.contentHash
      )
      .execute();
  }

  return listPolicies(true);
}

/**
 * Lists FinTech policies stored in Forge SQL.
 */
export async function listPolicies(activeOnly = true) {
  await ensureSchema();
  const query = activeOnly
    ? `SELECT policy_id, framework, code, title, severity, rule_type, rule_config_json, confluence_page_id, confluence_version, content_hash, active
       FROM policy_rules WHERE active = 1 ORDER BY framework, policy_id`
    : `SELECT policy_id, framework, code, title, severity, rule_type, rule_config_json, confluence_page_id, confluence_version, content_hash, active
       FROM policy_rules ORDER BY framework, policy_id`;

  const { rows } = await sql.prepare(query).execute();
  return rows.map((row) => ({
    policyId: row.policy_id,
    framework: row.framework,
    code: row.code,
    title: row.title,
    severity: row.severity,
    ruleType: row.rule_type,
    ruleConfig: JSON.parse(row.rule_config_json),
    confluencePageId: row.confluence_page_id,
    confluenceVersion: Number(row.confluence_version),
    contentHash: row.content_hash,
    active: Boolean(row.active)
  }));
}

/**
 * Appends a tamper-evident SHA-256 hash-chained entry to provenance_ledger.
 */
export async function appendProvenanceEntry({
  issueKey,
  actorId,
  actorType = 'SYSTEM',
  eventType,
  acTextOrHash = '',
  agentRationale = {},
  payload = {}
}) {
  await ensureSchema();

  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
  }

  const headRes = await sql
    .prepare(`SELECT entry_hash FROM provenance_ledger ORDER BY seq_id DESC LIMIT 1`)
    .execute();

  const prevHash = headRes.rows.length > 0 ? headRes.rows[0].entry_hash : GENESIS_HASH;
  const entryId = `vg_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const timestampIso = new Date().toISOString();
  const acHash = /^[a-f0-9]{64}$/i.test(acTextOrHash) ? acTextOrHash : sha256Hex(String(acTextOrHash));
  const policyBundleHash = computePolicyBundleHash(policies);

  const entryHash = computeLedgerEntryHash({
    entryId,
    issueKey,
    actorId,
    actorType,
    eventType,
    acHash,
    policyBundleHash,
    agentRationale,
    payload,
    prevHash,
    timestampIso
  });

  await sql
    .prepare(
      `INSERT INTO provenance_ledger (
        entry_id, issue_key, actor_id, actor_type, event_type,
        ac_hash, policy_bundle_hash, agent_rationale_json, payload_json,
        prev_hash, entry_hash, timestamp_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bindParams(
      entryId,
      issueKey,
      actorId,
      actorType,
      eventType,
      acHash,
      policyBundleHash,
      JSON.stringify(agentRationale),
      JSON.stringify(payload),
      prevHash,
      entryHash,
      timestampIso
    )
    .execute();

  return {
    entryId,
    issueKey,
    actorId,
    actorType,
    eventType,
    acHash,
    policyBundleHash,
    agentRationale,
    payload,
    prevHash,
    entryHash,
    timestampIso
  };
}

/**
 * Fetches provenance ledger entries (newest first for UI, or scoped to an issueKey).
 */
export async function getLedgerEntries({ issueKey = null, limit = 50 } = {}) {
  await ensureSchema();
  const safeLimit = Math.max(1, Math.min(200, Math.trunc(Number(limit)) || 50));

  // TiDB/Forge SQL prepared statements reject bound parameters in LIMIT ? (ER_WRONG_ARGUMENTS).
  const query = issueKey
    ? `SELECT seq_id, entry_id, issue_key, actor_id, actor_type, event_type, ac_hash, policy_bundle_hash, agent_rationale_json, payload_json, prev_hash, entry_hash, timestamp_iso
       FROM provenance_ledger WHERE issue_key = ? ORDER BY seq_id DESC LIMIT ${safeLimit}`
    : `SELECT seq_id, entry_id, issue_key, actor_id, actor_type, event_type, ac_hash, policy_bundle_hash, agent_rationale_json, payload_json, prev_hash, entry_hash, timestamp_iso
       FROM provenance_ledger ORDER BY seq_id DESC LIMIT ${safeLimit}`;

  const stmt = issueKey ? sql.prepare(query).bindParams(issueKey) : sql.prepare(query);

  const { rows } = await stmt.execute();
  return rows.map((row) => ({
    seqId: Number(row.seq_id),
    entryId: row.entry_id,
    issueKey: row.issue_key,
    actorId: row.actor_id,
    actorType: row.actor_type,
    eventType: row.event_type,
    acHash: row.ac_hash,
    policyBundleHash: row.policy_bundle_hash,
    agentRationale: JSON.parse(row.agent_rationale_json),
    payload: JSON.parse(row.payload_json),
    prevHash: row.prev_hash,
    entryHash: row.entry_hash,
    timestampIso: row.timestamp_iso
  }));
}

/**
 * Verifies the entire stored provenance chain from genesis and returns its Merkle root.
 */
export async function verifyStoredLedgerIntegrity() {
  await ensureSchema();

  const { rows } = await sql
    .prepare(
      `SELECT seq_id, entry_id, issue_key, actor_id, actor_type, event_type, ac_hash, policy_bundle_hash, agent_rationale_json, payload_json, prev_hash, entry_hash, timestamp_iso
       FROM provenance_ledger ORDER BY seq_id ASC`
    )
    .execute();

  const verification = verifyProvenanceChain(rows);
  const merkleRoot = buildMerkleRoot(rows.map((r) => r.entry_hash));

  return {
    ...verification,
    merkleRoot,
    totalEntries: rows.length
  };
}
