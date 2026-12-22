<div align="center">

# VeriGate

**Does yesterday’s approval still cover today’s payment policy?**

Codegeist 2026 · Apps for Specialized Industries · FinTech

[Try PAY-102](#try-pay-102) · [Run the experiment](#run-the-experiment) · [Test on Jira](#test-on-jira) · [Explore the architecture](#inside-verigate) · [Judge guide](DEMO_SETUP_AND_JUDGE_GUIDE.md)

</div>

A payment webhook passes both functional tests. It also writes a customer’s card number to the application log. The tests checked that the webhook accepted the transaction. Nobody asked what it printed.

VeriGate gives payment engineers a way to check an AI-generated change against the Jira task, the linked Confluence policy and the evidence a peer reviewed. It flags the risky line, explains the next action and remembers **which version the reviewer approved**.

![A payment webhook fails the log check, gets fixed and approved, then returns for review when the policy changes.](docs/decision-flow.svg)

**[Download the animated decision map](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/decision-flow.html)** · [View source](docs/decision-flow.html)

Follow the moving indicator through both review cycles. Open the downloaded file for pause, replay and step controls. The complete route stays visible with reduced motion enabled.

## One webhook, two policy versions

![Six decisions for PAY-102. The policy changes in step four.](docs/pay-102.svg)

**[Download the interactive flowchart](https://github.com/VedeshP/codegeist26/raw/refs/heads/main/docs/pay-102.html)** · [View its source](docs/pay-102.html)

Open the downloaded HTML in a browser. Select any decision or use the arrow keys to compare the code, fingerprints and findings. Everything runs offline using snapshots from the same engine as the Jira example.

These are results from the [runnable PAY-102 example](src/core/walkthrough.js). Compare **Peer approval** and **Policy revision**.

| PAY-102 | Code fingerprint | Policy | Decision | What changed |
| --- | --- | --- | --- | --- |
| Agent submission | `e35fd055665c` | v3 | 🔴 **BLOCKED** | Line 11 logs the raw card field. The agent claimed it was masked. |
| Corrected webhook | `cf7ea997bae8` | v3 | 🟠 **HOLD** | The developer fixed the code. A peer still needs to check the tests. |
| Peer approval | `cf7ea997bae8` | **v3** | 🟢 **PASS** | The review covers this submission and policy v3. |
| Policy revision | `cf7ea997bae8` | **v4** | 🟠 **HOLD** | The code is identical. The approval covers the previous policy. |
| Recheck | `cf7ea997bae8` | v4 | 🟠 **HOLD** | The code passes the automated checks. Review is still outstanding. |
| Renewed approval | `cf7ea997bae8` | v4 | 🟢 **PASS** | The peer confirms the evidence against v4. |

The code fingerprint covers the submitted files and package text. A separate review fingerprint includes the submitting account, issue context and policy versions. A reviewer can see why a decision changed even when the developer made no new commit.

## Try PAY-102

**In Jira Cloud** open **Apps → VeriGate Control Plane → Try the example → Check the agent submission**. If the app is not installed, see [site setup](#test-on-jira). You can also [run the example locally](#run-the-experiment) without Atlassian credentials.

1. **Inspect the finding.** Look for `event.pan` on line 11 of `webhook.js`. Compare it with the agent’s masking claim.
2. **Apply webhook fix** and **Simulate peer review**. Inspect the masked log field and the replay check. The decision moves through HOLD to PASS.
3. **Update policy to v4**. Select steps 3 and 4 in the interactive flowchart. Compare the code fingerprints and the decisions.
4. **Recheck the same code** and **Renew peer review**. Inspect the evidence history, then replay any step.

> The example runs the actual analyzer and readiness engine against in-memory fixtures. Policy edits and reviewer identities are simulated. Replaying it creates no Jira issues, Confluence pages or live approvals.

## Run the experiment

Use Node.js 24 and npm. From a fresh checkout run the following commands.

```sh
git clone https://github.com/VedeshP/codegeist26.git
cd codegeist26
npm ci --legacy-peer-deps
npm test
npm --prefix demo-fintech-payments-service test
```

Print the six decisions directly from the engine. To regenerate the [diagram and offline explorer](docs/build-walkthrough.mjs) after changing the fixtures, run `node docs/build-walkthrough.mjs`.

```sh
node --input-type=module -e "import { paymentWalkthrough } from './src/core/walkthrough.js'; console.table(paymentWalkthrough().map(({version,gate}) => ({issue:gate.issueKey, policy:version, code:gate.codeDigest.slice(0,12), decision:gate.decision})))"
```

**Expected sequence** · BLOCKED → HOLD → PASS → HOLD → HOLD → PASS

<details>
<summary><strong>Reproduce the passing-test paradox with the payment service</strong></summary>

The repository starts with the fixed implementation. Run these commands in a disposable checkout. The two state-switching scripts overwrite the sample webhook and its package manifest.

```sh
cd demo-fintech-payments-service
npm run reset:buggy
npm test
npm run apply:fix
npm test
cd ..
```

Both versions pass the two functional tests. The webhook test checks acceptance, transaction ID and the presence of a signature. The risky version also logs the synthetic card number. Compare the [functional assertions](demo-fintech-payments-service/test/payments.test.js) with the [scanner tests](tests/codeAnalyzer.test.js).

</details>

<details>
<summary><strong>Try a change outside the scripted example</strong></summary>

Paste this synthetic handler into **Verify change** on an editable payment issue. The raw field spans multiple lines.

```js
export function receive(event) {
  console.info(
    event.pan
  )
  return { accepted: true }
}
```

Expect a sensitive-log finding on line 3. Remove the logging call and resubmit on the same issue. The finding should disappear, while replay protection and independent review remain outstanding. See [regression cases](tests/readiness.test.js) for missing evidence, stale reviews, linked incidents and dependency cycles.

</details>

## Test on Jira

Use a dedicated test site and synthetic data. A site administrator needs the production installation link from the submission owner. Jira is required. Confluence enables the live policy-change workflow. Rovo and an MCP client are optional.

| Participant | Action | What to verify |
| --- | --- | --- |
| Site administrator | Install the app on Jira and connect Confluence on the same site if available. | **VeriGate Control Plane** appears in Jira Apps. |
| Engineer | Create a Jira task with the `payments` label and acceptance criteria. Use its actual key throughout. | The issue has a **VeriGate Gate & Provenance** panel. |
| Policy owner with Jira edit access | Open **VeriGate Policy Impact** on the Confluence page, enter the key and select **Link policy to issue**. | The issue panel lists the linked document version. |
| Engineer | In **Verify change**, submit the [fixed webhook](demo-fintech-payments-service/src/webhook.js) and [package manifest](demo-fintech-payments-service/package.json). | Check the returned digest in Jira. With the default policies and no other blockers, expect HOLD. |
| Different Jira editor | Inspect the code and test results, then select **Confirm tests and approve**. | Expect PASS for that reviewed version. |
| Policy owner | Publish a revision to the linked page. Allow the queued event to finish and refresh. | Expect HOLD. Resubmit the same code and renew the review. |

One account is enough for the guided example. Live approval requires a different editor from the submitter. Jira administrators can inspect the portfolio and evidence history. The [setup guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) covers authorization and optional OpenCode configuration.

## Inside VeriGate

The Forge app uses a shared decision engine across Jira and agent submissions. Confluence events update the context that engine evaluates.

![Jira and Rovo submissions meet Confluence policy changes in the shared Forge readiness engine.](docs/architecture.svg)

### What the decision means

| Decision | Trigger | Next action |
| --- | --- | --- |
| 🔴 **BLOCKED** | A blocking rule fired, such as a raw card field in a log or a dependency on the configured blocklist. | Fix the finding and resubmit. |
| 🟠 **HOLD** | Evidence is incomplete, context changed or a peer has yet to review the current version. | Supply missing evidence or request review. |
| 🟢 **PASS** | The configured checks and current peer review are satisfied. | Use the evidence in the team’s release process. |

A blocking finding takes precedence over a hold. The release planner also defers passing work if a prerequisite is missing, held, blocked or part of a cycle.

### Five payment engineering checks

| Check | Evidence examined | Important boundary |
| --- | --- | --- |
| Sensitive logging | JavaScript and TypeScript syntax trees, direct logger arguments and known masking calls | The scanner cannot trace every alias or verify a masking helper’s implementation. |
| Dependencies | Declared packages and recognized imports | The configured blocklist is a team policy. It does not assess every dependency. |
| Replay handling | A matching store check and write using an idempotency key | The pattern alone cannot establish durable, atomic settlement. |
| Independent review | Authenticated submitter, different reviewer, current evidence fingerprint and test confirmation | A human confirms the tests. Forge never executes submitted code. |
| Release restrictions | Linked open incidents and configured freeze context when available | Coverage depends on the relationships and metadata tracked by the app. |

The [default policy pack](src/db/fintechPolicies.js) uses internal rule IDs with regulatory references. VeriGate supports engineering review. A PASS does not certify compliance, authorize a payment or automatically merge a change.

### Agent and platform integrations

| Capability | What to try | Implementation |
| --- | --- | --- |
| **Rovo agent and skill** | Ask the VeriGate FinTech Auditor “Why is my payment issue on hold, and what does the reviewer need?” Include the real issue key. | [Agent skill](skills/verigate-audit/SKILL.md) · [Actions](src/rovo/actions.js) |
| **Atlassian MCP** | Discover policies before editing, reserve a resource and submit sanitized source from a coding client. Compare the returned decision with Jira. | [Tool definitions](manifest.yml) · [OpenCode setup](DEMO_SETUP_AND_JUDGE_GUIDE.md) |
| **Teamwork Graph** | Inspect the user’s assigned work and its overlap with linked Jira issues during policy discovery. | [Context retrieval](src/services/teamworkGraphService.js) |
| **Confluence and Forge events** | Publish a revision to a linked policy and trace which issues require a fresh review. | [Triggers](src/triggers/productEvents.js) · [Worker](src/workers/governanceWorker.js) |

<details>
<summary><strong>Four tools available to agents</strong></summary>

| Tool | Purpose |
| --- | --- |
| `vg-discover-policies` | Read the current decision, acceptance criteria, active checks and available work context. |
| `vg-acquire-lock` | Request an advisory editing reservation. |
| `vg-submit-rationale-gate` | Submit code and claims, then inspect findings and the recorded evidence hash. |
| `vg-solve-waves-bottlenecks` | Rank shared blockers and propose release waves. Jira administration is required. |

Agents cannot grant the independent approval. Reviewers confirm evidence in Jira. Teamwork Graph enriches discovery. Graph publication is disabled.

</details>

## Evidence, permissions and limits

- **Review freshness.** The [readiness engine](src/core/readiness.js) compares the current evidence fingerprint with the reviewed version. A linked document revision prompts re-evaluation. Policy owners still define executable rules.
- **History.** [Forge SQL records](src/db/ledgerRepository.js) link each entry to the preceding hash. The evidence explorer can verify the chain and inspect Merkle inclusion proofs. The history has no independent external anchor.
- **Data handling.** New verification records omit raw source and log snippets. They retain derived findings, digests, file paths and account metadata. Site-wide administrator views may include restricted-project metadata. Review the [privacy notes](PRIVACY.md) before connecting a site or external coding client.
- **Release planning.** [Graph algorithms](src/core/graphAlgorithms.js) rank shared blockers and schedule eligible work around dependencies and resource conflicts. These recommendations are advisory.

## Developer verification

The [Forge manifest](manifest.yml) declares the Jira and Confluence modules, Rovo tools, SQL storage, event consumers and runtime. The checked-in app ID belongs to this project. Contributors need access to that Forge app to deploy it. For an independent installation, register a separate app in a private checkout and update the MCP endpoint accordingly.

The local suite covers parsing, evidence freshness, review separation, concurrency logic, provenance and scheduling. Cloud installation, permission checks, realtime delivery and external clients require a Forge environment. See the [judge guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) for the end-to-end checks.

[Codegeist 2026 rules](https://codegeist2026.devpost.com/rules) · [Submission overview](SUBMISSION.md) · [MIT license](LICENSE) · [Tabler icon license](docs/ICONS-LICENSE.txt) · [Diagram Design controller license](docs/DIAGRAM-LICENSE.txt)
