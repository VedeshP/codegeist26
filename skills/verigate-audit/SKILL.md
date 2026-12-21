---
name: verigate-audit
description: Audit FinTech Jira work items against PCI-DSS 4.0, SOC 2 CC8.1, and DORA/SOX controls, verify context provenance, and schedule conflict-free release waves.
allowed-tools: vg-discover-policies vg-acquire-lock vg-submit-rationale-gate vg-solve-waves-bottlenecks
---

# VeriGate FinTech Context & Compliance Audit Playbook

Follow this exact deterministic sequence whenever auditing a Jira work item, planning a release wave, or preparing an AI coding change in a FinTech codebase:

1. **Discover Active Policies & Context (`vg-discover-policies`):**
   - Call `vg-discover-policies` with the `issueKey` (e.g., `PAY-101`).
   - Inspect returned Acceptance Criteria clauses, linked FinTech policies (`PCI-4.0-LOG`, `PCI-4.0-DEP`, `PCI-4.0-IDEM`, `SOC2-CC8.1-4EYES`, `DORA-SOX-FREEZE`), active semantic locks, and Teamwork Graph context.
2. **Coordinate Concurrency (`vg-acquire-lock`):**
   - Before proposing code or spec mutations on a shared service or ADR, call `vg-acquire-lock` with `resourceKey` and `issueKey`.
   - If a collision is returned, report the conflicting holder and `fencingToken` immediately instead of proceeding blindly.
3. **Verify Provenance & Policy Gate (`vg-submit-rationale-gate`):**
   - Submit the structured change rationale (`modifiedFiles`, `addedPackages`, `hasIdempotencyProof`, `hasTestEvidence`, `maskingVerified`) to seal an immutable SHA-256 entry in the VeriGate provenance ledger.
4. **Optimize Release Execution (`vg-solve-waves-bottlenecks`):**
   - When evaluating multiple tickets for release, run `vg-solve-waves-bottlenecks` to surface Minimum-Cut bottleneck blockers and parallel-safe Release Waves.

Refer to `references/fintech-controls.md` for exact FinTech policy IDs and severity rules.
