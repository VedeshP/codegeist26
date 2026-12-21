import { sha256Hex } from '../core/provenance.js';

/**
 * Curated FinTech-only regulatory and engineering policy pack.
 * Focused strictly on PCI-DSS 4.0, SOC 2 CC8.1, and DORA / SOX ITGC controls.
 */
export const DEFAULT_FINTECH_POLICIES = [
  {
    policyId: 'PCI-4.0-LOG',
    framework: 'PCI-DSS-4.0',
    code: 'Req 3.5 / 6.2',
    title: 'Zero PAN, CVV & Cardholder PII Logging in Payment Services',
    severity: 'CRITICAL',
    ruleType: 'PII_LOG_GUARD',
    ruleConfig: {
      forbiddenPatterns: ['cardNumber', 'pan', 'cvv', 'trackData', 'ssn', 'taxId', 'routingNumber'],
      protectedPaths: ['/payments/', '/checkout/', '/ledger/', '/card-vault/'],
      requireMaskingProof: true
    },
    confluencePageId: null,
    confluenceVersion: 1
  },
  {
    policyId: 'PCI-4.0-DEP',
    framework: 'PCI-DSS-4.0',
    code: 'Req 6.3.2',
    title: 'Approved Payment & Cryptography Dependencies Only',
    severity: 'HIGH',
    ruleType: 'DEPENDENCY_BAN',
    ruleConfig: {
      blockedPackages: ['crypto-js', 'request', 'node-serialize', 'eval-vm'],
      requireSecurityAdrApproval: true
    },
    confluencePageId: null,
    confluenceVersion: 1
  },
  {
    policyId: 'PCI-4.0-IDEM',
    framework: 'PCI-DSS-4.0',
    code: 'Req 6.2.4',
    title: 'Mandatory Idempotency Keys & Atomic Ledger Writes',
    severity: 'CRITICAL',
    ruleType: 'IDEMPOTENCY_REQUIRED',
    ruleConfig: {
      requiredKeywords: ['idempotency', 'atomic', 'transaction', 'rollback'],
      appliesToLabels: ['payments', 'ledger', 'settlement', 'refund']
    },
    confluencePageId: null,
    confluenceVersion: 1
  },
  {
    policyId: 'SOC2-CC8.1-4EYES',
    framework: 'SOC2-CC8.1',
    code: 'CC8.1',
    title: 'Separation of Duties (4-Eyes Quorum: Author != Approver)',
    severity: 'CRITICAL',
    ruleType: 'FOUR_EYES_REQUIRED',
    ruleConfig: {
      requireDistinctReviewer: true,
      requireTestEvidence: true,
      minApprovals: 1
    },
    confluencePageId: null,
    confluenceVersion: 1
  },
  {
    policyId: 'DORA-SOX-FREEZE',
    framework: 'DORA-SOX',
    code: 'Art. 9 / ITGC',
    title: 'Hold High-Impact FinTech Releases During Active Incidents or Change Freeze',
    severity: 'HIGH',
    ruleType: 'CHANGE_FREEZE_GUARD',
    ruleConfig: {
      blockOnOpenSev1Incident: true,
      blockDuringFreezeWindow: true,
      maxAllowedPropagationScore: 75
    },
    confluencePageId: null,
    confluenceVersion: 1
  }
].map((policy) => ({
  ...policy,
  contentHash: sha256Hex({
    policyId: policy.policyId,
    framework: policy.framework,
    code: policy.code,
    ruleType: policy.ruleType,
    ruleConfig: policy.ruleConfig
  })
}));
