# VeriGate submission draft

## Pitch

A payment webhook can pass its functional tests and still log a customer's card number. VeriGate helps payment engineering teams catch that gap, compare agent claims with code and see when a policy change has made an approval stale.

## Category and technology

Apps for Specialized Industries · Finance

The Jira workbench and issue panel use Forge UI Kit. Rovo actions and MCP tools share a verification service with the workbench. Forge SQL holds evidence and decisions. Confluence events queue policy updates. The Teamwork Graph query adds the user's assigned work to policy discovery when available. The app checks code patterns and records peer attestations. It does not certify regulatory compliance or prevent a merge.

## Recording plan

| Time | Scene |
| --- | --- |
| 0:00–0:25 | Run the functional test with the buggy fixture in a demo copy. Show the raw log statement using synthetic data. |
| 0:25–1:15 | Open the interactive PAY-102 example. Identify the flagged line, dependency and agent claim. Clearly label the simulation. |
| 1:15–2:05 | Fix the same webhook, show the independent review hold and approve the simulated review. |
| 2:05–2:40 | Switch to policy v4. Compare identical code digests on either side of the change. Recheck, renew review and inspect history. |
| 2:40–3:40 | On a real test issue show MCP discovery, a submission and the matching Jira verdict. Show Confluence and a second editor if verified. |
| 3:40–4:15 | Show Rovo explaining the decision, including retrieved relationships if available. Close with the evidence history. |

## Before submitting

- [ ] Confirm Forge login, authenticated lint, deployment and installation on a fresh test site. Resolve any manifest version mismatch against the official Forge manifest reference.
- [ ] Exercise two real reviewer identities, linked Confluence edits, Jira permissions and independent test confirmation. Verify duplicate and concurrent events on Forge SQL.
- [ ] Verify each bonus integration live before claiming it. Check that restricted material stays within the intended test audience.
- [ ] Add the production distribution link and public YouTube URL to Devpost. Test both outside the developer account. Include the judge guide.
- [ ] Select verified bonus categories, submit the form and retain the tested deployment for judging.
