# Agent Instructions — FinTech Payments Service (VeriGate Demo Repo)

Whenever an AI coding agent (OpenCode, Cursor, Claude Code, Rovo Dev) inspects or edits files in `demo-fintech-payments-service/`:

1. **Read & Follow Skill `.agents/skills/verigate-fintech-coding/SKILL.md` First.**
2. **Mandatory VeriGate MCP Protocol (when MCP tools are connected):**
   - Step 1: Call `vg-discover-policies` with the Jira `issueKey` (for example `PAY-102` or your seeded Jira key) to inspect live Acceptance Criteria, FinTech policies (`PCI-4.0-LOG`, `PCI-4.0-DEP`, `PCI-4.0-IDEM`, `SOC2-CC8.1-4EYES`, `DORA-SOX-FREEZE`), and Teamwork Graph context.
   - Step 2: Call `vg-acquire-lock` on `SVC-PAYMENTS` before modifying `src/settle.js` or `src/webhook.js`.
   - Step 3: Run `npm test` after every edit, then pass the **exact contents** of the modified file (`codeSnippet`) and `package.json` (`packageJson`) to `vg-submit-rationale-gate` — never pass claimed compliance booleans without submitting the actual code.
3. **Structured Output Contract:**
   Always end your engineering reply with:
   - `Issue Key`
   - `Lock Fencing Token`
   - `Modified Files & Packages`
   - `Unit Test Result`
   - `VeriGate Gate Decision & Sealed Entry Hash`
4. **Resetting for Rehearsal:**
   Run `npm run reset:buggy` inside `demo-fintech-payments-service/` to restore the reproducible pre-fix state (`src/webhook.js` logging raw PAN + `crypto-js` in `package.json`).
