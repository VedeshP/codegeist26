import api, { route } from '@forge/api';

/**
 * Fetches cross-product context for a Jira issue or user from Atlassian Teamwork Graph
 * via requestTeamworkGraph(), enriching with Jira REST v3 links when needed.
 */
export async function fetchTeamworkContext({ issueKey = null, accountId = null, useAppAuth = false } = {}) {
  const client = useAppAuth ? api.asApp() : api.asUser();
  const result = {
    source: 'teamwork-graph',
    userWorkItems: [],
    linkedIssues: [],
    errors: []
  };

  // 1. Query Teamwork Graph Curated Query (user assigned items across Jira)
  if (accountId && !useAppAuth) {
    try {
      const userAri = accountId.startsWith('ari:')
        ? accountId
        : `ari:cloud:identity::user/${accountId}`;

      const query = `
        query VeriGateUserContext($userId: ID!) {
          atlassianUserAssignedJiraWorkItems(userId: $userId, first: 10) {
            edges {
              node {
                ... on JiraWorkItem {
                  id
                  key
                  summary
                  status {
                    name
                  }
                }
              }
            }
          }
        }
      `;
      const twgRes = await client.requestTeamworkGraph(query, { userId: userAri });
      if (!twgRes.ok) result.errors.push('Teamwork Graph unavailable. Jira context only.');
      if (twgRes.ok) {
        const json = await twgRes.json();
        const edges = json?.data?.atlassianUserAssignedJiraWorkItems?.edges || [];
        result.userWorkItems = edges
          .map((e) => e?.node)
          .filter(Boolean)
          .map((n) => ({
            id: n.id,
            key: n.key,
            summary: n.summary,
            status: n.status?.name || 'Unknown'
          }));
        if (json?.errors?.length) {
          result.errors.push(...json.errors.map((e) => e.message));
        }
      }
    } catch (err) {
      result.errors.push(err?.message || 'Teamwork Graph query skipped');
    }
  }

  // 2. Fetch live Jira issue details + remote/issue links for immediate gate context
  if (issueKey) {
    try {
      const issueRes = await client.requestJira(
        route`/rest/api/3/issue/${issueKey}?fields=summary,status,labels,issuelinks,description,reporter,creator`
      );
      if (issueRes.ok) {
        const issue = await issueRes.json();
        result.issue = {
          id: issue.id,
          key: issue.key,
          summary: issue.fields?.summary,
          status: issue.fields?.status?.name,
          labels: issue.fields?.labels || [],
          description: issue.fields?.description || null,
          authorId: issue.fields?.reporter?.accountId || issue.fields?.creator?.accountId || null
        };
        result.linkedIssues = (issue.fields?.issuelinks || [])
          .map((l) => l.outwardIssue || l.inwardIssue)
          .filter(Boolean)
          .map((linked) => ({
            key: linked.key,
            summary: linked.fields?.summary,
            status: linked.fields?.status?.name
          }));
      }
    } catch (err) {
      result.errors.push(err?.message || 'Jira context lookup skipped');
    }
  }

  return result;
}
