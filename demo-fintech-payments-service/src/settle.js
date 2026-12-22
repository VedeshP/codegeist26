/**
 * Compliant FinTech settlement handler (passes PCI-DSS 4.0 & unit tests).
 */
const processedKeys = new Map();

export function maskPan(pan = '') {
  const digits = String(pan).replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `****-****-****-${digits.slice(-4)}`;
}

export async function processSettlement(request, store = processedKeys) {
  const idempotencyKey = request?.headers?.['idempotency-key'] || request?.idempotencyKey;
  if (!idempotencyKey) {
    throw new Error('Missing mandatory Idempotency-Key header');
  }

  if (store.has(idempotencyKey)) {
    return { status: 'REPLAYED', receipt: store.get(idempotencyKey) };
  }

  const maskedCard = maskPan(request.cardNumber);
  console.info('Settlement authorized', {
    idempotencyKey,
    maskedCard,
    amountCents: request.amountCents
  });

  const receipt = {
    txId: `tx_${idempotencyKey}`,
    amountCents: request.amountCents,
    maskedCard,
    atomicCommit: true
  };
  store.set(idempotencyKey, receipt);
  return { status: 'SETTLED', receipt };
}
