import { sha256Hex } from './provenance.js';

/**
 * Recursively extracts clean plain text from an Atlassian Document Format (ADF) JSON tree.
 */
export function adfToPlainText(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'mention') return node.attrs?.text || '@user';
  if (node.type === 'status') return `[${node.attrs?.text || 'STATUS'}]`;
  if (node.type === 'inlineCard' || node.type === 'blockCard') return node.attrs?.url || '';
  if (node.type === 'hardBreak') return '\n';

  const prefix = node.type === 'taskItem'
    ? `[${node.attrs?.state === 'DONE' ? 'x' : ' '}] `
    : node.type === 'listItem'
      ? '- '
      : '';

  const children = Array.isArray(node.content)
    ? node.content.map(adfToPlainText).filter(Boolean)
    : [];

  const separator = node.type === 'tableRow' ? ' | ' : '';
  const body = `${prefix}${children.join(separator)}`;

  const blockTypes = new Set([
    'paragraph',
    'heading',
    'listItem',
    'taskItem',
    'blockquote',
    'codeBlock',
    'panel',
    'tableRow'
  ]);

  return blockTypes.has(node.type) ? `${body}\n` : body;
}

/**
 * Extracts structured Acceptance Criteria (AC) clauses from a Jira ADF description or plain text.
 * Supports taskItem checkboxes, bullet lists under "Acceptance Criteria", and AC-prefixed lines.
 */
export function extractAcceptanceCriteria(description) {
  const rawText = typeof description === 'string' ? description : adfToPlainText(description);
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const clauses = [];
  let inAcSection = false;

  for (const line of lines) {
    if (/^#{0,3}\s*(acceptance criteria|ac\b|requirements|compliance criteria)/i.test(line)) {
      inAcSection = true;
      continue;
    }
    if (inAcSection && /^#{1,3}\s+/.test(line)) {
      inAcSection = false;
    }

    const taskMatch = line.match(/^\[(x|X| )\]\s+(.+)$/);
    const bulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    const explicitAcMatch = line.match(/^AC[-_]?\d+[:.)]\s*(.+)$/i);

    if (taskMatch) {
      const text = taskMatch[2].trim();
      clauses.push({
        id: `AC-${clauses.length + 1}`,
        text,
        checked: taskMatch[1].toLowerCase() === 'x',
        hash: sha256Hex(text)
      });
    } else if (explicitAcMatch || (inAcSection && bulletMatch)) {
      const text = (explicitAcMatch ? explicitAcMatch[1] : bulletMatch[1]).trim();
      clauses.push({
        id: `AC-${clauses.length + 1}`,
        text,
        checked: false,
        hash: sha256Hex(text)
      });
    }
  }

  // Fallback: if no explicit AC section/bullets exist, treat non-empty sentences as baseline clauses
  if (clauses.length === 0 && lines.length > 0) {
    for (const line of lines.slice(0, 5)) {
      clauses.push({
        id: `AC-${clauses.length + 1}`,
        text: line,
        checked: false,
        hash: sha256Hex(line)
      });
    }
  }

  const acHash = sha256Hex(clauses.map((c) => `${c.id}:${c.text}:${c.checked}`));
  return {
    clauses,
    rawText: rawText.trim(),
    acHash
  };
}

/**
 * Builds a valid Atlassian Document Format (ADF) comment/callout body for Jira issue updates.
 */
export function buildVeriGateCommentAdf({
  panelType = 'info',
  title,
  statusText,
  statusColor = 'blue',
  bullets = []
}) {
  const content = [
    {
      type: 'panel',
      attrs: { panelType },
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: `${title}  `, marks: [{ type: 'strong' }] },
            ...(statusText
              ? [{ type: 'status', attrs: { text: statusText, color: statusColor, localId: 'vg-status' } }]
              : [])
          ]
        }
      ]
    }
  ];

  if (bullets.length > 0) {
    content.push({
      type: 'bulletList',
      content: bullets.map((item) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: String(item) }] }]
      }))
    });
  }

  return { version: 1, type: 'doc', content };
}
