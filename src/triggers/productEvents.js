import { Queue } from '@forge/events';

const governanceQueue = new Queue({ key: 'verigate-governance-queue' });

/**
 * Handles Jira issue creation/update events (with ignoreSelf: true in manifest)
 * by enqueuing serialized async processing per issue key.
 */
export async function onJiraIssueEvent(event) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;

  await governanceQueue.push({
    body: {
      jobType: 'RECOMPUTE_ISSUE',
      issueKey,
      eventType: event.eventType || 'avi:jira:updated:issue',
      triggeredAt: new Date().toISOString()
    },
    concurrency: {
      key: `issue-${issueKey}`,
      limit: 1
    }
  });
}

/**
 * Handles Confluence page update events and enqueues incremental reverse-BFS drift propagation.
 */
export async function onConfluencePageUpdated(event) {
  const pageId = event?.content?.id;
  if (!pageId) return;

  await governanceQueue.push({
    body: {
      jobType: 'PROPAGATE_PAGE_DRIFT',
      pageId: String(pageId),
      triggeredAt: new Date().toISOString()
    },
    concurrency: {
      key: `page-${pageId}`,
      limit: 1
    }
  });
}
