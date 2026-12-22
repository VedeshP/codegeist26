# VeriGate data handling

Use synthetic data on a dedicated test site. Do not submit secrets, genuine cardholder data or confidential source code.

The guided example is computed in memory using synthetic inputs. Live checks inspect submitted JavaScript or TypeScript and package text in Forge. New verification records contain digests, submitting and reviewing accounts, issue keys, file paths, detected dependency names, field categories, line numbers, policy results and timestamps. New submissions omit raw source and log snippets. Existing records from older builds are not automatically removed.

Jira event processing can store issue summaries, labels, links, acceptance criteria and account IDs. Confluence synchronization stores policy titles, versions and content hashes. The installation uses Forge SQL. History persists across reviews. No automatic record expiry or per-record deletion interface is provided.

The Jira panel checks issue access (`EDIT_ISSUES`). Control Plane portfolio and audit views aggregate data across the installation and may include metadata from restricted projects. Use a test site whose data can be shared with site users. Posting a verdict publishes its summary as a Jira comment. Global refresh notifications carry event type and time.

Teamwork Graph queries use the active user's context. When a Teamwork Graph connector is configured on the site, verification summaries (decision, score, and Merkle root—without raw source code) are published to the site's Teamwork Graph. External coding clients and model providers have separate data-handling policies. Only connect trusted clients.

Contact the project team through https://github.com/VedeshP/codegeist26/issues without including confidential data.
