---
name: verigate-fintech-coding
description: Enforces demo-only scope inside demo-fintech-payments-service/ while running the reproducible VeriGate MCP governance workflow from the codegeist26 repository root.
---

# VeriGate FinTech Demo Coding Skill (Strict Scope Guard)

Because OpenCode resolves the Git repository root to `codegeist26/`, you MUST obey these workspace boundaries at all times:

## 1. Strict Workspace & Write Boundary
- **ONLY** inspect and modify FinTech application code inside:
  - `demo-fintech-payments-service/src/*`
  - `demo-fintech-payments-service/test/*`
  - `demo-fintech-payments-service/package.json`
- **NEVER** modify, patch, or delete VeriGate's Forge app source code (`src/`, `manifest.yml`, `tests/`, `skills/`, `.opencode/`, `opencode.json`, `package.json`). Write permissions outside `demo-fintech-payments-service/` are explicitly denied.
- **NEVER** modify `demo-fintech-payments-service/scripts/*` or skill files.

## 2. Required Tool Execution Sequence
1. **Discover Policy Context (`vg-discover-policies`):**
   - Call `verigate-mcp` tool `vg-discover-policies` with `{ "issueKey": "<ACTIVE_JIRA_ISSUE_KEY>" }`.
   - Note active Policy IDs (`PCI-4.0-LOG`, `PCI-4.0-DEP`, `PCI-4.0-IDEM`, `SOC2-CC8.1-4EYES`, `DORA-SOX-FREEZE`), Jira AC, active semantic locks, and Teamwork Graph links.
2. **Acquire Semantic Intent Lock (`vg-acquire-lock`):**
   - Call `vg-acquire-lock` with `{ "resourceKey": "SVC-PAYMENTS", "issueKey": "<ACTIVE_JIRA_ISSUE_KEY>", "agentId": "opencode-fintech-agent" }`.
   - If `collision: true`, STOP immediately and report the conflicting `holderId` and `fencingToken`.
3. **Edit ONLY `demo-fintech-payments-service/` Files (When Remediating):**
   - Route PAN/card numbers through `maskPan()` from `demo-fintech-payments-service/src/settle.js`; never log raw `cardNumber`, `pan`, `cvv`, `ssn`, or `routingNumber`.
   - Remove banned packages (`crypto-js`, `request`, `node-serialize`, `eval-vm`) from `demo-fintech-payments-service/package.json` and use built-in `node:crypto`.
   - Enforce an explicit `idempotencyKey` deduplication check.
   - Read secrets from `process.env`, never hardcode `'demo-secret'`.
4. **Run Demo Service Tests:**
   - Always execute:
     ```bash
     npm --prefix demo-fintech-payments-service test
     ```
5. **Submit Raw Code & Package Manifest to VeriGate (`vg-submit-rationale-gate`):**
   - Pass exact contents of the modified file (`codeSnippet`) and `demo-fintech-payments-service/package.json` (`packageJson`), `modifiedFiles`, flags, and concise `rationale`.

## 3. Reproducible 5-Line Output Contract
End every response with:
- **Jira Issue:** `<issueKey>`
- **Lock Status:** Acquired / Collision (`fencingToken=#...`)
- **Code Changes:** `<files>` (`<packages added/removed>`)
- **Tests:** `<pass/fail>`
- **VeriGate Gate & Provenance:** `<decision>` | `Entry <provenanceEntryId>` | `Hash <provenanceEntryHash>` | `Merkle <ledgerMerkleRoot>`
