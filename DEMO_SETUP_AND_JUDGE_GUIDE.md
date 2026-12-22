# VeriGate — Setup, Verification & Judge Demo Guide

> **Codegeist 2026 — Apps for Specialized Industries (FinTech)**  
> **Trust & Security:** Runs on Atlassian (`nodejs26.x`, Forge SQL, `@forge/events`, `@forge/realtime`, zero external egress)

<!-- TODO: Update the placeholders below before final Devpost submission -->
- **GitHub Repository:** `<!-- TODO: Add GitHub repo URL -->`
- **Shareable Installation Link (Production):** `<!-- TODO: Add Developer Console Distribution link -->`
- **Demo Video URL:** `<!-- TODO: Add 3-5 min walkthrough video URL -->`

---

## 1. Quick Start for Judges & Teammates (Zero-Config Cloud Site Path)

### Prerequisites
- An Atlassian Cloud site with **Jira** and **Confluence** (and **Rovo** enabled for AI agent verification).
- Install VeriGate onto **both Jira and Confluence** using the Shareable Installation Link (or `forge install` for contributors).

### 5-Minute End-to-End Verification Flow

1. **Open `Jira → Apps → VeriGate Control Plane`**
   - Verify the **Provenance Chain** KPI card displays `VERIFIED` and **FinTech Policy Pack** shows 5 pre-seeded controls (`PCI-4.0-LOG`, `PCI-4.0-DEP`, `PCI-4.0-IDEM`, `SOC2-CC8.1-4EYES`, `DORA-SOX-FREEZE`).
   - Click **`Load FinTech Scenario & Solve`** to populate `PAY-101`, `PAY-102`, `KYC-201`, and compute Gate Decisions, Minimum-Cut Bottlenecks, and Conflict-Graph Release Waves.
   - Click **`Seed Live Jira + Confluence Demo`** to create **2 real Jira issues** (with ADF Acceptance Criteria checkboxes) and **1 real Confluence PCI-DSS ADR page** in your site.

2. **Test Real Static Code Analysis (`Code & Gate Workbench` View)**
   - Switch to **`Code & Gate Workbench`**.
   - Click **`Load Buggy webhook.js (Tests Pass, PCI Fails)`** — toggles intentionally simulate an AI agent claiming `maskingVerified=true` & `hasIdempotencyProof=true`.
   - Click **`Run Static FinTech Scan & Seal Provenance`**: VeriGate scans the source lines + `package.json`, catches the agent discrepancy (`AGENT-DISCREPANCY`), flags the exact raw PAN log line (`PCI-4.0-LOG`), catches banned `crypto-js` (`PCI-4.0-DEP`), highlights the offending line in `CodeBlock`, and seals the blocked verdict in `provenance_ledger`.
   - Click **`Load Compliant settle.js`** → **`Run Static FinTech Scan & Seal Provenance`** → watch it verify cleanly (`PASS`).

3. **Test Multi-Agent Concurrency & 4-Eyes Separation of Duties (`Locks & 4-Eyes Quorum` Tab)**
   - Click **`Acquire Lock: Rovo Dev (PAY-101)`** → receives monotonic fencing token (`#1`).
   - Click **`Simulate Colliding Agent (PAY-102)`** → blocked with `Concurrent Lock Collision Detected` + live `@forge/realtime` banner.
   - Click **`Test Self-Approval Block (4-Eyes)`** → blocked with `SEPARATION_OF_DUTIES_VIOLATION` (`SOC 2 CC8.1`).

4. **Test Interactive Provenance Chain & Tamper Simulation (`Provenance Chain Explorer` View)**
   - Open **`Provenance Ledger`** tab and click **`Inspect Chain`** on any entry (or click **`Provenance Chain Explorer`** in top navigation).
   - Inspect full `prevHash → entryHash`, `acHash`, `policyBundleHash`, `agentRationale` JSON, and live **Merkle Inclusion Proof** steps.
   - Click **`Simulate 1-Byte Tamper Attack`** → proves in-memory mutation is detected immediately at `brokenAtEntryId` without modifying the live database.

5. **Test Live Confluence ADR Drift & Jira Issue Panel**
   - Open the newly created Confluence page → click **`VeriGate Policy Impact`** byline → click **`Propagate Revision Drift`** (or edit & publish the page) → watch reverse-BFS flag downstream Jira issues in real time.
   - Open either seeded Jira issue → expand **`VeriGate Gate & Provenance`** panel → click **`Post ADF Verdict`** to post a structured Atlassian Document Format verdict comment onto the issue.

6. **Test Rovo Agent (`Ask Rovo → VeriGate FinTech Auditor`)**
   - Open **Ask Rovo**, choose **`VeriGate FinTech Auditor`**, and prompt:
     - `"Audit PAY-101 against FinTech policies"`
     - `"Find release bottlenecks and wave schedule"`

---

## 2. Running the Local FinTech Demo Service & Connecting External Agents (OpenCode / IDE + MCP)

VeriGate does **not** require a separate Bitbucket repository—your code can sit in GitHub or locally while connecting via MCP or the Workbench.

### Run the Demo Service Tests Locally
```bash
cd demo-fintech-payments-service
npm test
```
Notice **both** `settle.js` and `webhook.js` pass `npm test`, demonstrating why unit tests alone cannot guarantee PCI-DSS 4.0 / SOC 2 compliance.

To reset `src/webhook.js` and `package.json` back to the pre-fix state between demo rehearsals:
```bash
npm run reset:buggy
```

### Connecting OpenCode via VeriGate's Forge MCP Server (`rovo:mcp`)

> **Important:** `https://mcp.atlassian.com/v2/mcp` only exposes Atlassian's built-in Jira/Confluence tools. Custom Forge `rovo:mcp` tools live on your app's dedicated Forge MCP endpoint:
> `https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`

1. **Enable External MCP Tool Exposure in Atlassian Admin (One-Time Site Setting):**
   - Go to **Atlassian Administration (`https://admin.atlassian.com`) → Apps → Sites → [Your Site] → Connected apps**.
   - Click **VeriGate** → **View app details** (because `manifest.yml` declares `app.compatibility`, Jira and Confluence share a single unified installation!) → scroll to **Tools** → under **Expose tools to MCP-compatible apps**, click **Enable tools**.
2. **Use the included root `opencode.json` + `.opencode/skills/verigate-fintech-coding/SKILL.md` (already configured in `codegeist26/`):**
   Because OpenCode anchors its project root to `.git` (`codegeist26/`), root `opencode.json` wires **`verigate-mcp`** (`https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`) and **`atlassian-rovo`** (`https://mcp.atlassian.com/v2/mcp`) AND locks `permission.edit` so OpenCode can **only** write inside `demo-fintech-payments-service/` (VeriGate's product source under `src/`, `manifest.yml`, `tests/` stays strictly read-only!).
   If adding manually via CLI:
   ```bash
   opencode mcp add verigate-mcp --url https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70
   opencode mcp add atlassian-rovo --url https://mcp.atlassian.com/v2/mcp
   ```
3. **Verify & Authorize via OAuth 2.1:**
   ```bash
   opencode mcp list
   ```
   Inside OpenCode, run `/mcps`, select **`verigate-mcp`** (and `atlassian-rovo`), and complete the browser OAuth 2.1 site selection prompt.
4. Prompt OpenCode inside `codegeist26` to follow `.opencode/skills/verigate-fintech-coding/SKILL.md` (testing via `npm --prefix demo-fintech-payments-service test`).

---

## 3. Running VeriGate Unit Tests (App Core & Platform)

```bash
npm test
forge lint
```
- `npm test` runs **18** deterministic unit tests covering ADF parsing, static code analysis, discrepancy detection, Reverse-BFS drift propagation, dependency impact, FinTech policy evaluation (`REGEX_CODE_GUARD`, fail-closed unknown rules), Minimum-Cut bottleneck solving, Conflict-Graph release waves, fencing-token locks, 4-eyes quorum, SHA-256 chain verification, Merkle roots/proofs, and MCP policy compilation.
