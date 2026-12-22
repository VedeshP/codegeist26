---
name: verigate-fintech-coding
description: Reproducible FinTech coding workflow for OpenCode / IDE agents paired with VeriGate MCP tools (vg-discover-policies, vg-acquire-lock, vg-submit-rationale-gate, vg-solve-waves-bottlenecks).
---

# VeriGate FinTech Coding & Provenance Skill

Use this workflow whenever modifying payment or settlement code in `demo-fintech-payments-service/`:

## Required Tool Execution Sequence

1. **Discover Policy Context (`vg-discover-policies`)**
   - Pass `{ "issueKey": "<ACTIVE_JIRA_ISSUE_KEY>" }`.
   - Record every active Policy ID and Jira Acceptance Criterion returned.

2. **Acquire Semantic Intent Lock (`vg-acquire-lock`)**
   - Pass `{ "resourceKey": "SVC-PAYMENTS", "issueKey": "<ACTIVE_JIRA_ISSUE_KEY>", "agentId": "opencode-fintech-agent" }`.
   - If `collision: true`, **STOP immediately**, report the active `holderId` and `fencingToken`, and do not edit files in `src/`.

3. **Implement or Remediate Code**
   - Ensure zero unmasked `cardNumber`, `pan`, `cvv`, `ssn`, or `routingNumber` appears in `console.*` / `logger.*` calls — always route card numbers through `maskPan()` from `src/settle.js`.
   - Never add or retain banned packages (`crypto-js`, `request`, `node-serialize`, `eval-vm`) in `package.json`; use built-in `node:crypto`.
   - Enforce an explicit `idempotencyKey` deduplication guard on every payment/webhook handler.
   - Avoid hardcoded secrets such as `'demo-secret'`; read keys from `process.env`.

4. **Run Unit Tests & Submit Raw Code to VeriGate (`vg-submit-rationale-gate`)**
   - Execute `npm test` in `demo-fintech-payments-service/`.
   - Call `vg-submit-rationale-gate` including:
     - `issueKey`
     - `modifiedFiles` (CSV, e.g., `"/payments/webhook.js"`)
     - `codeSnippet` (full modified JS source file)
     - `packageJson` (full `package.json` text)
     - `hasIdempotencyProof`, `maskingVerified`, `hasTestEvidence`
     - `rationale` (concise explanation of *why* dependencies/helpers changed)

5. **Output Format Contract (Reproducible Demo Output)**
   Present a concise 5-line summary block:
   - **Jira Issue:** `<issueKey>`
   - **Lock Status:** Acquired / Collision (`fencingToken=#...`)
   - **Code Changes:** `<files>` (`<packages added/removed>`)
   - **Tests:** `<pass/fail>`
   - **VeriGate Gate & Provenance:** `<decision>` | `Entry <provenanceEntryId>` | `Hash <provenanceEntryHash>` | `Merkle <ledgerMerkleRoot>`
