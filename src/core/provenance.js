import { createHash } from 'node:crypto';

/**
 * Genesis anchor hash for the first entry in a VeriGate provenance ledger chain.
 */
export const GENESIS_HASH = '0'.repeat(64);

/**
 * Deterministically serializes any JSON-compatible value with sorted object keys
 * so SHA-256 digests remain invariant regardless of runtime property insertion order.
 */
export function canonicalize(value) {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  const pairs = keys.map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`);
  return `{${pairs.join(',')}}`;
}

/**
 * Computes a lowercase hex SHA-256 digest over a string or serializable object.
 */
export function sha256Hex(input) {
  const normalized = typeof input === 'string' ? input : canonicalize(input);
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/**
 * Computes a deterministic digest over active FinTech policy definitions
 * so any silent policy mutation changes the policy bundle hash immediately.
 */
export function computePolicyBundleHash(policies = []) {
  const normalized = [...policies]
    .map((p) => ({
      policyId: p.policyId ?? p.policy_id,
      framework: p.framework,
      code: p.code,
      severity: p.severity,
      ruleType: p.ruleType ?? p.rule_type,
      ruleConfig: p.ruleConfig ?? (typeof p.rule_config_json === 'string' ? JSON.parse(p.rule_config_json) : p.rule_config_json),
      confluencePageId: p.confluencePageId ?? p.confluence_page_id ?? null,
      confluenceVersion: p.confluenceVersion ?? p.confluence_version ?? 1,
      contentHash: p.contentHash ?? p.content_hash ?? null
    }))
    .sort((a, b) => String(a.policyId).localeCompare(String(b.policyId)));

  return sha256Hex(normalized);
}

/**
 * Computes the SHA-256 hash of a single provenance ledger entry linked to prevHash.
 */
export function computeLedgerEntryHash({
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
}) {
  return sha256Hex({
    entryId,
    issueKey,
    actorId,
    actorType,
    eventType,
    acHash,
    policyBundleHash,
    rationaleHash: sha256Hex(agentRationale ?? {}),
    payloadHash: sha256Hex(payload ?? {}),
    prevHash: prevHash || GENESIS_HASH,
    timestampIso
  });
}

function parseMaybeJson(val) {
  if (val === null || val === undefined) return {};
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return { raw: String(val) };
  }
}

/**
 * Verifies an ordered sequence of provenance ledger rows (oldest -> newest).
 * Detects both broken previous-hash links and any post-hoc content tampering.
 */
export function verifyProvenanceChain(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      valid: true,
      checkedCount: 0,
      headHash: GENESIS_HASH,
      brokenAtEntryId: null,
      reason: 'Ledger is empty (at genesis state).'
    };
  }

  let expectedPrevHash = GENESIS_HASH;

  for (const row of entries) {
    const entryId = row.entryId ?? row.entry_id;
    const prevHash = row.prevHash ?? row.prev_hash;
    const storedEntryHash = row.entryHash ?? row.entry_hash;

    if (prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: entries.indexOf(row),
        headHash: expectedPrevHash,
        brokenAtEntryId: entryId,
        reason: `Broken chain link at ${entryId}: expected prev_hash=${expectedPrevHash}, found ${prevHash}`
      };
    }

    const recomputed = computeLedgerEntryHash({
      entryId,
      issueKey: row.issueKey ?? row.issue_key,
      actorId: row.actorId ?? row.actor_id,
      actorType: row.actorType ?? row.actor_type,
      eventType: row.eventType ?? row.event_type,
      acHash: row.acHash ?? row.ac_hash,
      policyBundleHash: row.policyBundleHash ?? row.policy_bundle_hash,
      agentRationale: parseMaybeJson(row.agentRationale ?? row.agent_rationale_json),
      payload: parseMaybeJson(row.payload ?? row.payload_json),
      prevHash,
      timestampIso: row.timestampIso ?? row.timestamp_iso
    });

    if (recomputed !== storedEntryHash) {
      return {
        valid: false,
        checkedCount: entries.indexOf(row),
        headHash: expectedPrevHash,
        brokenAtEntryId: entryId,
        reason: `Tampered payload/metadata detected at ${entryId}: hash mismatch`
      };
    }

    expectedPrevHash = storedEntryHash;
  }

  return {
    valid: true,
    checkedCount: entries.length,
    headHash: expectedPrevHash,
    brokenAtEntryId: null,
    reason: `Verified ${entries.length} hash-chained ledger entries.`
  };
}

/**
 * Builds a deterministic binary SHA-256 Merkle root over an array of hex hashes.
 * Duplicates odd trailing nodes at each level (standard Merkle tree construction).
 */
export function buildMerkleRoot(hashes = []) {
  if (!Array.isArray(hashes) || hashes.length === 0) {
    return GENESIS_HASH;
  }

  let level = hashes.map((h) => String(h));
  while (level.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      nextLevel.push(sha256Hex(`${left}:${right}`));
    }
    level = nextLevel;
  }

  return level[0];
}

/**
 * Generates an inclusion proof for leaf at targetIndex against buildMerkleRoot(hashes).
 */
export function computeMerkleProof(hashes = [], targetIndex = 0) {
  if (!Array.isArray(hashes) || targetIndex < 0 || targetIndex >= hashes.length) {
    return [];
  }

  const proof = [];
  let level = hashes.map((h) => String(h));
  let idx = targetIndex;

  while (level.length > 1) {
    const isRightNode = idx % 2 === 1;
    const siblingIdx = isRightNode ? idx - 1 : idx + 1;
    const siblingHash = siblingIdx < level.length ? level[siblingIdx] : level[idx];

    proof.push({
      position: isRightNode ? 'left' : 'right',
      hash: siblingHash
    });

    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      nextLevel.push(sha256Hex(`${left}:${right}`));
    }
    level = nextLevel;
    idx = Math.floor(idx / 2);
  }

  return proof;
}

/**
 * Verifies a Merkle inclusion proof against an expected Merkle root.
 */
export function verifyMerkleProof(leafHash, proof = [], expectedRoot) {
  let current = String(leafHash);
  for (const step of proof) {
    current =
      step.position === 'left'
        ? sha256Hex(`${step.hash}:${current}`)
        : sha256Hex(`${current}:${step.hash}`);
  }
  return current === expectedRoot;
}
