import test from 'node:test';
import assert from 'node:assert/strict';
import { adfToPlainText, buildVeriGateCommentAdf, extractAcceptanceCriteria } from '../src/core/adf.js';

test('adfToPlainText and extractAcceptanceCriteria parse ADF checkboxes and AC sections', () => {
  const sampleAdf = {
    version: 1,
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Acceptance Criteria' }]
      },
      {
        type: 'taskList',
        attrs: { localId: 't1' },
        content: [
          {
            type: 'taskItem',
            attrs: { localId: 'i1', state: 'DONE' },
            content: [{ type: 'text', text: 'Enforce idempotency keys on settlement retries' }]
          },
          {
            type: 'taskItem',
            attrs: { localId: 'i2', state: 'TODO' },
            content: [{ type: 'text', text: 'Mask PAN/CVV in structured audit logs' }]
          }
        ]
      }
    ]
  };

  const plain = adfToPlainText(sampleAdf);
  assert.match(plain, /Acceptance Criteria/);
  assert.match(plain, /\[x\] Enforce idempotency keys/);

  const parsed = extractAcceptanceCriteria(sampleAdf);
  assert.equal(parsed.clauses.length, 2);
  assert.equal(parsed.clauses[0].checked, true);
  assert.equal(parsed.clauses[1].checked, false);
  assert.equal(parsed.acHash.length, 64);
});

test('buildVeriGateCommentAdf outputs valid ADF doc structure', () => {
  const doc = buildVeriGateCommentAdf({
    panelType: 'warning',
    title: 'VeriGate Gate Hold',
    statusText: 'HOLD',
    statusColor: 'yellow',
    bullets: ['PCI-4.0-IDEM: Missing idempotency proof']
  });

  assert.equal(doc.version, 1);
  assert.equal(doc.type, 'doc');
  assert.equal(doc.content[0].type, 'panel');
  assert.equal(doc.content[1].type, 'bulletList');
});
