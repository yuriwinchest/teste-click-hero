import { randomUUID } from 'node:crypto';

import type { Job, Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import {
  TAKEDOWN_JOB_NAME,
  TAKEDOWN_MAX_ATTEMPTS,
  type TakedownJobData,
  type TakedownJobName,
  type TakedownJobResult,
} from '../jobs/takedown.types.js';
import type {
  EnqueueTakedownResult,
  JobStatusResponse,
  TakedownQueueService,
} from '../http/app.js';
import type { ViolationPayload } from '../schemas/violation.schema.js';
import { buildTakedownIdempotencyKey } from './idempotency.js';
import { takedownJobOptions } from './takedown.queue.js';

const TERMINAL_STATES = new Set(['completed', 'failed']);

type TakedownQueue = Queue<
  TakedownJobData,
  TakedownJobResult,
  TakedownJobName
>;

export class BullMqTakedownQueueService implements TakedownQueueService {
  public constructor(
    private readonly queue: TakedownQueue,
    private readonly redis: Redis,
    private readonly idempotencyTtlSeconds: number,
  ) {}

  public async addTakedownJob(
    payload: ViolationPayload,
  ): Promise<EnqueueTakedownResult> {
    const idempotencyKey = buildTakedownIdempotencyKey(payload);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const jobId = randomUUID();
      const reserved = await this.redis.set(
        idempotencyKey,
        jobId,
        'EX',
        this.idempotencyTtlSeconds,
        'NX',
      );

      if (reserved === 'OK') {
        return this.createJob(payload, idempotencyKey, jobId);
      }

      const existingJobId = await this.redis.get(idempotencyKey);
      if (!existingJobId) {
        continue;
      }

      const existingJob = await this.queue.getJob(existingJobId);
      if (existingJob && (await this.isNonTerminal(existingJob))) {
        return {
          jobId: existingJob.id ?? existingJobId,
          deduplicated: true,
        };
      }

      await this.redis.del(idempotencyKey);
    }

    throw new Error('Could not reserve idempotency key for takedown job');
  }

  public async getJobStatus(jobId: string): Promise<JobStatusResponse | null> {
    const job = await this.queue.getJob(jobId);

    if (!job) {
      return null;
    }

    return {
      jobId: job.id ?? jobId,
      status: await job.getState(),
      attempts: job.attemptsMade,
      result: job.returnvalue ?? null,
      error: job.failedReason ?? null,
    };
  }

  private async createJob(
    payload: ViolationPayload,
    idempotencyKey: string,
    jobId: string,
  ): Promise<EnqueueTakedownResult> {
    try {
      const job = await this.queue.add(
        TAKEDOWN_JOB_NAME,
        {
          ...payload,
          idempotencyKey,
        },
        {
          ...takedownJobOptions,
          attempts: TAKEDOWN_MAX_ATTEMPTS,
          jobId,
        },
      );

      return {
        jobId: job.id ?? jobId,
        deduplicated: false,
      };
    } catch (error) {
      await this.redis.del(idempotencyKey);
      throw error;
    }
  }

  private async isNonTerminal(job: Job<TakedownJobData>): Promise<boolean> {
    const state = await job.getState();

    return !TERMINAL_STATES.has(state);
  }
}
