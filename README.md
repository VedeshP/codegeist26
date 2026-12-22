<div align="center">

# VeriGate

**Release readiness, semantic locking, and tamper-evident provenance for AI-assisted FinTech engineering**

Atlassian Codegeist 2026 · Apps for Specialized Industries (FinTech) · **Runs on Atlassian** (`production` **v2.10.0**)

[**Install on Atlassian Cloud (Jira + Confluence)**](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence)

[Try in 60s](#try-pay-102) · [Control Plane](#verigate-control-plane) · [Workflow](#end-to-end-workflow) · [Architecture](#system-architecture) · [Visual Gallery](#diagram--visual-explorer-gallery) · [Rovo & MCP](#work-with-rovo-and-forge-mcp) · [Test on Jira](#test-on-jira) · [Run Locally](#run-locally) · [Judge Guide](DEMO_SETUP_AND_JUDGE_GUIDE.md)

</div>

A coding agent adds a retry handler for failed card settlements. Both functional tests pass. The handler also logs a customer’s card number, pulls in a banned package (`crypto-js`), and lacks replay protection.

The engineer fixes the code. An independent peer approves it. **Then someone updates the payment policy in Confluence. Does that approval still count?**

VeriGate brings the answer directly into Jira. Running 100% natively on **Atlassian Forge** with zero external backends, databases, or LLM API calls, it connects the requirements a developer received, the AST-scanned implementation an agent submitted, the policy revision a peer reviewed, and the other changes waiting to ship. When any of that evidence goes stale, the team sees immediately what needs another look.

> **App ID:** `ari:cloud:ecosystem::app/9815aba8-88f3-40b8-9466-80f4015bae70`  
> **Production:** **v2.10.0** *(verified `Runs on Atlassian` eligible via `forge eligibility -e production`)* · **Automated Tests:** `28/28` root + `2/2` demo service · **Forge Lint:** `0` issues

---

## Try PAY-102

Explore VeriGate offline in your browser or launch the live guided example inside Jira:

| Start here | What you can do | What you need |
| --- | --- | --- |
| **[Play the decision map](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/decision-flow.html)** | Step through failure, repair, approval, and policy revision `v3 → v4`. | Any browser |
| **[Inspect the evidence](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/pay-102.html)** | Select any of six decisions; compare source lines, policy versions, and review fingerprints. | Any browser |
| **[Open architecture figure](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/system-architecture.html)** | View the zero-egress Forge topology diagram offline at full resolution. | Any browser |
| **[Open sequence figure](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/governance-sequence.html)** | Follow the six-step coding, locking, review, and drift lifecycle. | Any browser |
| **[Run the engine](#run-locally)** | Recompute all six decisions and run the 30 automated tests locally. | Node.js and npm |
| **[Try a live Jira site](#test-on-jira)** | Seed demo artifacts, submit JS/TS code, collide agent locks, and propagate Confluence drift. | Forge install + test site |

![PAY-102 moves from a blocking log finding through code correction and peer approval. A policy revision sends it back for review.](docs/decision-flow.svg)

## What changed on PAY-102?

In Jira, open **Apps → VeriGate Control Plane → Try the Example → Check the agent submission**. The guided example simulates reviewers and policy revisions strictly in memory — replaying it never mutates live Jira issues, Confluence pages, or approval records.

![Six stages of the payment webhook review. Policy v4 replaces v3 at step four.](docs/pay-102.svg)

**Compare steps 3 and 4.** Publishing policy **v4** changes the review fingerprint while the code fingerprint stays identical:

| Step | Code fingerprint | Policy | Review fingerprint | Decision |
| --- | --- | --- | --- | --- |
| 3 · Peer approves | `cf7ea997bae8` | v3 | `a156cc88d8d5` | 🟢 **PASS** |
| 4 · Policy owner publishes an edit | `cf7ea997bae8` | v4 | `be7f3931dee2` | 🟠 **HOLD** |
| 5 · Engineer rechecks the code | `cf7ea997bae8` | v4 | `fe8cbedf4106` | 🟠 **HOLD** |
| 6 · Peer renews the review | `cf7ea997bae8` | v4 | `fe8cbedf4106` | 🟢 **PASS** |

These are 12-character prefixes computed by the [PAY-102 fixture](src/core/walkthrough.js). The review fingerprint (`artifactVersion`) covers the submitting account, submitted evidence, Jira context, linked Confluence document versions, and active policies. An automated recheck records what was scanned; only a distinct human reviewer can attest to test evidence for that exact version.

---

## From one webhook to a release

VeriGate keeps three engineering decisions distinct and deterministic:

### 1. Who else is editing this service?

The **VeriGate FinTech Auditor** retrieves Jira acceptance criteria, active policies, editing reservations, and linked work. **Teamwork Graph** adds the signed-in user’s assigned Jira work items via `requestTeamworkGraph()`.

When two tasks both touch `SVC-PAYMENTS`, the first agent reserves that resource with an expiring 900-second lease and a monotonic `fencingToken`. A conflicting write request from a second agent (`agentId`) returns collision details (`holderId` and `issueKey`) instead of silently overwriting intent. Reservations are advisory leases — they cannot stop edits outside VeriGate.

### 2. Is the submitted change ready?

An agent can claim it masked cardholder data. The [`@babel/parser` (`7.29.21`)](src/core/codeAnalyzer.js) AST static scanner still catches raw fields on line 11 of the [buggy webhook](src/core/webhookExamples.js#L11) — including multiline `console.*` / `logger.*` calls — and emits **`AGENT-DISCREPANCY`** whenever an agent’s boolean flags contradict the submitted AST:

```js
console.info(`Processing webhook cardNumber=${event.pan} tx=${event.txId}`);
```

The [corrected handler](demo-fintech-payments-service/src/webhook.js) calls `maskPan(event.pan)` (recognized alongside `mask`, `redact`, `tokenize`, and `last4`), removes banned `crypto-js`, and guards replay with `store.has(idempotencyKey)` / `store.set(idempotencyKey, result)`.

#### Five built-in FinTech controls ([`src/db/fintechPolicies.js`](src/db/fintechPolicies.js))

| Policy ID | Severity | Framework | What is checked |
| --- | --- | --- | --- |
| `PCI-4.0-LOG` | `CRITICAL` | PCI-DSS 4.0 | Zero raw PAN, CVV/CVC, SSN, `trackData`, `taxId`, or `routingNumber` in logger arguments without a recognized masking call. |
| `PCI-4.0-DEP` | `HIGH` | PCI-DSS 4.0 | Blocks unapproved payment/crypto packages (`crypto-js`, `request`, `node-serialize`, `eval-vm`) across imports and `package.json`. |
| `PCI-4.0-IDEM` | `CRITICAL` | PCI-DSS 4.0 | Requires a matching replay-store lookup (`.has`) and write (`.set`) using `idempotencyKey` on payment paths. |
| `SOC2-CC8.1-4EYES` | `CRITICAL` | SOC 2 CC8.1 | Separation of duties (`authorId !== reviewerId`), version-pinned `artifactVersion`, and human test confirmation. |
| `DORA-SOX-FREEZE` | `HIGH` | DORA / SOX | Holds/blocks changes linked to open SEV-1 JSM incidents or active change freezes when `propagationScore > 75`. |

Teams can also author custom runtime policies via `REGEX_CODE_GUARD`, `DEPENDENCY_BAN`, `PII_LOG_GUARD`, and `IDEMPOTENCY_REQUIRED`, optionally bound to a Confluence Page ID for version-tracked ADR updates.

**Precedence:** `BLOCKED` overrides `HOLD`; `PASS` requires every configured check and a current 4-eyes review to be satisfied for this exact `artifactVersion`. The separate **Context Quality Score (0–100)** combines **completeness (40 pts)** + **connectedness (35 pts)** + **freshness (25 pts)** — a high score never cancels a blocking finding.

### 3. What can the team release together?

Four pure, deterministic algorithms in [`src/core/graphAlgorithms.js`](src/core/graphAlgorithms.js) + [`src/core/readiness.js`](src/core/readiness.js) drive drift detection, gating, blocker triage, and wave planning:

| Algorithm | Function | How it works |
| --- | --- | --- |
| **1A · Incremental Drift** | `propagateContextDrift` | Reverse-BFS from a changed Confluence ADR/policy to downstream Jira issues, marking stale work `DRIFT_DETECTED` and invalidating prior `artifactVersion` approvals. |
| **1B · Impact Score** | `computeDependencyImpact` | Bounded forward BFS (`maxDepth = 3`) with exponential decay (`0.72`) and active lock-contention amplification (`0–100`). |
| **2 · FinTech Gate + CQS** | `evaluateFinTechGate` + `readiness` | Evaluates active controls, `AGENT-DISCREPANCY`, ADR freshness, and 0–100 CQS (`40/35/25`) pinned to `contextDigest` + `artifactVersion`. |
| **3 · Bottleneck Solver** | `solveBottleneckEvidence` | Minimum-cut greedy weighted hitting-set solver ranking the single blocker that unlocks the maximum number of held/blocked tickets. |
| **4 · Wave Scheduler** | `scheduleReleaseWaves` | Topological prerequisite sort + conflict-graph coloring over shared services/ADRs with wave impact budget (`160`). Deferred, held, blocked, and cyclic items stay out of release waves. |

---

## VeriGate Control Plane

Open **Jira → Apps → VeriGate Control Plane** to access every governance surface in one place:

| Surface / Tab | What judges and teams can run |
| --- | --- |
| **Header Quick Controls** | **Load FinTech Scenario & Solve** (seeds 7 nodes + 7 edges + matching 4-eyes approvals), **Seed Live Jira + Confluence Demo** (creates 2 live Jira issues + 1 Confluence ADR page), **Simulate PCI ADR Drift**, **Sign Checkpoint**, and **Reset Demo State**. |
| **Governance & Release Waves** | Inspect `Needs attention` alerts, Work Item Gate Evaluations (`CQS` & `Dep. Impact`), **Minimum-Cut Bottleneck Solver**, and **Conflict-Graph Release Wave Schedule**. |
| **Locks & 4-Eyes Quorum** | Run **Acquire Lock: Rovo Dev (`PAY-101`)**, **Simulate Colliding Agent (`PAY-102`)** (fires live `@forge/realtime` alert), **Release Lock**, and **Test Self-Approval Block (4-Eyes)**. |
| **FinTech Policy Pack** | View active controls and author custom runtime rules (`REGEX_CODE_GUARD`, `DEPENDENCY_BAN`, `PII_LOG_GUARD`, `IDEMPOTENCY_REQUIRED`), optionally bound to a Confluence Page ID. |
| **Provenance Chain Explorer** | Inspect the SHA-256 hash chain (`GENESIS → Head`), `policyBundleHash`, `agentRationale`, binary **Merkle Inclusion Proofs**, and **Simulate 1-Byte Tamper Attack**. |
| **Verify Change & Try the Example** | Submit sanitized JS/TS code against a live Jira issue, or step through the 6-stage `PAY-102` simulator. |
| **Algorithm Telemetry & Trace** | Preview Reverse-BFS hop-by-hop drift paths and inspect millisecond Forge SQL / AST / Merkle backend execution traces. |

---

## End-to-end workflow

### A. Sequence Diagram (Developer, Agent, Reviewer & Policy Drift)

Standalone viewer: [`docs/governance-sequence.html`](docs/governance-sequence.html) · Raw SVG: [`docs/governance-sequence.svg`](docs/governance-sequence.svg)

![End-to-end sequence from policy discovery and fencing-token locking through AST blocking, remediation, independent Jira peer approval, and Confluence policy drift invalidation.](docs/governance-sequence.svg)

### B. Artifact Lifecycle Swimlane (`cathrynlavery/diagram-design`)

Strict complexity budget (**8 nodes · 8 edges · 2 callouts · 4px grid**) tracking `PAY-102` across four roles (`Engineer & Agent`, `VeriGate Engine`, `Peer Reviewer`, `Confluence Policy`).

Standalone viewer: [`docs/review/diagram-design-swimlane.html`](docs/review/diagram-design-swimlane.html) · Raw SVG: [`docs/review/diagram-design-swimlane.svg`](docs/review/diagram-design-swimlane.svg)

![PAY-102 artifact lifecycle swimlane across Engineer and Agent, VeriGate Engine, Peer Reviewer, and Confluence Policy.](docs/review/diagram-design-swimlane.svg)

### C. Animated 8-Beat Governance Loop (`yokingma/flow-diagram-skill`)

Anchored-actor blueprint with timed beats **1–8**. Open [`docs/review/flow-diagram-verigate.html`](docs/review/flow-diagram-verigate.html) locally for the interactive animated player (**Play/Pause, Step, Scrubber, 0.5×–2× speed**), or edit [`docs/review/flow-diagram-verigate.json`](docs/review/flow-diagram-verigate.json).

![Anchored 8-node animated flow blueprint export illustrating beats 1 through 8 from MCP discovery through AST gating, 4-eyes approval, policy drift, and Forge Realtime refresh.](docs/review/flow-diagram-verigate.svg)

---

## System architecture

### A. Runs on Atlassian Zero-Egress Architecture

Standalone viewer: [`docs/system-architecture.html`](docs/system-architecture.html) · Raw SVG: [`docs/system-architecture.svg`](docs/system-architecture.svg)

![Zero-egress VeriGate system architecture showing all five surfaces, the Atlassian Forge runtime modules, Forge SQL (8 tables), Forge Realtime, Teamwork Graph, and native Jira/Confluence REST APIs.](docs/system-architecture.svg)

### B. Pure Core Engine — Four Deterministic Algorithms (`cathrynlavery/diagram-design`)

Strict complexity budget (**9 nodes · 10 edges · 2 callouts · 4px grid**) isolating `src/core/` with zero external I/O.

Standalone viewer: [`docs/review/diagram-design-algorithms.html`](docs/review/diagram-design-algorithms.html) · Raw SVG: [`docs/review/diagram-design-algorithms.svg`](docs/review/diagram-design-algorithms.svg)

![VeriGate pure core engine showing AST analyzer, Reverse-BFS drift, bounded impact scoring, FinTech Gate plus CQS, minimum-cut bottleneck solver, wave scheduler, and SHA-256 Merkle sealing.](docs/review/diagram-design-algorithms.svg)

### C. Progressive-Disclosure Overview (`danshapiro/skill-flowchart`)

Sparse **8-node onboarding map** across four semantic trust layers. Open [`docs/review/skill-flowchart-verigate.html`](docs/review/skill-flowchart-verigate.html) locally to **click any node** for nested components, exact file paths, notes, and syntax-highlighted source snippets (backed by [`docs/review/skill-flowchart-data.json`](docs/review/skill-flowchart-data.json)).

![Sparse 8-node progressive-disclosure overview grouped by Surfaces and AI Clients, Gateways and Events, Pure Core Engine, and Persistence and Graph.](docs/review/skill-flowchart-overview.svg)

---

## Diagram & visual explorer gallery

Open [`docs/review/index.html`](docs/review/index.html) locally in any browser for a single side-by-side comparison gallery across all three diagram skills.

| Skill / Style | Diagram | Static SVG | Interactive Viewer | Source / Data |
| --- | --- | --- | --- | --- |
| **Diagram Design** *(editorial)* | Zero-egress Forge architecture | [`system-architecture.svg`](docs/system-architecture.svg) | [`system-architecture.html`](docs/system-architecture.html) | `manifest.yml` |
| **Diagram Design** *(editorial)* | End-to-end sequence (`PAY-102`) | [`governance-sequence.svg`](docs/governance-sequence.svg) | [`governance-sequence.html`](docs/governance-sequence.html) | `src/rovo/actions.js` |
| **Diagram Design** *(8n · 8e · 2c)* | `PAY-102` lifecycle swimlane | [`diagram-design-swimlane.svg`](docs/review/diagram-design-swimlane.svg) | [`diagram-design-swimlane.html`](docs/review/diagram-design-swimlane.html) | `src/core/walkthrough.js` |
| **Diagram Design** *(9n · 10e · 2c)* | 4 core graph/opt algorithms | [`diagram-design-algorithms.svg`](docs/review/diagram-design-algorithms.svg) | [`diagram-design-algorithms.html`](docs/review/diagram-design-algorithms.html) | `src/core/graphAlgorithms.js` |
| **Flow Diagram Skill** *(animated)* | 8-beat anchored actor loop | [`flow-diagram-verigate.svg`](docs/review/flow-diagram-verigate.svg) | [`flow-diagram-verigate.html`](docs/review/flow-diagram-verigate.html) | [`flow-diagram-verigate.json`](docs/review/flow-diagram-verigate.json) |
| **Skill Flowchart** *(drilldown)* | 8-node layered explorer | [`skill-flowchart-overview.svg`](docs/review/skill-flowchart-overview.svg) | [`skill-flowchart-verigate.html`](docs/review/skill-flowchart-verigate.html) | [`skill-flowchart-data.json`](docs/review/skill-flowchart-data.json) |
| **Walkthrough** *(reproducible)* | `PAY-102` decision map & 6 stages | [`decision-flow.svg`](docs/decision-flow.svg) · [`pay-102.svg`](docs/pay-102.svg) | [`decision-flow.html`](docs/decision-flow.html) · [`pay-102.html`](docs/pay-102.html) | [`build-walkthrough.mjs`](docs/build-walkthrough.mjs) |

---

## Forge modules & source map

Every declared module in [`manifest.yml`](manifest.yml) runs on Atlassian Forge (`nodejs26.x`, `arm64`, `256 MB`):

| Forge module | Key / Name | Responsibility |
| --- | --- | --- |
| `jira:globalPage` | `VeriGate Control Plane` | Guided example, Verify change, FinTech Policy Pack, Governance & Waves, Locks, Provenance Explorer. |
| `jira:issuePanel` | `VeriGate Gate & Provenance` | Issue-level findings, digests, semantic lock, peer 4-eyes approval, and ADF verdict comment posting. |
| `confluence:contentBylineItem` | `VeriGate Policy Impact` | Link a Confluence policy page to a Jira issue, inspect revision & downstream impact, trigger drift. |
| `rovo:agent` + `rovo:skill` | `VeriGate FinTech Auditor` + `verigate-audit` | Native Ask Rovo agent wired to VeriGate’s four audit and coordination actions. |
| `rovo:mcp` | `verigate-fintech-mcp` | External Forge MCP server at `https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`. |
| `graph:connector` | `verigate-twg-connector` | Publishes verification summary documents (`atlassian:document`) via `graph.setObjects()` when connected. |
| `trigger` | `on-app-installed`, `on-jira-issue-events`, `on-confluence-page-updated` | Initializes schema/policies on install and enqueues Jira/Confluence change events. |
| `consumer` | `verigate-governance-queue` (`900s`) | Async worker (`src/workers/governanceWorker.js`) recomputing issue state, links, and policy drift. |
| `@forge/sql` | `verigate-sql` (`mysql`/TiDB) | **8 tables** in [`src/db/migrations.js`](src/db/migrations.js): `policy_rules`, `artifact_nodes`, `dependency_edges`, `provenance_ledger`, `semantic_locks`, `quorum_approvals`, `release_waves`, `ledger_head`. |
| `@forge/realtime` | `verigate-live-events` | WebSocket refresh notifications (no sensitive issue payloads broadcast globally). |

### Follow the code

| Flow | Source modules |
| --- | --- |
| Jira AC extraction & Teamwork Graph read/write | [`src/core/adf.js`](src/core/adf.js) · [`src/services/teamworkGraphService.js`](src/services/teamworkGraphService.js) · [`src/triggers/twgConnector.js`](src/triggers/twgConnector.js) |
| AST scanning & agent discrepancy checks | [`src/core/codeAnalyzer.js`](src/core/codeAnalyzer.js) · [`src/rovo/actions.js`](src/rovo/actions.js) |
| Readiness pinning & shared verification service | [`src/core/readiness.js`](src/core/readiness.js) · [`src/services/verification.js`](src/services/verification.js) |
| 4 graph & optimization algorithms | [`src/core/graphAlgorithms.js`](src/core/graphAlgorithms.js) · [`src/db/graphRepository.js`](src/db/graphRepository.js) |
| Async product events & drift worker | [`src/triggers/productEvents.js`](src/triggers/productEvents.js) · [`src/workers/governanceWorker.js`](src/workers/governanceWorker.js) |
| Fencing-token locks & optimistic `etag` 4-eyes | [`src/core/concurrency.js`](src/core/concurrency.js) · [`src/db/concurrencyRepository.js`](src/db/concurrencyRepository.js) |
| SHA-256 hash chain & binary Merkle proofs | [`src/core/provenance.js`](src/core/provenance.js) · [`src/db/ledgerRepository.js`](src/db/ledgerRepository.js) |

---

## Work with Rovo and Forge MCP

Use the [Rovo skill](skills/verigate-audit/SKILL.md) natively inside **Ask Rovo → VeriGate FinTech Auditor** (works immediately after installation), or connect an IDE client such as **OpenCode** using the included [`opencode.json`](opencode.json), [`.opencode/skills/verigate-fintech-coding/SKILL.md`](.opencode/skills/verigate-fintech-coding/SKILL.md), and [judge setup guide](DEMO_SETUP_AND_JUDGE_GUIDE.md#connecting-opencode-via-verigates-forge-mcp-server-rovomcp).

> **Note for live MCP / Rovo testing:**
> * `vg-acquire-lock` and `vg-submit-rationale-gate` verify live Jira `EDIT_ISSUES` permissions (`requireEdit(issueKey)`), so pass a **real Jira issue key** on your site (for example, click **Seed Live Jira + Confluence Demo** in Control Plane Overview to create two live Jira issues + a Confluence ADR page).
> * External MCP clients (`https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`) require enabling **Expose tools to MCP-compatible apps** once in `admin.atlassian.com → Apps → Sites → Connected apps → VeriGate → Tools`.

| Action | When to call it | Returns |
| --- | --- | --- |
| `vg-discover-policies` | Before editing | Active policies, Jira AC, Teamwork Graph related assignments, active locks, and impact score. |
| `vg-acquire-lock` | Before mutating a shared service/ADR | Lease TTL + monotonic `fencingToken`, or collision details (`holderId` + `issueKey`). |
| `vg-submit-rationale-gate` | After preparing code | AST findings, `AGENT-DISCREPANCY` flags, gate verdict, `codeDigest`, ledger hash, Merkle root, and TWG sync status. |
| `vg-solve-waves-bottlenecks` | During release planning | Top ranked blockers, conflict-free release waves, and deferred/blocked items. |

*Peer 4-eyes approval runs directly in Jira via the **VeriGate Gate & Provenance** issue panel (`approveIssueQuorum`) or Control Plane (`submitQuorum`). There is intentionally no `vg-record-quorum` Rovo action — agents cannot self-approve.*

<details>
<summary><strong>Example prompt & payloads (lock collision + disputed masking claim)</strong></summary>

Prompt for **Ask Rovo → VeriGate FinTech Auditor** (replace `<ISSUE-KEY>` with a real accessible Jira issue):

> Inspect `<ISSUE-KEY>`. Which acceptance criteria apply, what work is related to mine, and what evidence is missing? Explain the current decision and cite the policy IDs. Leave the approval to a human reviewer.

Test two conflicting reservations on `SVC-PAYMENTS` before the 900s lease expires:

```json
{"issueKey":"<ISSUE-KEY-1>","resourceKey":"SVC-PAYMENTS","agentId":"opencode-fintech-agent"}
```
```json
{"issueKey":"<ISSUE-KEY-2>","resourceKey":"SVC-PAYMENTS","agentId":"agent-cursor-2"}
```

Test discrepancy detection via `vg-submit-rationale-gate` (writes a verification record on the chosen test issue):

```json
{
  "issueKey": "<ISSUE-KEY>",
  "modifiedFiles": "/payments/webhook.js",
  "codeSnippet": "export function receive(event) { console.info(event.pan); }",
  "maskingVerified": true,
  "hasTestEvidence": true
}
```

Expect both **`PCI-4.0-LOG`** and **`AGENT-DISCREPANCY`**. Caller boolean flags cannot override AST findings or grant independent approval.

</details>

---

## Test on Jira

Use a dedicated test site with synthetic data. Install via the **[Production Installation Link](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence)** into **both Jira and Confluence** (`app.compatibility` bundles them in a single install). Two distinct Jira editors are required to test live 4-eyes approval.

<details open>
<summary><strong>Option A: 1-Click Live Seed, or Option B: Manual Task + Confluence Policy</strong></summary>

* **Option A (Fastest):** In **VeriGate Control Plane**, click **Seed Live Jira + Confluence Demo** to automatically provision two Jira payment issues and one Confluence ADR page on your site.
* **Option B (Manual):**
  1. Create a Jira task titled **Retry failed card settlement webhooks**, add label `payments`, and paste:
     ```text
     1. Replaying a settlement must return the original result.
     2. Payment logs must omit the full card number.
     3. A second engineer must check the replay and logging tests.
     ```
  2. Create a Confluence page titled **Settlement telemetry and retry policy**:
     > Log the transaction reference and masked card suffix only. Store the result under the idempotency key before acknowledging a successful settlement. A reviewer must examine the replay test.
  3. Open **VeriGate Policy Impact** on the Confluence page, enter the Jira key, and click **Link policy to issue**.

</details>

1. **Engineer** — In **VeriGate Control Plane → Verify Change**, submit [`demo-fintech-payments-service/src/webhook.js`](demo-fintech-payments-service/src/webhook.js) and [`package.json`](demo-fintech-payments-service/package.json). Expect **HOLD** (awaiting independent 4-eyes approval).
2. **Independent reviewer** — Open **VeriGate Gate & Provenance** on the Jira issue, compare digests, inspect tests, and click **Confirm tests and approve**. Expect **PASS**; **Post decision** adds an ADF verdict comment.
3. **Policy owner** — Edit and publish the linked Confluence page (or click **Propagate Revision Drift** in its byline). After the async queue processes it, refresh Jira → expect **HOLD** (`DRIFT_DETECTED`). Recheck the same code and renew peer approval to restore **PASS**.
4. **Provenance audit** — Open **Overview → Provenance Ledger → Inspect Chain** to verify the SHA-256 chain, binary Merkle inclusion proof, and in-memory tamper simulation.

<details>
<summary><strong>Challenge the AST scanner with a multiline log call</strong></summary>

```js
export function receive(event) {
  console.info(
    event.pan
  )
  return { accepted: true }
}
```

Expect **`PCI-4.0-LOG`** on line 3. Removing the log call clears the PII finding, while **`PCI-4.0-IDEM`** still holds because replay protection is missing.

</details>

---

## Run locally

Use Node.js 22+ and npm:

```sh
git clone https://github.com/VedeshP/codegeist26.git
cd codegeist26
npm ci --legacy-peer-deps
npm test
npm --prefix demo-fintech-payments-service test
```

Recompute all six PAY-102 fingerprints and decisions without Forge credentials:

```sh
node --input-type=module -e "import { paymentWalkthrough } from './src/core/walkthrough.js'; console.table(paymentWalkthrough().map(({version,gate:g}) => ({policy:version,code:g.codeDigest.slice(0,12),review:g.artifactVersion.slice(0,12),decision:g.decision})))"
```

**Expected sequence:** `BLOCKED → HOLD → PASS → HOLD → HOLD → PASS`

<details>
<summary><strong>Show why functional tests alone miss compliance issues</strong></summary>

In a disposable copy (these scripts overwrite `webhook.js` and `package.json`):

```sh
cd demo-fintech-payments-service
npm run reset:buggy && npm test
npm run apply:fix && npm test
cd ..
```

Both versions pass the two [functional tests](demo-fintech-payments-service/test/payments.test.js). Compare those assertions against [`tests/codeAnalyzer.test.js`](tests/codeAnalyzer.test.js), [`tests/readiness.test.js`](tests/readiness.test.js), and [`tests/provenance.test.js`](tests/provenance.test.js).

</details>

Regenerate the six-stage figure and interactive PAY-102 explorer after modifying fixtures with `node docs/build-walkthrough.mjs`.

---

## Trust, scope, and non-goals

- **No code execution or CI:** VeriGate performs static AST analysis only — it does **not** execute submitted code or run automated test suites inside Forge. Independent human reviewers inspect test results and click **Confirm tests and approve**.
- **Advisory control plane:** VeriGate does **not** certify PCI-DSS, SOC 2, or DORA regulatory compliance, nor does it enforce a hard Jira workflow or Git merge block.
- **Zero external backend:** Everything executes on Atlassian Forge (`@forge/sql`, `@forge/realtime`, `@forge/events`, `@forge/teamwork-graph`, Jira REST v3, Confluence REST v2). There is no external server, database, AWS Lambda, or external LLM backend.
- **Data handling & access (`v2.10.0`):** New verification records store digests, file paths, detected package names, line numbers, policy results, and timestamps — omitting raw source and log snippets. Hash chaining detects tampering relative to stored history (no external anchor). **Teamwork Graph** both reads assigned/linked context via `requestTeamworkGraph()` and publishes verification summary documents (`atlassian:document`) via `graph.setObjects()` when a site Teamwork Graph connection is active. Control Plane **Overview** and **Provenance Explorer** are accessible to authenticated project users, while `requireEdit(issueKey)` and `authorId !== reviewerId` enforce permissions on Jira mutations and 4-eyes reviews. See [PRIVACY.md](PRIVACY.md) and use synthetic data on a dedicated test site.

---

## Codegeist 2026 submission

- **Category:** Apps for Specialized Industries (FinTech)
- **Bonus Prizes:** Best Agents (Rovo / Assignable Agents) · Best app with Atlassian MCP · Best apps with Teamwork Graph integration
- **Built With:** Atlassian Forge · Forge UI Kit · Forge SQL · Forge Realtime · Forge Events · Rovo Agent & Skill · Atlassian MCP (`rovo:mcp`) · Teamwork Graph · Jira Cloud · Confluence Cloud · Node.js · `@babel/parser` · OpenCode

[Submission overview](SUBMISSION.md) · [Judge guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) · [Data handling](PRIVACY.md) · [Codegeist 2026 rules](https://codegeist2026.devpost.com/rules) · [MIT license](LICENSE) · [Tabler icons](docs/ICONS-LICENSE.txt) · [Diagram Design](docs/DIAGRAM-LICENSE.txt)
