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
 * Authors or updates a custom FinTech policy rule at runtime in Forge SQL.
 */
export async function upsertPolicyRule({
  policyId,
  framework = 'CUSTOM-FINTECH',
  code = 'CTRL-1',
  title,
  severity = 'HIGH',
  ruleType = 'REGEX_CODE_GUARD',
  ruleConfig = {},
  confluencePageId = null,
  confluenceVersion = 1,
  active = true
}) {
  await ensureSchema();
  const normalizedId = String(policyId || '').trim().toUpperCase();
  if (!normalizedId || !title) {
    throw new Error('policyId and title are required');
  }

  const contentHash = sha256Hex({
    policyId: normalizedId,
    framework,
    code,
    ruleType,
    ruleConfig,
    confluencePageId,
    confluenceVersion
  });

  await sql
    .prepare(
      `INSERT INTO policy_rules (
        policy_id, framework, code, title, severity, rule_type,
        rule_config_json, confluence_page_id, confluence_version, content_hash, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        framework = VALUES(framework),
        code = VALUES(code),
        title = VALUES(title),
        severity = VALUES(severity),
        rule_type = VALUES(rule_type),
        rule_config_json = VALUES(rule_config_json),
        confluence_page_id = VALUES(confluence_page_id),
        confluence_version = VALUES(confluence_version),
        content_hash = VALUES(content_hash),
        active = VALUES(active),
        updated_at = CURRENT_TIMESTAMP`
    )
    .bindParams(
      normalizedId,
      framework,
      code,
      title,
      severity,
      ruleType,
      JSON.stringify(ruleConfig),
      confluencePageId ? String(confluencePageId) : null,
      Number(confluenceVersion || 1),
      contentHash,
      active ? 1 : 0
    )
    .execute();

  return listPolicies(true);
}

/**
 * Syncs Confluence ADR version + content_hash onto any policy_rules bound to pageId
 * and seals a POLICY_SYNCED_FROM_CONFLUENCE provenance entry.
 */
export async function syncPoliciesForConfluencePage({
  pageId,
  versionNumber = 1,
  title = '',
  contentHash = null,
  actorId = 'confluence-trigger'
}) {
  await ensureSchema();
  const normalizedPageId = String(pageId || '').replace(/^CONF-/, '').trim();
  if (!normalizedPageId) return { updatedCount: 0, updatedPolicyIds: [] };

  const { rows } = await sql
    .prepare(
      `SELECT policy_id, framework, code, rule_type, rule_config_json, confluence_version
       FROM policy_rules WHERE active = 1 AND confluence_page_id = ?`
    )
    .bindParams(normalizedPageId)
    .execute();

  if (rows.length === 0) {
    return { updatedCount: 0, updatedPolicyIds: [] };
  }

  const updatedPolicyIds = [];
  for (const row of rows) {
    const newVersion = Math.max(Number(versionNumber || 1), Number(row.confluence_version || 1));
    const nextHash = sha256Hex({
      policyId: row.policy_id,
      framework: row.framework,
      code: row.code,
      ruleType: row.rule_type,
      ruleConfig: JSON.parse(row.rule_config_json || '{}'),
      confluencePageId: normalizedPageId,
      confluenceVersion: newVersion,
      pageContentHash: contentHash || ''
    });

    await sql
      .prepare(
        `UPDATE policy_rules
         SET confluence_version = ?, content_hash = ?, updated_at = CURRENT_TIMESTAMP
         WHERE policy_id = ?`
      )
      .bindParams(newVersion, nextHash, row.policy_id)
      .execute();

    updatedPolicyIds.push(row.policy_id);
  }

  await appendProvenanceEntry({
    issueKey: `CONF-${normalizedPageId}`,
    actorId,
    actorType: 'SYSTEM',
    eventType: 'POLICY_SYNCED_FROM_CONFLUENCE',
    acTextOrHash: contentHash || `v${versionNumber}`,
    agentRationale: { pageId: normalizedPageId, title, updatedPolicyIds, versionNumber },
    payload: { updatedCount: updatedPolicyIds.length, updatedPolicyIds }
  });

  return { updatedCount: updatedPolicyIds.length, updatedPolicyIds };
}

/**
 * Appends a tamper-evident SHA-256 hash-chained entry to provenance_ledger
 * using optimistic CAS against ledger_head so concurrent agents cannot fork prev_hash.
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

  const entryId = `vg_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const timestampIso = new Date().toISOString();
  const acHash = /^[a-f0-9]{64}$/i.test(acTextOrHash) ? acTextOrHash : sha256Hex(String(acTextOrHash));
  const policyBundleHash = computePolicyBundleHash(policies);

  // Ensure ledger_head row exists synchronized with provenance_ledger
  const [headLedgerRes, headLockRes] = await Promise.all([
    sql.prepare(`SELECT seq_id, entry_hash FROM provenance_ledger ORDER BY seq_id DESC LIMIT 1`).execute(),
    sql.prepare(`SELECT head_hash, seq_count FROM ledger_head WHERE id = 1`).execute()
  ]);
  const actualTailHash = headLedgerRes.rows.length > 0 ? headLedgerRes.rows[0].entry_hash : GENESIS_HASH;
  const actualMaxSeq = headLedgerRes.rows.length > 0 ? Number(headLedgerRes.rows[0].seq_id || 0) : 0;
  if (headLockRes.rows.length === 0) {
    await sql
      .prepare(`INSERT IGNORE INTO ledger_head (id, head_hash, seq_count) VALUES (1, ?, ?)`)
      .bindParams(actualTailHash, actualMaxSeq)
      .execute();
  }

  let prevHash = actualTailHash;
  let nextSeq = actualMaxSeq + 1;
  let entryHash = '';
  let acquiredSlot = false;

  for (let attempt = 0; attempt < 6; attempt++) {
    const curHeadRes = await sql.prepare(`SELECT head_hash, seq_count FROM ledger_head WHERE id = 1`).execute();
    prevHash = curHeadRes.rows.length > 0 ? curHeadRes.rows[0].head_hash : actualTailHash;
    const curSeq = curHeadRes.rows.length > 0 ? Number(curHeadRes.rows[0].seq_count || 0) : actualMaxSeq;
    nextSeq = curSeq + 1;

    entryHash = computeLedgerEntryHash({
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

    const casRes = await sql
      .prepare(
        `UPDATE ledger_head
         SET head_hash = ?, seq_count = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = 1 AND head_hash = ? AND seq_count = ?`
      )
      .bindParams(entryHash, nextSeq, prevHash, curSeq)
      .execute();

    if (typeof casRes?.rows?.affectedRows !== 'number' || casRes.rows.affectedRows === 1) {
      acquiredSlot = true;
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
  }

  if (!acquiredSlot) {
    throw new Error('Concurrent provenance ledger CAS contention exceeded retry budget');
  }

  await sql
    .prepare(
      `INSERT INTO provenance_ledger (
        seq_id, entry_id, issue_key, actor_id, actor_type, event_type,
        ac_hash, policy_bundle_hash, agent_rationale_json, payload_json,
        prev_hash, entry_hash, timestamp_iso
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bindParams(
      nextSeq,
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
 * Returns all ledger rows in ascending chronological order for chain/Merkle inspection.
 */
export async function getAllLedgerRowsOrdered() {
  await ensureSchema();
  const { rows } = await sql
    .prepare(
      `SELECT seq_id, entry_id, issue_key, actor_id, actor_type, event_type, ac_hash, policy_bundle_hash, agent_rationale_json, payload_json, prev_hash, entry_hash, timestamp_iso
       FROM provenance_ledger ORDER BY seq_id ASC`
    )
    .execute();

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
