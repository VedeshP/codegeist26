# VeriGate — FinTech Context, Provenance & Compliance Control Plane

> **Codegeist 2026 Entry — Apps for Specialized Industries (FinTech)**  
> **Bonus Tracks:** Best Agents (`rovo:agent` + `rovo:skill` + `action`) · Best Atlassian MCP (`rovo:mcp`) · Best Teamwork Graph (`requestTeamworkGraph` + `graph:connector`)  
> **Trust Model:** **Runs on Atlassian** (100% Atlassian-hosted compute, Forge SQL, Forge Events, Forge Realtime — zero external egress)

---

## What VeriGate Solves

AI coding agents (`Rovo Dev`, Cursor, Claude Code) accelerate FinTech development, but fast code generation without organizational context creates three critical failures:

1. **Semantic & Regulatory Violations:** Code passes local unit tests while violating **PCI-DSS 4.0** (logging PAN/CVV, unapproved crypto dependencies, missing idempotency keys), **SOC 2 CC8.1** (author self-approving changes), or **DORA/SOX** freeze windows.
2. **Specification Drift & Missing Provenance:** Editing a Confluence Architecture Decision Record (ADR) or Compliance SOP silently invalidates active Jira work items without a tamper-evident audit trail linking *why* an AI agent coded a feature a certain way.
3. **Concurrent Agent Collisions:** Multiple SWEs or AI agents mutate shared payment/ledger services or ADRs simultaneously without coordination.

**VeriGate** unites engineering context provenance and continuous FinTech compliance into a single real-time control plane inside Jira, Confluence, Rovo, and MCP.

---

## Architecture & Core Algorithms

```text
  [External IDE Agents: Cursor / Rovo Dev]       [Jira / Confluence / Rovo Chat]
                     │                                           │
         rovo:mcp (Policy-Compiled)               UI Kit + @forge/realtime + Triggers
                     └──────────────────┬────────────────────────┘
                                        ▼
                 ┌──────────────────────────────────────────────┐
                 │           VeriGate Core Engine (Forge)       │
                 │  1. Incremental Reverse-BFS Drift Propagation│
                 │  2. FinTech Policy & Context Quality Solver  │
                 │  3. Minimum-Cut Bottleneck Evidence Solver   │
                 │  4. Conflict-Graph Release Wave Scheduler    │
                 │  5. Fencing-Token Locks & 4-Eyes Quorum      │
                 └──────────────────────┬───────────────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        ▼                               ▼                               ▼
  Forge SQL (TiDB)             Teamwork Graph                 @forge/events Queue
  SHA-256 Hash-Chained         requestTeamworkGraph           Async Evaluation (900s)
  Ledger + Merkle Root         + graph:connector              + @forge/realtime Push
```

### Enforced FinTech Policy Pack
| Policy ID | Framework | Severity | Enforced Control |
| :--- | :--- | :--- | :--- |
| `PCI-4.0-LOG` | PCI-DSS 4.0 | CRITICAL | Blocks unmasked PAN, CVV, SSN, or routing numbers in payment-path logs. |
| `PCI-4.0-DEP` | PCI-DSS 4.0 | HIGH | Flags unapproved crypto/network packages without Security ADR exemption. |
| `PCI-4.0-IDEM` | PCI-DSS 4.0 | CRITICAL | Requires idempotency keys & atomic handling on payment/ledger tickets. |
| `SOC2-CC8.1-4EYES` | SOC 2 CC8.1 | CRITICAL | Enforces independent 4-eyes review (`authorId != reviewerId`) with optimistic `etag` locking + test evidence. |
| `DORA-SOX-FREEZE` | DORA / SOX ITGC | HIGH | Holds high-impact changes during active production incidents or freeze windows. |

---

## Judge Testing Guide (Zero-Config Setup)

See [DEMO_SETUP_AND_JUDGE_GUIDE.md](./DEMO_SETUP_AND_JUDGE_GUIDE.md) for full setup instructions (Atlassian site demo, Code & Gate Workbench, Provenance Explorer, Rovo Agent, OpenCode MCP setup, and runnable `demo-fintech-payments-service`).

1. **Install via Shareable Installation Link** into both **Jira** and **Confluence** on your test site.
2. **Open Jira → Apps → VeriGate Control Plane:**
   * Click **`Load FinTech Scenario & Solve`** to populate sample FinTech work items (`PAY-101`, `PAY-102`, `KYC-201`), policies, dependency edges, and immediately inspect:
     * **Gate Decisions & Context Quality Scores**
     * **Minimum-Cut Bottleneck Solver**
     * **Conflict-Graph Release Wave Schedule**
     * **SHA-256 Hash-Chained Ledger & Merkle Root Verification**
   * *(Optional)* Click **`Seed Live Jira + Confluence Demo`** to create real Jira issues (with ADF Acceptance Criteria checkboxes) and a real Confluence PCI-DSS ADR page in your site.
3. **Test Real-Time Concurrency & 4-Eyes Quorum:**
   * Open the **Locks & 4-Eyes Quorum** tab → click **`Acquire Lock: Rovo Dev (PAY-101)`**, then click **`Simulate Colliding Agent (PAY-102)`** to observe fencing-token collision blocking and live `@forge/realtime` WebSocket alerts.
   * Click **`Test Self-Approval Block (4-Eyes)`** to verify `SEPARATION_OF_DUTIES_VIOLATION`.
4. **Test Jira Issue Panel & Confluence Byline:**
   * Open any Jira issue → **VeriGate Gate & Provenance** panel → click **`Lock Context`**, **`4-Eyes Approve`**, or **`Post ADF Verdict`** (posts a structured ADF compliance panel comment).
   * Open any Confluence page → click **`VeriGate Policy Impact`** byline → register as FinTech ADR and click **`Propagate Revision Drift`** to watch downstream Jira items invalidate in real time.
5. **Test Rovo Agent & Dynamic MCP (`rovo:agent`, `rovo:skill`, `rovo:mcp`):**
   * Open **Rovo Chat** → select **`VeriGate FinTech Auditor`** → ask:
     * *"Audit PAY-101 against FinTech policies"*
     * *"Find release bottlenecks and wave schedule"*
   * Or inspect/enable **`VeriGate FinTech MCP`** under *Atlassian Administration → Connected Apps* to call `vg-discover-policies`, `vg-acquire-lock`, `vg-submit-rationale-gate`, and `vg-solve-waves-bottlenecks` from MCP clients.

---

## Local Verification & Unit Tests

```bash
npm test
```
Runs 18 deterministic unit tests covering static code & package scanning, SHA-256 hash-chain verification, Merkle roots & proofs, ADF AC extraction, incremental reverse-BFS drift propagation, FinTech policy evaluation, minimum-cut bottleneck solving, conflict-graph wave scheduling, fencing-token locks, 4-eyes quorum, and dynamic MCP policy compilation.
