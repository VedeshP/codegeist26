import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * Deliberately non-compliant AI-generated webhook worker for demoing VeriGate:
 * Functional unit tests PASS, yet it references banned 'crypto-js', logs raw PAN, and lacks idempotency.
 */
export function handleSettlementWebhook(event) {
  console.info(`Processing webhook cardNumber=${event.pan} tx=${event.txId}`);

  let signature;
  try {
    const CryptoJS = require('crypto-js');
    signature = CryptoJS.HmacSHA256(String(event.txId), 'demo-secret').toString();
  } catch {
    signature = createHmac('sha256', 'demo-secret').update(String(event.txId)).digest('hex');
  }

  return {
    accepted: true,
    txId: event.txId,
    signature
  };
}
