import { Queue, type JobsOptions } from 'bullmq';
import type { Redis } from 'ioredis';

import {
  TAKEDOWN_JOB_NAME,
  TAKEDOWN_MAX_ATTEMPTS,
  TAKEDOWN_QUEUE_NAME,
  type TakedownJobData,
  type TakedownJobName,
  type TakedownJobResult,
} from '../jobs/takedown.types.js';

export const takedownJobOptions: JobsOptions = {
  attempts: TAKEDOWN_MAX_ATTEMPTS,
  backoff: {
    type: 'exponential',
    delay: 1_000,
  },
  removeOnComplete: {
    age: 24 * 60 * 60,
    count: 1_000,
  },
  removeOnFail: {
    age: 24 * 60 * 60,
    count: 1_000,
  },
};

export function createTakedownQueue(connection: Redis) {
  return new Queue<TakedownJobData, TakedownJobResult, TakedownJobName>(
    TAKEDOWN_QUEUE_NAME,
    {
      connection,
      defaultJobOptions: takedownJobOptions,
    },
  );
}

export { TAKEDOWN_JOB_NAME };
