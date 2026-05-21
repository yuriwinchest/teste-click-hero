import { createHash } from 'node:crypto';

import type { ViolationPayload } from '../schemas/violation.schema.js';

export function buildTakedownIdempotencyKey(payload: Pick<ViolationPayload, 'adId' | 'tenantId'>) {
  const digest = createHash('sha256')
    .update(`${payload.tenantId}:${payload.adId}`)
    .digest('hex');

  return `idempotency:takedown:${digest}`;
}
