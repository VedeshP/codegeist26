export function buildDynamicPolicyContext({
  issueKey,
  policies = [],
  activeLocks = [],
  acClauses = [],
  linkedIssues = [],
  twgUserWorkItems = [],
  impactScore = 0
}) {
  const relevantLocks = activeLocks.filter(
    (l) => l.issueKey === issueKey || l.resourceKey === issueKey || l.resourceKey.startsWith('SVC-')
  );

  return {
    issueKey,
    compiledAt: new Date().toISOString(),
    activePolicyCount: policies.length,
    dynamicChecklist: policies.map((p) => ({
      policyId: p.policyId,
      framework: p.framework,
      severity: p.severity,
      requirement: p.title,
      ruleType: p.ruleType
    })),
    acceptanceCriteria: acClauses,
    activeSemanticLocks: relevantLocks,
    teamworkGraphContext: {
      linkedIssuesCount: linkedIssues.length,
      linkedIssues,
      userAssignedItemsCount: twgUserWorkItems.length
    },
    downstreamImpactScore: impactScore,
    recommendedNextStep:
      relevantLocks.length > 0
        ? 'Check active semantic locks via vg-acquire-lock before modifying shared payment/policy modules.'
        : 'Call vg-acquire-lock before editing, then vg-submit-rationale-gate with test/idempotency evidence.'
  };
}
