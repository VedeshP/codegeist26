<div align="center">

# VeriGate

**Release readiness for AI-assisted payment engineering**

Atlassian Codegeist 2026 · Apps for Specialized Industries · Financial Services

[Install on Atlassian Cloud](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence) · [Try the example](#try-pay-102) · [Inspect a decision](#what-changed-on-pay-102) · [Connect an agent](#work-with-rovo-and-mcp) · [Run locally](#run-locally) · [Judge guide](DEMO_SETUP_AND_JUDGE_GUIDE.md)

</div>

A coding agent adds a retry handler for failed card settlements. Both functional tests pass. The handler also logs a customer’s card number, uses a banned package and could process the same transaction twice.

The engineer fixes the code. A peer approves it. **Then someone updates the payment policy in Confluence. Does that approval still count?**

VeriGate brings the answer into Jira. It connects the requirements a developer received, the implementation an agent submitted, the policy version a peer reviewed and the other changes waiting to ship. When any of that evidence goes stale, the team can see what needs another look.

## Try PAY-102

| Start here | What you can do | What you need |
| --- | --- | --- |
| **[Play the decision map](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/decision-flow.html)** | Follow the webhook through failure, repair, approval and a policy revision. Pause or step through either review cycle. | A browser |
| **[Inspect the evidence](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/pay-102.html)** | Select any of six decisions. Compare source lines, policy versions and review fingerprints. | A browser |
| **[Run the engine](#run-locally)** | Recompute the six decisions and run the regression tests. | Node.js and npm |
| **[Try a real Jira issue](#test-on-jira)** | Submit your own sanitized code, change a linked policy and renew a review. | A Forge installation and a test site |

Open either downloaded HTML file locally, without an Atlassian account. The map illustrates the workflow. The explorer uses snapshots from the [app’s decision engine](src/core/readiness.js).

![PAY-102 moves from a blocking log finding through code correction and peer approval. A policy revision sends it back for review.](docs/decision-flow.svg)

## What changed on PAY-102?

In Jira, open **Apps → VeriGate Control Plane → Try the example → Check the agent submission**. The guided example simulates the reviewers and policy revisions in memory. Replaying it leaves live Jira issues, Confluence pages and approval records untouched.

![Six stages of the payment webhook review. Policy v4 replaces v3 at step four.](docs/pay-102.svg)

**Compare steps 3 and 4.** Publishing policy v4 changes the review fingerprint while the code fingerprint stays the same.

| Step | Code fingerprint | Policy | Review fingerprint | Decision |
| --- | --- | --- | --- | --- |
| 3 · Peer approves | `cf7ea997bae8` | v3 | `a156cc88d8d5` | 🟢 PASS |
| 4 · Policy owner publishes an edit | `cf7ea997bae8` | v4 | `be7f3931dee2` | 🟠 HOLD |
| 5 · Engineer rechecks the code | `cf7ea997bae8` | v4 | `fe8cbedf4106` | 🟠 HOLD |
| 6 · Peer renews the review | `cf7ea997bae8` | v4 | `fe8cbedf4106` | 🟢 PASS |

These are 12-character prefixes from the [PAY-102 fixture](src/core/walkthrough.js). The review fingerprint covers the submitting account, the submitted evidence, Jira context, linked document versions and active policies. An automated recheck can establish what was scanned. Only a different reviewer can confirm the test evidence for that version.

## From one webhook to a release

A payment lead has three decisions to make. VeriGate keeps them separate.

### 1. Who else is editing this service?

The **VeriGate FinTech Auditor** retrieves the Jira acceptance criteria, configured policies, relevant editing reservations and linked work. Teamwork Graph adds the signed-in user’s assignments so the agent can identify related work.

Suppose one task changes settlement retries and another changes refund handling. Both touch `SVC-PAYMENTS`. The first agent can reserve that resource for 15 minutes. A conflicting write request on the second task returns the current holder and issue. The team can coordinate before both edits reach review.

Reservations are advisory. They use expiring leases and numbered fencing tokens. They cannot stop someone editing a file outside VeriGate.

### 2. Is the submitted change ready?

The agent can claim that it masked payment data. The parser can still find this argument on line 11 of the [buggy webhook](src/core/webhookExamples.js#L11).

```js
console.info(`Processing webhook cardNumber=${event.pan} tx=${event.txId}`);
```

The [corrected handler](demo-fintech-payments-service/src/webhook.js) logs a masked value and checks for a previously processed key before writing a result. VeriGate assesses [five default controls](src/db/fintechPolicies.js).

| Policy ID | Evidence checked | Action when the check fails |
| --- | --- | --- |
| `PCI-4.0-LOG` | Direct logger arguments, sensitive field names and recognized masking calls | Remove the raw field or mask it before logging. |
| `PCI-4.0-DEP` | Recognized imports and package declarations against the team’s blocklist | Replace the flagged dependency. |
| `PCI-4.0-IDEM` | A matching replay-store lookup and write using the idempotency key | Show how the handler recognizes and stores a processed request. |
| `SOC2-CC8.1-4EYES` | Different submitter and reviewer accounts, current review version and test confirmation | Ask another Jira editor to inspect the results and confirm the reviewed version. |
| `DORA-SOX-FREEZE` | Tracked open incidents and available freeze-window context | Resolve the incident or reassess the release restriction. |

**BLOCKED** takes precedence when a blocking rule fires. **HOLD** means a requirement, review or current evidence is missing. **PASS** means the configured checks and review are satisfied for this version.

The separate **Context Quality Score** measures completeness (40 points), connectedness (35) and freshness (25). A high score cannot cancel a blocking finding. [Read the evaluator](src/core/graphAlgorithms.js)

### 3. What can the team release together?

In **Overview → Release readiness**, Jira administrators can examine more than one issue at a time.

| Question | How VeriGate answers it |
| --- | --- |
| Which tickets depend on this policy? | A reverse breadth-first search follows dependency edges from a changed document to affected work. |
| Which blocker deserves attention first? | A greedy ranking favors blockers shared by more unresolved tickets, with severity contributing to the score. Fixing one shared blocker can still leave other checks outstanding. |
| Which changes can ship in parallel? | The scheduler orders prerequisites, separates shared services or policies and applies an impact budget to each wave. |
| Why was a passing change deferred? | Missing, held, blocked or cyclic prerequisites keep downstream work out of release waves. |

For example, if PAY-103 passes its checks but depends on a blocked PAY-102, neither enters the first wave. An independent passing change can still proceed. [See the scheduling tests](tests/readiness.test.js) and [portfolio implementation](src/db/graphRepository.js).

## Test on Jira

Use a dedicated test site with synthetic data. Install via the **[Production Installation Link](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence)** on Jira Cloud and Confluence on the same installation for policy revisions. Two Jira editors are needed for live approval. Rovo and an MCP client are optional.

<details open>
<summary><strong>Set up a payment task and a linked policy</strong></summary>

Create a Jira task titled **Retry failed card settlement webhooks**. Add the label `payments` and paste these lines into its description.

```text
1. Replaying a settlement must return the original result.
2. Payment logs must omit the full card number.
3. A second engineer must check the replay and logging tests.
```

Create a Confluence page titled **Settlement telemetry and retry policy**. Use this example policy text.

> Log the transaction reference and masked card suffix only. Store the result under the idempotency key before acknowledging a successful settlement. A reviewer must examine the replay test.

Open **VeriGate Policy Impact** on that page. Enter the actual Jira key and select **Link policy to issue**. Check the linked document version in the Jira panel. The link establishes which revision governs the task. Administrators configure executable checks separately in **FinTech Policy Pack**.

</details>

1. **Engineer** — Open **Verify change**. Submit the [fixed webhook](demo-fintech-payments-service/src/webhook.js) and [package manifest](demo-fintech-payments-service/package.json) against the new key. With the default rules and no other blockers, expect HOLD.
2. **Independent reviewer** — Open **VeriGate Gate & Provenance** on the issue. Compare the digest with the submission, examine the tests and select **Confirm tests and approve**. Expect PASS. **Post decision** adds the verdict to Jira as a comment.
3. **Policy owner** — Publish a change to the linked page. Let the Forge queue process it, then refresh Jira. Expect HOLD. Resubmit the same code and renew the review to restore PASS.
4. **Administrator** — Open **Overview → Provenance Ledger → Inspect Chain**. Follow the entry’s inclusion proof. The tamper simulation modifies an in-memory copy so you can see how verification responds without altering the stored history.

<details>
<summary><strong>Challenge the scanner with your own input</strong></summary>

Submit this handler on the same payment task. It contains a multiline log call.

```js
export function receive(event) {
  console.info(
    event.pan
  )
  return { accepted: true }
}
```

Expect a finding on line 3. Remove the log call and submit again. The raw-field finding disappears, but the handler still lacks replay protection. A successful fix for one rule does not clear the others.

</details>

## Work with Rovo and MCP

Use the [Rovo skill](skills/verigate-audit/SKILL.md) in VeriGate FinTech Auditor or connect an IDE client using the [OpenCode setup guide](DEMO_SETUP_AND_JUDGE_GUIDE.md). Replace PAY-102 with an accessible Jira issue. The guided example does not create that ticket.

> Inspect PAY-102. Which acceptance criteria apply, what work is related to mine, and what evidence is missing? Explain the current decision and cite the policy IDs. Leave the approval to a human reviewer.

| Tool | When to call it | Result |
| --- | --- | --- |
| `vg-discover-policies` | Before coding | Checklist, current decision, related assignments, locks and impact |
| `vg-acquire-lock` | Before editing a shared resource | Reservation token or collision details |
| `vg-submit-rationale-gate` | After preparing the code | Findings, decision, code digest and ledger reference |
| `vg-solve-waves-bottlenecks` | During release planning, as an administrator | Ranked blockers, scheduled waves and deferred work |

<details>
<summary><strong>Try two conflicting reservations and a disputed masking claim</strong></summary>

On a test site, call `vg-acquire-lock` for two different editable issues against the same resource before the first reservation expires. Substitute your real keys.

```json
{"issueKey":"PAY-101","resourceKey":"SVC-PAYMENTS"}
```

```json
{"issueKey":"PAY-102","resourceKey":"SVC-PAYMENTS"}
```

For a separate verification exercise, send this synthetic payload to `vg-submit-rationale-gate`. It writes a verification record on the selected test issue.

```json
{
  "issueKey": "PAY-102",
  "modifiedFiles": "/payments/webhook.js",
  "codeSnippet": "export function receive(event) { console.info(event.pan); }",
  "maskingVerified": true,
  "hasTestEvidence": true
}
```

Look for both `PCI-4.0-LOG` and `AGENT-DISCREPANCY`. The caller’s test flag cannot grant independent approval.

</details>

## Inside VeriGate

![Jira and Rovo submissions meet Confluence policy changes in the shared Forge readiness engine.](docs/architecture.svg)

The [Forge manifest](manifest.yml) connects Jira UI Kit, the Confluence byline, Rovo, MCP, SQL, product events and the asynchronous consumer. The app uses Atlassian-hosted compute and storage. No external model is required to evaluate the rules.

| Follow the request | Source |
| --- | --- |
| Extract Jira acceptance criteria and retrieve assigned work | [ADF parser](src/core/adf.js) · [Teamwork Graph service](src/services/teamworkGraphService.js) |
| Parse JavaScript or TypeScript and compare agent claims | [Code analyzer](src/core/codeAnalyzer.js) · [Agent actions](src/rovo/actions.js) |
| Bind a decision to the current issue, policies and submission | [Verification service](src/services/verification.js) · [Readiness engine](src/core/readiness.js) |
| Process Jira edits and Confluence revisions | [Event triggers](src/triggers/productEvents.js) · [Governance worker](src/workers/governanceWorker.js) |
| Coordinate editing and detect stale reviews | [Lease and review logic](src/core/concurrency.js) · [SQL persistence](src/db/concurrencyRepository.js) |
| Inspect historical evidence | [SHA-256 chain and Merkle proofs](src/core/provenance.js) · [Ledger repository](src/db/ledgerRepository.js) |

Forge Realtime signals views to reload. Jira and MCP verification share the same evaluation service. Teamwork Graph supplies assignment context for discovery and publishes audit summary documents via `graph:connector` when connected.

## Run locally

Use Node.js 24 and npm. From a fresh checkout run the following commands.

```sh
git clone https://github.com/VedeshP/codegeist26.git
cd codegeist26
npm ci --legacy-peer-deps
npm test
npm --prefix demo-fintech-payments-service test
```

Print the fingerprints and decisions shown above without Forge credentials.

```sh
node --input-type=module -e "import { paymentWalkthrough } from './src/core/walkthrough.js'; console.table(paymentWalkthrough().map(({version,gate:g}) => ({policy:version,code:g.codeDigest.slice(0,12),review:g.artifactVersion.slice(0,12),decision:g.decision})))"
```

**Expected sequence** · BLOCKED → HOLD → PASS → HOLD → HOLD → PASS

<details>
<summary><strong>Run the same functional tests against both webhook versions</strong></summary>

The checkout starts with the corrected implementation. In a disposable copy, run the commands below. Both scripts overwrite the sample webhook and its package manifest.

```sh
cd demo-fintech-payments-service
npm run reset:buggy
npm test
npm run apply:fix
npm test
cd ..
```

Both versions pass the two [functional tests](demo-fintech-payments-service/test/payments.test.js). The webhook test checks acceptance, transaction ID and the presence of a signature. Compare those assertions with the [analyzer tests](tests/codeAnalyzer.test.js), [review and release scenarios](tests/readiness.test.js) and [ledger integrity tests](tests/provenance.test.js).

</details>

### Developer verification

Regenerate the [six-stage figure and offline explorer](docs/build-walkthrough.mjs) with `node docs/build-walkthrough.mjs` after changing the example. Deploying to Forge requires access to the app ID in the manifest. For a separate development app, register a new app ID in a private checkout and update the MCP endpoint. Use the [judge guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) for site setup. Local tests do not exercise live cloud permissions, event delivery or agent authorization.

## Trust and scope

- **Evidence.** New verification records retain fingerprints and derived findings, including file paths and line numbers. They omit submitted source and raw log snippets. Hash chaining makes changes detectable relative to the stored history. There is no independent external anchor.
- **Access.** Jira panels check issue access. Administrator views aggregate installation-wide metadata, including potentially restricted projects. Use synthetic data and check [data handling](PRIVACY.md) before connecting an external client.
- **Interpretation.** These are engineering controls with regulatory references. Static analysis cannot prove durable payment atomicity or masking correctness. Reviewers attest to test results. VeriGate does not run submitted code, certify compliance or enforce merges.

[Submission overview](SUBMISSION.md) · [Codegeist 2026 rules](https://codegeist2026.devpost.com/rules) · [MIT license](LICENSE) · [Tabler icons](docs/ICONS-LICENSE.txt) · [Diagram Design](docs/DIAGRAM-LICENSE.txt)
