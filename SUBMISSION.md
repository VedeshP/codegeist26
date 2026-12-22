# VeriGate · Codegeist 2026

**Category** · Apps for Specialized Industries — Finance

## The problem

A payment engineering lead needs to answer two questions before a release. Did the implementation follow the team’s safeguards? Does the approval still cover the requirements in effect today?

In our example, both the risky and corrected webhooks pass the same two functional tests. The risky handler also writes a synthetic card number to a log. Later, a policy revision changes the review decision even though the corrected code stays exactly the same.

## What we built

VeriGate checks JavaScript and TypeScript payment changes in Jira and through AI coding tools. Engineers can inspect flagged lines, compare agent claims with the submitted implementation and ask a different Jira editor to review the test evidence. A new version of a linked policy brings affected work back for review.

[Run PAY-102](README.md#try-pay-102) to compare all six decisions, or [test a live issue](README.md#test-on-jira) with two editors.

## How Forge connects the workflow

Jira UI Kit surfaces the findings and independent review. A Confluence byline links a policy to an explicit Jira issue. Product events queue context updates, Forge SQL retains evidence and Forge Realtime signals views to refresh. A shared decision engine evaluates the current submission and its review history.

## Bonus integration details

- **Agents.** The VeriGate FinTech Auditor uses a reusable Rovo skill and four actions to retrieve policy context, coordinate edits, submit evidence and examine release blockers. Approval stays with a human reviewer in Jira.
- **Atlassian MCP.** Coding clients can use the same four actions through the app’s MCP module. A developer can start with the Jira requirements, submit code from the editor and inspect the resulting decision in Jira.
- **Teamwork Graph.** Policy discovery queries the signed-in user’s assigned Jira work and compares it with linked issues. This helps the reviewer see related assignments. The graph is used for context retrieval only.

## Scope

This is an engineering review aid. The guided example simulates peer identities and policy changes. Live submissions use human test confirmation. Automated checks cannot establish regulatory compliance or guarantee safe payment processing.

[Installation and evaluation guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) · [Data handling](PRIVACY.md) · [Source and tests](README.md#developer-verification)
