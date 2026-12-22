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
- **Teamwork Graph.** Policy discovery queries the signed-in user’s assigned Jira work and compares it with linked issues via `requestTeamworkGraph`. Verification summaries also publish to Teamwork Graph via `graph:connector` (`graph.setObjects`) when connected on the site.

## Scope

This is an engineering review aid. The guided example simulates peer identities and policy changes. Live submissions use human test confirmation. Automated checks cannot establish regulatory compliance or guarantee safe payment processing.

[Install VeriGate](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence) · [Installation and evaluation guide](DEMO_SETUP_AND_JUDGE_GUIDE.md) · [Data handling](PRIVACY.md) · [Source and tests](README.md#developer-verification)
