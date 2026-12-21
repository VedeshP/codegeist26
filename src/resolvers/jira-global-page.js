import Resolver from '@forge/resolver';
import { ensureSchema } from '../db/migrations.js';
import {
  appendProvenanceEntry,
  getLedgerEntries,
  listPolicies,
  seedDefaultPolicies,
  verifyStoredLedgerIntegrity
} from '../db/ledgerRepository.js';

const resolver = new Resolver();

resolver.define('getLedgerStatus', async () => {
  await ensureSchema();
  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
  }
  const [integrity, entries] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 20 })
  ]);

  return {
    policies,
    integrity,
    entries
  };
});

resolver.define('recordAuditCheck', async (req) => {
  const accountId = req.context?.accountId || 'unknown-user';
  const issueKey = req.payload?.issueKey || 'PAY-101';
  const summary = req.payload?.summary || 'Manual FinTech provenance checkpoint';

  const entry = await appendProvenanceEntry({
    issueKey,
    actorId: accountId,
    actorType: 'HUMAN',
    eventType: 'MANUAL_CHECKPOINT',
    acTextOrHash: summary,
    agentRationale: {
      note: summary
    },
    payload: {
      source: 'global-control-plane'
    }
  });

  const integrity = await verifyStoredLedgerIntegrity();
  const entries = await getLedgerEntries({ limit: 20 });

  return {
    entry,
    integrity,
    entries
  };
});

export const handler = resolver.getDefinitions();
