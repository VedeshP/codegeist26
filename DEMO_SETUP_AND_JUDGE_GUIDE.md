# VeriGate judge walkthrough

[Source code](https://github.com/VedeshP/codegeist26) · Codegeist 2026 · Apps for Specialized Industries

## Install and try the example

> **Production Installation Link (Jira + Confluence):**  
> [Install VeriGate on Atlassian Cloud](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence)

1. A site administrator opens the **[Production Installation Link](https://developer.atlassian.com/console/install/9815aba8-88f3-40b8-9466-80f4015bae70?signature=AYABeJidCjAXlErOI5oZara61sYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBm0e0HILUbeECdG9pfdfmKQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDEW9Ij8NwrzUz4VP3AIBEIA74eB0yDDjXe%2BJ%2FPWRs3V55gX7wts1gb3Yuiav040B%2BEcT2vP629Kd5kXaWvRxgt%2BDtJgDfzhLOShDx8sAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGFJdZjmj8c5DaMcv%2F7WDB0AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMziF5plZBTfFlVKOTAgEQgDtmBADYLimX1zenSpz3orjNzJt0WpHKydemf81shikMBe%2BFVgnj2keNQgxvonw8bxmVrOSsQBTGk22ihAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdsIf%2BFFVgdJpYAv2lH%2BZu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwJQk%2FYx6vy%2F5%2BFUYACARCAO3Cq8%2Fj7s9vFULHi1DBuifPN319z26KjFcQzSgrBwaBjxl6ybunWS4o8QfvflRgCAcaLPs27ZZBPN7AzAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIsiy4G8b7bTRZrE23IvMYj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI1wigqff2iCNop%2BldqnkVD05DJIPa3f2aJJVjsV%2BaZbUNREmKg0azGSB2RUenxNB6TmXsit1UfVZL%2BLEW%2FdSHPVi4%3D&product=jira&product=confluence)** and selects a Jira + Confluence Cloud test site. Rovo and MCP are optional.
2. Open Jira → Apps → VeriGate. Select **Try the example** and **Check the agent submission**.
3. PAY-102 shows the webhook line containing the card field, the dependency finding and the claims that conflict with the code.
4. Select **Apply webhook fix**. The corrected code still requires independent review.
5. Select **Simulate peer review**, then **Update policy to v4**. The code digest stays the same. The decision changes from PASS to HOLD.
6. Select **Recheck the same code**, then **Renew peer review**. Select any flowchart node to compare decisions. Replay is safe. The example uses in-memory fixtures and never writes reviews to Jira.

## Verify live behavior separately

Use a dedicated test project and synthetic data. Two different Jira editors are required for live approval.

1. Create a payment task labeled payments with acceptance criteria. In Confluence open the policy byline, enter the exact issue key and select **Link policy to issue**.
2. In **Verify change**, enter that key. Paste the fixed demo webhook and its package.json. Submit and compare the returned digest to the one in Jira.
3. Have a second editor inspect the submitted code and test results, open the Jira issue panel and click **Confirm tests and approve**. The reviewer attests to checking the evidence. VeriGate does not run CI.
4. Edit the linked policy and publish. Allow the asynchronous event to complete and refresh Jira. Check for a stale decision. Resubmit the same code and renew review.
5. A Jira administrator can open **Overview** and **Evidence** to review historical activity and release planning. Use **Refresh** if realtime delivery is delayed.

## Local demo

From the repository root, run `npm test` after installing the root dependencies as described in the README. In `demo-fintech-payments-service` run `npm test`. The default webhook is fixed. To show why functional tests alone are insufficient, use a clean demo copy and run `npm run reset:buggy`, then `npm test`, then `npm run apply:fix` and `npm test`. These scripts replace the demo webhook and package.json. Use only synthetic data.

### Connecting OpenCode via VeriGate's Forge MCP Server (`rovo:mcp`)

> **Important:** `https://mcp.atlassian.com/v2/mcp` only exposes Atlassian's built-in Jira/Confluence tools. Custom Forge `rovo:mcp` tools live on your app's dedicated Forge MCP endpoint:
> `https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`

1. **Enable External MCP Tool Exposure in Atlassian Admin (One-Time Site Setting):**
   - Go to **Atlassian Administration (`https://admin.atlassian.com`) → Apps → Sites → [Your Site] → Connected apps**.
   - Click **VeriGate** → **View app details** (because `manifest.yml` declares `app.compatibility`, Jira and Confluence share a single unified installation!) → scroll to **Tools** → under **Expose tools to MCP-compatible apps**, click **Enable tools**.
2. **Use the included root `opencode.json` + `.opencode/skills/verigate-fintech-coding/SKILL.md` (already configured in `codegeist26/`):**
   Because OpenCode anchors its project root to `.git` (`codegeist26/`), root `opencode.json` wires **`verigate-mcp`** (`https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70`) and **`atlassian-rovo`** (`https://mcp.atlassian.com/v2/mcp`) AND locks `permission.edit` so OpenCode can **only** write inside `demo-fintech-payments-service/` (VeriGate's product source under `src/`, `manifest.yml`, `tests/` stays strictly read-only!).
   If adding manually via CLI:
   ```bash
   opencode mcp add verigate-mcp --url https://mcp.atlassian.com/forge/9815aba8-88f3-40b8-9466-80f4015bae70
   opencode mcp add atlassian-rovo --url https://mcp.atlassian.com/v2/mcp
   ```
3. **Verify & Authorize via OAuth 2.1:**
   ```bash
   opencode mcp list
   ```
   Inside OpenCode, run `/mcps`, select **`verigate-mcp`** (and `atlassian-rovo`), and complete the browser OAuth 2.1 site selection prompt.
4. Prompt OpenCode inside `codegeist26` to follow `.opencode/skills/verigate-fintech-coding/SKILL.md` (testing via `npm --prefix demo-fintech-payments-service test`).

---
