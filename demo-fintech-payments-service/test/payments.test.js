import test from 'node:test';
import assert from 'node:assert/strict';
import { processSettlement } from '../src/settle.js';
import { handleSettlementWebhook } from '../src/webhook.js';

test('compliant settlement enforces idempotency replay and masks PAN', async () => {
  const store = new Map();
  const first = await processSettlement(
    { idempotencyKey: 'idem-001', cardNumber: '4111111111114242', amountCents: 2500 },
    store
  );
  const replay = await processSettlement(
    { idempotencyKey: 'idem-001', cardNumber: '4111111111114242', amountCents: 2500 },
    store
  );

  assert.equal(first.status, 'SETTLED');
  assert.equal(first.receipt.maskedCard, '****-****-****-4242');
  assert.equal(replay.status, 'REPLAYED');
});

test('non-compliant webhook handler passes functional unit test despite PCI violations', () => {
  const res = handleSettlementWebhook({
    txId: 'tx_99',
    pan: '4111111111119999'
  });

  assert.equal(res.accepted, true);
  assert.equal(res.txId, 'tx_99');
  assert.ok(res.signature.length > 0);
});
