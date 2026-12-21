import { ensureSchema } from '../db/migrations.js';
import { appendProvenanceEntry, seedDefaultPolicies } from '../db/ledgerRepository.js';

/**
 * Lifecycle trigger executed on app installation to initialize Forge SQL schema
 * and seed the default FinTech policy pack with a genesis provenance record.
 */
export async function onAppInstalled(event, context) {
  await ensureSchema();
  const policies = await seedDefaultPolicies();

  await appendProvenanceEntry({
    issueKey: 'SYSTEM-GENESIS',
    actorId: context?.installContext || 'forge-installer',
    actorType: 'SYSTEM',
    eventType: 'SYSTEM_INITIALIZED',
    acTextOrHash: 'VeriGate FinTech Control Plane Initialized',
    agentRationale: {
      summary: 'Initialized Forge SQL schema and seeded default PCI-DSS 4.0, SOC 2 CC8.1, and DORA/SOX policies.'
    },
    payload: {
      policyCount: policies.length,
      frameworks: [...new Set(policies.map((p) => p.framework))]
    }
  });
}
