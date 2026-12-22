/**
 * VeriGate Pure Graph, Policy Evaluation, Bottleneck & Wave Scheduling Algorithms.
 * Runs deterministically with zero external side effects for both unit tests and Forge runtime.
 */

const DEFAULT_NODE_WEIGHT = {
  CONFLUENCE_POLICY: 30,
  CONFLUENCE_ADR: 25,
  JSM_INCIDENT: 35,
  SERVICE_MODULE: 20,
  JIRA_ISSUE: 15
};

/**
 * Algorithm 1A: Incremental Reverse-BFS Drift & Impact Propagation.
 * When an upstream policy/ADR/incident node mutates or raises an alert, walks reverse
 * dependency edges (source -> target means source depends on target) to identify
 * the exact affected downstream subset without scanning unrelated nodes.
 */
export function propagateContextDrift({ nodes = [], edges = [], changedNodeKey, decay = 0.75 }) {
  const nodeMap = new Map(nodes.map((n) => [n.nodeKey, n]));
  if (!nodeMap.has(changedNodeKey)) {
    return { changedNodeKey, impactedNodes: [], totalImpacted: 0 };
  }

  // Build reverse adjacency: target -> [{ dependentKey, edgeType, weight }]
  const reverseAdj = new Map();
  for (const edge of edges) {
    if (!reverseAdj.has(edge.targetKey)) {
      reverseAdj.set(edge.targetKey, []);
    }
    reverseAdj.get(edge.targetKey).push({
      dependentKey: edge.sourceKey,
      edgeType: edge.edgeType,
      weight: Number(edge.weight || 10)
    });
  }

  const visited = new Map(); // nodeKey -> { hopDistance, path, propagationScore }
  const queue = [{ nodeKey: changedNodeKey, hop: 0, path: [changedNodeKey] }];
  visited.set(changedNodeKey, { hop: 0, path: [changedNodeKey], score: 100 });

  while (queue.length > 0) {
    const current = queue.shift();
    const dependents = reverseAdj.get(current.nodeKey) || [];

    for (const dep of dependents) {
      if (visited.has(dep.dependentKey)) continue;
      const nextHop = current.hop + 1;
      const nextPath = [...current.path, dep.dependentKey];
      const baseWeight = dep.weight || DEFAULT_NODE_WEIGHT[nodeMap.get(dep.dependentKey)?.nodeType] || 15;
      const score = Math.round(Math.min(100, baseWeight * Math.pow(decay, nextHop - 1) * 2));

      visited.set(dep.dependentKey, {
        hop: nextHop,
        path: nextPath,
        score,
        viaEdgeType: dep.edgeType
      });
      queue.push({ nodeKey: dep.dependentKey, hop: nextHop, path: nextPath });
    }
  }

  const impactedNodes = [];
  for (const [nodeKey, meta] of visited.entries()) {
    if (nodeKey === changedNodeKey) continue;
    const node = nodeMap.get(nodeKey);
    impactedNodes.push({
      nodeKey,
      nodeType: node?.nodeType || 'UNKNOWN',
      title: node?.title || nodeKey,
      hopDistance: meta.hop,
      propagationScore: meta.score,
      viaEdgeType: meta.viaEdgeType,
      path: meta.path
    });
  }

  impactedNodes.sort((a, b) => a.hopDistance - b.hopDistance || b.propagationScore - a.propagationScore);

  return {
    changedNodeKey,
    impactedNodes,
    totalImpacted: impactedNodes.length
  };
}

/**
 * Algorithm 1B: Downstream Dependency Impact Score for a specific work item.
 * Traverses outgoing dependencies (policies, ADRs, services, incidents, blocking issues)
 * up to maxDepth hops and combines edge weight, distance decay, and active contention.
 */
export function computeDependencyImpact({
  rootKey,
  nodes = [],
  edges = [],
  activeLockCounts = {},
  maxDepth = 3,
  decay = 0.72
}) {
  const nodeMap = new Map(nodes.map((n) => [n.nodeKey, n]));
  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.sourceKey)) adj.set(e.sourceKey, []);
    adj.get(e.sourceKey).push(e);
  }

  const visited = new Set([rootKey]);
  const queue = [{ nodeKey: rootKey, depth: 0 }];
  const contributingNodes = [];
  let weightedSum = 0;

  while (queue.length > 0) {
    const { nodeKey, depth } = queue.shift();
    if (depth >= maxDepth) continue;

    for (const edge of adj.get(nodeKey) || []) {
      const target = edge.targetKey;
      if (visited.has(target)) continue;
      visited.add(target);

      const targetNode = nodeMap.get(target);
      const nextDepth = depth + 1;
      const typeWeight = DEFAULT_NODE_WEIGHT[targetNode?.nodeType] ?? Number(edge.weight || 15);
      const contention = Number(activeLockCounts[target] || 0);
      const contribution = typeWeight * Math.pow(decay, nextDepth - 1) * (1 + 0.25 * contention);

      weightedSum += contribution;
      contributingNodes.push({
        nodeKey: target,
        nodeType: targetNode?.nodeType || 'UNKNOWN',
        edgeType: edge.edgeType,
        depth: nextDepth,
        contentionLocks: contention,
        contribution: Math.round(contribution * 10) / 10
      });

      queue.push({ nodeKey: target, depth: nextDepth });
    }
  }

  const impactScore = Math.min(100, Math.round(weightedSum));
  return {
    rootKey,
    impactScore,
    reachableCount: contributingNodes.length,
    contributingNodes
  };
}

/**
 * Algorithm 2: Programmatic FinTech Policy & Context Quality Evaluator.
 * Evaluates Jira Acceptance Criteria, linked FinTech policies (PCI-DSS 4.0, SOC 2 CC8.1, DORA/SOX),
 * MCP change manifests, 4-eyes quorum, and upstream drift—returning deterministic citations + CQS.
 */
export function evaluateFinTechGate({
  issueKey,
  summary = '',
  acClauses = [],
  labels = [],
  policies = [],
  linkedAdrs = [],
  openIncidents = [],
  activeFreezeWindow = false,
  propagationScore = 0,
  staleDriftReasons = [],
  quorumState = { authorId: null, reviewerId: null, decision: 'PENDING' },
  changeManifest = {}
}) {
  const modifiedFiles = changeManifest.modifiedFiles || [];
  const addedPackages = changeManifest.addedPackages || [];
  const logStatements = changeManifest.logStatements || [];
  const sourceCode = String(changeManifest.sourceCode || '');
  const discrepancies = changeManifest.discrepancies || [];
  const lineFindings = changeManifest.lineFindings || [];
  const hasIdempotencyProof = Boolean(changeManifest.hasIdempotencyProof);
  const hasTestEvidence = Boolean(changeManifest.hasTestEvidence);
  const normalizedLabels = labels.map((l) => String(l).toLowerCase());
  const fullAcText = `${summary} ${acClauses.map((c) => c.text).join(' ')}`.toLowerCase();

  const violations = [];
  const passedControls = [];

  for (const reason of changeManifest.holds || []) {
    violations.push({ policyId: 'EVIDENCE', framework: 'Evidence', severity: 'HIGH', status: 'HOLD', reason });
  }
  if (!changeManifest.codeDigest || !changeManifest.parsed) {
    violations.push({ policyId: 'SOURCE', framework: 'Evidence', severity: 'HIGH', status: 'HOLD', reason: 'Submit a supported JavaScript or TypeScript implementation for review.' });
  }
  for (const discrepancy of discrepancies) {
    violations.push({
      policyId: 'AGENT-DISCREPANCY',
      framework: 'PROVENANCE',
      severity: 'CRITICAL',
      status: 'BLOCKED',
      reason: discrepancy
    });
  }

  for (const policy of policies) {
    if (policy.active === false) continue;
    const cfg = policy.ruleConfig || {};

    if (policy.ruleType === 'PII_LOG_GUARD') {
      const protectedPaths = cfg.protectedPaths || [];
      const forbidden = (cfg.forbiddenPatterns || []).map((x) => x.toLowerCase());
      const touchesPaymentPath =
        modifiedFiles.some((f) => protectedPaths.some((p) => String(f).includes(p))) ||
        normalizedLabels.some((l) => ['payments', 'checkout', 'ledger'].includes(l));

      const leakingLogs = logStatements.filter((stmt) =>
        forbidden.some((pat) => String(stmt).toLowerCase().includes(pat))
      );

      if (lineFindings.length || leakingLogs.length > 0) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'BLOCKED',
          reason: lineFindings[0]?.message || 'Remove sensitive data from payment logs.'
        });
      } else if (touchesPaymentPath && logStatements.length === 0 && !changeManifest.maskingVerified) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'HOLD',
          reason: `Payment path modified without masking verification proof in MCP change manifest.`
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: 'No forbidden PAN/PII logging patterns detected.'
        });
      }
    } else if (policy.ruleType === 'DEPENDENCY_BAN') {
      const blocked = new Set((cfg.blockedPackages || []).map((p) => p.toLowerCase()));
      const flagged = addedPackages.filter((pkg) => blocked.has(String(pkg).toLowerCase()));
      if (flagged.length > 0) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'BLOCKED',
          reason: `Remove or replace blocked dependencies: ${flagged.join(', ')}`
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: 'No declared dependency matched the blocked list.'
        });
      }
    } else if (policy.ruleType === 'IDEMPOTENCY_REQUIRED') {
      const applies = modifiedFiles.some(f => /payments|checkout|ledger/i.test(f)) ||
        (cfg.appliesToLabels || []).some((l) => normalizedLabels.includes(l)) ||
        /payment|settlement|refund|ledger|transfer/i.test(fullAcText);

      if (applies && !hasIdempotencyProof) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'HOLD',
          reason: 'Show a replay check and stored result for the same idempotency key.'
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: applies ? 'Replay guard pattern found. Atomicity requires review.' : 'Not a payment-mutation scope.'
        });
      }
    } else if (policy.ruleType === 'FOUR_EYES_REQUIRED') {
      const distinctReviewer =
        Boolean(quorumState?.authorId && quorumState?.reviewerId) &&
        quorumState.reviewerId !== quorumState.authorId &&
        quorumState.decision === 'APPROVED';

      if (!distinctReviewer) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'HOLD',
          reason: 'Ask another Jira editor to check the tests and approve this version.'
        });
      } else if (cfg.requireTestEvidence && !hasTestEvidence) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'HOLD',
          reason: '4-eyes reviewer signed off, but automated test evidence is missing.'
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: `Independent reviewer confirmed tests.`
        });
      }
    } else if (policy.ruleType === 'CHANGE_FREEZE_GUARD') {
      const maxScore = Number(cfg.maxAllowedPropagationScore ?? 75);
      if (cfg.blockOnOpenSev1Incident && openIncidents.length > 0) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'BLOCKED',
          reason: `Open production incident/CAPA blocks release: ${openIncidents.join(', ')}`
        });
      } else if (cfg.blockDuringFreezeWindow && activeFreezeWindow && propagationScore > maxScore) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: 'BLOCKED',
          reason: `Active FinTech change freeze with high propagation score (${propagationScore} > ${maxScore}).`
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: 'No conflict found in tracked incident and freeze data.'
        });
      }
    } else if (policy.ruleType === 'REGEX_CODE_GUARD') {
      const scanTarget = `${sourceCode}\n${logStatements.join('\n')}\n${summary} ${acClauses.map((c) => c.text).join(' ')}`;
      let triggered = false;
      let detail = '';

      if (changeManifest.customChecks?.[policy.policyId] !== undefined) {
        triggered = changeManifest.customChecks[policy.policyId];
        detail = 'Review the submitted code against this custom policy.';
      } else if (cfg.forbiddenRegex) {
        const re = new RegExp(cfg.forbiddenRegex, 'i');
        const match = scanTarget.match(re);
        if (match) {
          triggered = true;
          detail = 'Remove the restricted pattern from submitted evidence.'
        }
      }
      if (!triggered && cfg.requiredRegex && sourceCode.trim().length > 0) {
        const reqRe = new RegExp(cfg.requiredRegex, 'i');
        if (!reqRe.test(sourceCode)) {
          triggered = true;
          detail = `Submitted code is missing required pattern /${cfg.requiredRegex}/.`;
        }
      }

      if (triggered) {
        violations.push({
          policyId: policy.policyId,
          framework: policy.framework,
          severity: policy.severity,
          status: policy.severity === 'CRITICAL' ? 'BLOCKED' : 'HOLD',
          reason: detail
        });
      } else {
        passedControls.push({
          policyId: policy.policyId,
          framework: policy.framework,
          reason: `Custom guard ${policy.policyId} verified.`
        });
      }
    } else {
      violations.push({
        policyId: policy.policyId,
        framework: policy.framework,
        severity: policy.severity || 'HIGH',
        status: 'HOLD',
        reason: `Unsupported ruleType "${policy.ruleType}" — fail-closed for FinTech compliance.`
      });
    }
  }

  // Check linked ADR / SOP freshness
  const supersededAdrs = linkedAdrs.filter((a) => String(a.status || '').toUpperCase() === 'SUPERSEDED');
  if (supersededAdrs.length > 0) {
    violations.push({
      policyId: 'ADR-FRESHNESS',
      framework: 'ARCH-GOVERNANCE',
      severity: 'HIGH',
      status: 'HOLD',
      reason: `Linked Confluence ADR is SUPERSEDED: ${supersededAdrs.map((a) => a.title || a.nodeKey).join(', ')}`
    });
  }

  if (staleDriftReasons.length > 0) {
    violations.push({
      policyId: 'CONTEXT-DRIFT',
      framework: 'PROVENANCE',
      severity: 'HIGH',
      status: 'HOLD',
      reason: `Upstream specification drift detected: ${staleDriftReasons.join('; ')}`
    });
  }

  // Compute DX-style Context Quality Score (Completeness + Connectedness + Freshness)
  const completenessPts =
    (acClauses.length >= 2 ? 25 : acClauses.length === 1 ? 15 : 0) +
    (hasTestEvidence ? 15 : 0);
  const connectednessPts =
    (linkedAdrs.length > 0 ? 20 : 0) +
    (modifiedFiles.length > 0 || changeManifest.rationale ? 15 : 0);
  const freshnessPts =
    (supersededAdrs.length === 0 ? 15 : 0) +
    (staleDriftReasons.length === 0 ? 10 : 0);

  const contextQualityScore = Math.min(100, completenessPts + connectednessPts + freshnessPts);

  const hasBlock = violations.some((v) => v.status === 'BLOCKED');
  const hasHold = violations.some((v) => v.status === 'HOLD');
  const decision = hasBlock ? 'BLOCKED' : hasHold ? 'HOLD' : 'PASS';

  const penalty = violations.reduce(
    (acc, v) => acc + (v.severity === 'CRITICAL' ? 30 : v.severity === 'HIGH' ? 20 : 10),
    0
  );
  const confidenceScore = Math.max(0, Math.min(100, Math.round(contextQualityScore - penalty * 0.6)));

  return {
    issueKey,
    decision,
    confidenceScore,
    contextQualityScore,
    cqsBreakdown: {
      completeness: (acClauses.length >= 2 ? 25 : acClauses.length === 1 ? 15 : 0) + (hasTestEvidence ? 15 : 0),
      connectedness: (linkedAdrs.length > 0 ? 20 : 0) + (modifiedFiles.length > 0 || changeManifest.rationale ? 15 : 0),
      freshness: (supersededAdrs.length === 0 ? 15 : 0) + (staleDriftReasons.length === 0 ? 10 : 0),
      maxCompleteness: 40,
      maxConnectedness: 35,
      maxFreshness: 25
    },
    propagationScore,
    lineFindings,
    violations,
    passedControls,
    totalChecks: violations.length + passedControls.length
  };
}

/**
 * Algorithm 3: Greedy shared blocker ranking.
 * Models missing approvals / open incidents / drifted ADRs as a bipartite blocking graph
 * and computes a greedy weighted hitting-set so leads see the single highest-leverage
 * action that unblocks the maximum number of held FinTech work items.
 */
export function solveBottleneckEvidence(heldItems = []) {
  // heldItems: [{ issueKey, blockers: [{ blockerKey, blockerType, title, severityWeight }] }]
  const remainingTickets = new Set(heldItems.map((i) => i.issueKey));
  const blockerCatalog = new Map();

  for (const item of heldItems) {
    for (const b of item.blockers || []) {
      if (!blockerCatalog.has(b.blockerKey)) {
        blockerCatalog.set(b.blockerKey, {
          blockerKey: b.blockerKey,
          blockerType: b.blockerType || 'POLICY_CONTROL',
          title: b.title || b.blockerKey,
          severityWeight: Number(b.severityWeight || 1),
          blockedTickets: new Set()
        });
      }
      blockerCatalog.get(b.blockerKey).blockedTickets.add(item.issueKey);
    }
  }

  const rankedMinimumCut = [];
  const candidates = [...blockerCatalog.values()];

  while (remainingTickets.size > 0 && candidates.length > 0) {
    let best = null;
    let bestCovered = [];
    let bestScore = -1;

    for (const candidate of candidates) {
      const newlyCovered = [...candidate.blockedTickets].filter((t) => remainingTickets.has(t));
      if (newlyCovered.length === 0) continue;
      const score = newlyCovered.length * 10 + candidate.severityWeight;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
        bestCovered = newlyCovered;
      }
    }

    if (!best) break;

    for (const t of bestCovered) remainingTickets.delete(t);

    rankedMinimumCut.push({
      rank: rankedMinimumCut.length + 1,
      blockerKey: best.blockerKey,
      blockerType: best.blockerType,
      title: best.title,
      totalBlockedCount: best.blockedTickets.size,
      newlyUnblockedTickets: bestCovered,
      allBlockedTickets: [...best.blockedTickets]
    });
  }

  return {
    totalHeldTickets: heldItems.length,
    minimumActionCount: rankedMinimumCut.length,
    bottlenecks: rankedMinimumCut
  };
}

/**
 * Algorithm 4: Conflict-Graph Release Wave Scheduler.
 * Combines topological dependency ordering (dependsOn) with greedy graph coloring
 * over shared locked services/ADR resources so tickets in the same Release Wave
 * can deploy concurrently with zero shared-resource conflicts and bounded risk.
 */
export function scheduleReleaseWaves(tickets = [], { maxWaveImpactBudget = 160 } = {}) {
  // Resolve prerequisites before placement. Cycles and missing work cannot be released.
  const pending = new Map(tickets.map(t => [t.issueKey, t]));
  const eligible = [], ready = new Set();
  let advanced = true;
  while (advanced) {
    advanced = false;
    for (const [key, t] of pending) {
      if (t.decision !== 'PASS' || !(t.dependsOn || []).every(k => ready.has(k))) continue;
      eligible.push(t);
      ready.add(key);
      pending.delete(key);
      advanced = true;
    }
  }
  const blocked = [...pending.values()].map(t => ({
    ...t, blockReason: t.blockReason || (t.decision === 'PASS'
      ? 'Unresolved or cyclic prerequisite: ' + t.dependsOn.filter(k => !ready.has(k)).join(', ')
      : t.decision)
  }));
  const eligibleMap = new Map(eligible.map((t) => [t.issueKey, t]));

  // Build conflict adjacency (shared services/ADRs/files)
  const conflictAdj = new Map(eligible.map((t) => [t.issueKey, new Set()]));
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const a = eligible[i];
      const b = eligible[j];
      const aRes = new Set(a.sharedResources || []);
      const sharesResource = (b.sharedResources || []).some((r) => aRes.has(r));
      if (sharesResource) {
        conflictAdj.get(a.issueKey).add(b.issueKey);
        conflictAdj.get(b.issueKey).add(a.issueKey);
      }
    }
  }

  // Topological level calculation (minimum wave index forced by dependsOn)
  const memoLevel = new Map();
  const visiting = new Set();

  function getTopoLevel(key) {
    if (memoLevel.has(key)) return memoLevel.get(key);
    if (visiting.has(key)) return 0; // guard against accidental cycle
    visiting.add(key);

    const item = eligibleMap.get(key);
    let minLevel = 0;
    for (const depKey of item?.dependsOn || []) {
      if (eligibleMap.has(depKey)) {
        minLevel = Math.max(minLevel, getTopoLevel(depKey) + 1);
      }
    }

    visiting.delete(key);
    memoLevel.set(key, minLevel);
    return minLevel;
  }

  for (const t of eligible) getTopoLevel(t.issueKey);

  // Order by topological level ASC, then conflict degree DESC, then impactScore DESC
  const ordered = [...eligible].sort((a, b) => {
    const levelDiff = memoLevel.get(a.issueKey) - memoLevel.get(b.issueKey);
    if (levelDiff !== 0) return levelDiff;
    const degDiff = conflictAdj.get(b.issueKey).size - conflictAdj.get(a.issueKey).size;
    if (degDiff !== 0) return degDiff;
    return (b.impactScore || 0) - (a.impactScore || 0);
  });

  const waveBuckets = []; // [{ waveNumber, items, totalImpact, sharedResources }]
  const assignedWave = new Map();

  for (const ticket of ordered) {
    const minTopoWave = Math.max(0, ...(ticket.dependsOn || []).map(k => assignedWave.get(k)));
    const ticketConflicts = conflictAdj.get(ticket.issueKey);
    const ticketImpact = Number(ticket.impactScore || 20);

    let chosenIdx = -1;
    for (let w = minTopoWave; w < waveBuckets.length; w++) {
      const bucket = waveBuckets[w];
      const hasConflictInWave = bucket.items.some((item) => ticketConflicts.has(item.issueKey));
      const exceedsBudget = bucket.totalImpact + ticketImpact > maxWaveImpactBudget && bucket.items.length > 0;
      if (!hasConflictInWave && !exceedsBudget) {
        chosenIdx = w;
        break;
      }
    }

    if (chosenIdx === -1) {
      while (waveBuckets.length <= minTopoWave) {
        waveBuckets.push({
          waveNumber: waveBuckets.length + 1,
          items: [],
          totalImpact: 0,
          lockedResources: new Set()
        });
      }
      // If minTopoWave already had items causing conflict/budget overflow, allocate a new wave at end
      const targetBucket = waveBuckets[minTopoWave];
      const hasConflict = targetBucket.items.some((item) => ticketConflicts.has(item.issueKey));
      const exceedsBudget =
        targetBucket.totalImpact + ticketImpact > maxWaveImpactBudget && targetBucket.items.length > 0;
      if (hasConflict || exceedsBudget) {
        waveBuckets.push({
          waveNumber: waveBuckets.length + 1,
          items: [],
          totalImpact: 0,
          lockedResources: new Set()
        });
        chosenIdx = waveBuckets.length - 1;
      } else {
        chosenIdx = minTopoWave;
      }
    }

    const bucket = waveBuckets[chosenIdx];
    bucket.items.push({
      issueKey: ticket.issueKey,
      decision: ticket.decision,
      impactScore: ticketImpact,
      sharedResources: ticket.sharedResources || [],
      dependsOn: ticket.dependsOn || []
    });
    bucket.totalImpact += ticketImpact;
    for (const r of ticket.sharedResources || []) bucket.lockedResources.add(r);
    assignedWave.set(ticket.issueKey, chosenIdx + 1);
  }

  return {
    waves: waveBuckets
      .filter((b) => b.items.length > 0)
      .map((b, idx) => ({
        waveNumber: idx + 1,
        totalImpact: b.totalImpact,
        lockedResources: [...b.lockedResources],
        items: b.items
      })),
    deferredBlocked: blocked.map((b) => ({
      issueKey: b.issueKey,
      reason: b.blockReason || 'Failed FinTech gate check'
    }))
  };
}
