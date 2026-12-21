import Resolver from '@forge/resolver';
import { ensureSchema } from '../db/migrations.js';
import {
  appendProvenanceEntry,
  getLedgerEntries,
  listPolicies,
  seedDefaultPolicies,
  verifyStoredLedgerIntegrity
} from '../db/ledgerRepository.js';
import {
  analyzePortfolioGovernance,
  propagateUpstreamMutation,
  upsertArtifactNode,
  upsertDependencyEdge
} from '../db/graphRepository.js';

const resolver = new Resolver();

resolver.define('getLedgerStatus', async () => {
  await ensureSchema();
  let policies = await listPolicies(true);
  if (policies.length === 0) {
    policies = await seedDefaultPolicies();
  }
  const [integrity, entries, portfolio] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 20 }),
    analyzePortfolioGovernance({ actorId: 'ui-load' })
  ]);

  return {
    policies,
    integrity,
    entries,
    portfolio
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
    agentRationale: { note: summary },
    payload: { source: 'global-control-plane' }
  });

  const [integrity, entries] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 20 })
  ]);

  return { entry, integrity, entries };
});

resolver.define('seedSamplePortfolioGraph', async (req) => {
  const accountId = req.context?.accountId || 'system';
  await seedDefaultPolicies();

  await Promise.all([
    upsertArtifactNode({
      nodeKey: 'ADR-PCI-14',
      nodeType: 'CONFLUENCE_POLICY',
      title: 'PCI-DSS 4.0 Tokenization & Logging Standard',
      versionTag: 'v4',
      complianceStatus: 'ACCEPTED',
      metadata: { adrStatus: 'ACCEPTED' }
    }),
    upsertArtifactNode({
      nodeKey: 'ADR-SETTLE-09',
      nodeType: 'CONFLUENCE_ADR',
      title: 'Idempotent Ledger Settlement Contract',
      versionTag: 'v2',
      complianceStatus: 'ACCEPTED',
      metadata: { adrStatus: 'ACCEPTED' }
    }),
    upsertArtifactNode({
      nodeKey: 'SVC-PAYMENTS',
      nodeType: 'SERVICE_MODULE',
      title: 'payments-settlement-api',
      complianceStatus: 'ACTIVE'
    }),
    upsertArtifactNode({
      nodeKey: 'SVC-KYC',
      nodeType: 'SERVICE_MODULE',
      title: 'kyc-verification-service',
      complianceStatus: 'ACTIVE'
    }),
    upsertArtifactNode({
      nodeKey: 'PAY-101',
      nodeType: 'JIRA_ISSUE',
      title: 'Implement instant ACH settlement retry',
      serviceDomain: 'payments',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['payments', 'settlement'],
        authorId: 'dev-alice',
        acClauses: [
          { id: 'AC-1', text: 'Enforce idempotency key on retry requests', checked: true },
          { id: 'AC-2', text: 'Mask PAN/routingNumber in audit logs', checked: true }
        ],
        quorumState: { authorId: 'dev-alice', reviewerId: 'sec-bob', decision: 'APPROVED' },
        changeManifest: {
          modifiedFiles: ['/payments/settle.ts'],
          addedPackages: ['zod'],
          maskingVerified: true,
          hasIdempotencyProof: true,
          hasTestEvidence: true,
          rationale: 'Added Redis-backed idempotency key check per ADR-SETTLE-09'
        }
      }
    }),
    upsertArtifactNode({
      nodeKey: 'PAY-102',
      nodeType: 'JIRA_ISSUE',
      title: 'Add webhook replay queue for settlement',
      serviceDomain: 'payments',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['payments'],
        authorId: 'dev-alice',
        acClauses: [{ id: 'AC-1', text: 'Replay failed webhooks safely', checked: false }],
        quorumState: { authorId: 'dev-alice', reviewerId: null, decision: 'PENDING' },
        changeManifest: {
          modifiedFiles: ['/payments/webhook.ts'],
          addedPackages: ['crypto-js'],
          logStatements: ['logger.info("cardNumber=" + payload.pan)'],
          hasTestEvidence: false
        }
      }
    }),
    upsertArtifactNode({
      nodeKey: 'KYC-201',
      nodeType: 'JIRA_ISSUE',
      title: 'Upgrade KYC sanctions screening threshold',
      serviceDomain: 'kyc',
      complianceStatus: 'PENDING',
      metadata: {
        labels: ['compliance', 'kyc'],
        authorId: 'dev-carol',
        acClauses: [
          { id: 'AC-1', text: 'Validate sanctions list checksum before load', checked: true },
          { id: 'AC-2', text: 'Emit signed audit log', checked: true }
        ],
        quorumState: { authorId: 'dev-carol', reviewerId: 'sec-bob', decision: 'APPROVED' },
        changeManifest: {
          modifiedFiles: ['/kyc/screen.ts'],
          addedPackages: [],
          maskingVerified: true,
          hasTestEvidence: true,
          rationale: 'Updated OFAC threshold ruleset'
        }
      }
    })
  ]);

  await Promise.all([
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 }),
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'ADR-SETTLE-09', edgeType: 'GOVERNED_BY', weight: 25 }),
    upsertDependencyEdge({ sourceKey: 'PAY-101', targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'PAY-101', edgeType: 'BLOCKS', weight: 25 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'ADR-PCI-14', edgeType: 'GOVERNED_BY', weight: 30 }),
    upsertDependencyEdge({ sourceKey: 'PAY-102', targetKey: 'SVC-PAYMENTS', edgeType: 'MODIFIES_SERVICE', weight: 20 }),
    upsertDependencyEdge({ sourceKey: 'KYC-201', targetKey: 'SVC-KYC', edgeType: 'MODIFIES_SERVICE', weight: 20 })
  ]);

  const portfolio = await analyzePortfolioGovernance({ actorId: accountId });
  const [integrity, entries] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 20 })
  ]);

  return { portfolio, integrity, entries };
});

resolver.define('simulatePolicyDrift', async (req) => {
  const accountId = req.context?.accountId || 'system';
  const changedNodeKey = req.payload?.nodeKey || 'ADR-PCI-14';
  const drift = await propagateUpstreamMutation({
    changedNodeKey,
    actorId: accountId,
    reason: `Simulated Confluence revision update on ${changedNodeKey}`
  });
  const portfolio = await analyzePortfolioGovernance({ actorId: accountId });
  const [integrity, entries] = await Promise.all([
    verifyStoredLedgerIntegrity(),
    getLedgerEntries({ limit: 20 })
  ]);

  return { drift, portfolio, integrity, entries };
});

export const handler = resolver.getDefinitions();
