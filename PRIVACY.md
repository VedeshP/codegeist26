# VeriGate Privacy & Data Handling Policy

**Effective Date:** December 21, 2026  
**Product:** VeriGate (Atlassian Forge Application)

## 1. Runs on Atlassian Architecture
VeriGate is built natively on **Atlassian Forge** using Atlassian-hosted Node.js compute, **Forge SQL**, **Forge Events**, **Forge Realtime**, and **Atlassian Rovo / Teamwork Graph**.

* **Zero External Data Egress:** VeriGate does not transmit, store, or process Jira, Confluence, or user data on any external third-party servers.
* **Tenant Isolation & Data Residency:** All governance metadata, semantic intent locks, quorum approvals, and SHA-256 provenance ledger entries are persisted inside your Atlassian-managed Forge SQL database scoped strictly to your site installation.

## 2. Data Accessed & Permissions
VeriGate requests only the OAuth 2.0 scopes declared in `manifest.yml` required to:
* Read Jira work items, Acceptance Criteria, and issue links, and post structured compliance verdict comments when requested by a user.
* Read and optionally seed Confluence FinTech ADR/Policy pages and detect page revision drift.
* Query Atlassian Teamwork Graph context (`requestTeamworkGraph`) on behalf of the active user (`asUser()`) and optionally publish audit verification documents via `graph:connector` when explicitly enabled by a site administrator.

## 3. Data Retention & Removal
Uninstalling VeriGate from your Atlassian site removes access immediately and triggers Atlassian's standard Forge installation storage cleanup lifecycle.

## 4. Support Contact
For questions or support requests, open an issue in the project repository (`https://github.com/VedeshP/codegeist26`) or contact `vedeshskp@gmail.com`.
