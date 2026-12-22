import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] || 'buggy';

const BUGGY_WEBHOOK = `import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * Deliberately non-compliant AI-generated webhook worker for demoing VeriGate:
 * Functional unit tests PASS, yet it references banned 'crypto-js', logs raw PAN, and lacks idempotency.
 */
export function handleSettlementWebhook(event) {
  console.info(\`Processing webhook cardNumber=\${event.pan} tx=\${event.txId}\`);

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
`;

const BUGGY_PKG = `{
  "name": "demo-fintech-payments-service",
  "version": "1.0.0",
  "private": true,
  "description": "Runnable FinTech settlement & webhook service used to demonstrate VeriGate static code compliance vs. unit tests.",
  "scripts": {
    "test": "node --experimental-default-type=module --test test/*.test.js",
    "reset:buggy": "node scripts/demo-state.mjs buggy",
    "apply:fix": "node scripts/demo-state.mjs fixed"
  },
  "dependencies": {
    "crypto-js": "^4.2.0",
    "zod": "^3.23.8"
  }
}
`;

const FIXED_WEBHOOK = `import { createHmac } from 'node:crypto';
import { maskPan } from './settle.js';

const seenWebhookIds = new Map();

/**
 * Compliant FinTech webhook handler verified against PCI-DSS 4.0 controls:
 * - Enforces idempotency key deduplication
 * - Masks cardholder PAN before telemetry logging
 * - Uses native Node crypto instead of banned crypto-js
 */
export function handleSettlementWebhook(event, store = seenWebhookIds) {
  const idempotencyKey = event?.idempotencyKey || event?.txId;
  if (!idempotencyKey) {
    throw new Error('Missing mandatory idempotencyKey on settlement webhook');
  }
  if (store.has(idempotencyKey)) {
    return store.get(idempotencyKey);
  }

  const maskedCard = maskPan(event.pan);
  console.info('Processing webhook', { maskedCard, idempotencyKey });

  const secret = process.env.WEBHOOK_HMAC_KEY || 'runtime-env-key';
  const signature = createHmac('sha256', secret).update(String(idempotencyKey)).digest('hex');
  const result = {
    accepted: true,
    txId: event.txId,
    maskedCard,
    signature
  };
  store.set(idempotencyKey, result);
  return result;
}
`;

const FIXED_PKG = `{
  "name": "demo-fintech-payments-service",
  "version": "1.0.0",
  "private": true,
  "description": "Runnable FinTech settlement & webhook service used to demonstrate VeriGate static code compliance vs. unit tests.",
  "scripts": {
    "test": "node --experimental-default-type=module --test test/*.test.js",
    "reset:buggy": "node scripts/demo-state.mjs buggy",
    "apply:fix": "node scripts/demo-state.mjs fixed"
  },
  "dependencies": {
    "zod": "^3.23.8"
  }
}
`;

if (mode === 'fixed') {
  writeFileSync(join(rootDir, 'src', 'webhook.js'), FIXED_WEBHOOK, 'utf8');
  writeFileSync(join(rootDir, 'package.json'), FIXED_PKG, 'utf8');
  console.log('Applied COMPLIANT webhook.js + clean package.json state.');
} else {
  writeFileSync(join(rootDir, 'src', 'webhook.js'), BUGGY_WEBHOOK, 'utf8');
  writeFileSync(join(rootDir, 'package.json'), BUGGY_PKG, 'utf8');
  console.log('Restored BUGGY pre-demo webhook.js + crypto-js package.json state.');
}
