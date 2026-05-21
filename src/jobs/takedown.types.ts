import type { ViolationPayload } from '../schemas/violation.schema.js';

export const TAKEDOWN_QUEUE_NAME = 'takedown';
export const TAKEDOWN_JOB_NAME = 'takedown' as const;
export const TAKEDOWN_MAX_ATTEMPTS = 3;

export type TakedownJobName = typeof TAKEDOWN_JOB_NAME;

export type TakedownJobData = ViolationPayload & {
  idempotencyKey: string;
};

export type TakedownJobResult = {
  ok: true;
  statusCode: number;
  completedAt: string;
};
