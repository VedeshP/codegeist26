# VeriGate · Payment change readiness

VeriGate helps payment engineers review AI-assisted code against Jira requirements, linked Confluence policy versions and independent review evidence. It flags risky logging and replay patterns, and explains when a previous review is stale. It is an advisory engineering tool. It does not enforce merges or certify compliance.

**[Judge walkthrough and submission checklist](DEMO_SETUP_AND_JUDGE_GUIDE.md)** · [Data handling](PRIVACY.md)

## Try PAY-102

Open VeriGate in Jira, choose **Try the example**, then **Check the agent submission**. Select any step to inspect its source and evidence. The example uses the same analyzer and decision logic as live submissions, with simulated approvals and policy changes. No site records are created by the walkthrough.

```mermaid
flowchart TD
  A["PAY-102 · Webhook submission"] -->|Scan code and dependencies| B{"Violations?"}
  B -->|Yes| C["BLOCKED · Show findings"]
  C -->|Fix this webhook| A
  B -->|No| D{"Current evidence and peer review?"}
  D -->|Missing| E["HOLD · Await evidence"]
  E -->|Reviewer confirms tests| D
  D -->|Yes| F["PASS · Ready for team review"]
  F -->|Linked policy changes| G["HOLD · Review expired"]
  G -->|Recheck unchanged code| D
```

## Run locally

Use Node 24 and npm. From the repository root run `npm ci --legacy-peer-deps`, `npm test`, and `npm --prefix demo-fintech-payments-service test`. The payment example starts fixed. The optional reset and fix scripts overwrite the demo webhook and its package manifest.

## Live workflow

- Submit sanitized JavaScript or TypeScript against a real editable Jira issue. Rovo and MCP use the same verification service as the workbench.
- Link a policy using the Confluence byline and a specific Jira key. Policy revision events trigger revalidation. Page text does not automatically become executable rules.
- A different Jira editor checks tests and the code digest before approving in the issue panel. Test confirmation is a human attestation. No submitted code runs inside Forge.
- Administrators can inspect evidence, configure custom policies and review release waves. Only passing tickets with resolved dependencies are scheduled.
- Teamwork Graph augments Rovo discovery with available assignments and related work. Graph export is disabled.

## Boundaries

The parser recognizes direct console and logger arguments, selected masking calls and matching replay-store operations. It cannot prove data flow, durable payment atomicity, correct masking implementations or CI success. The history is hash chained inside the installation. It has no independent external anchor. Use a dedicated test site with synthetic data for evaluation.
