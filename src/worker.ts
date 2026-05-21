import { Job, Worker } from 'bullmq';

import { env } from './config/env.js';
import {
  TAKEDOWN_MAX_ATTEMPTS,
  TAKEDOWN_QUEUE_NAME,
  type TakedownJobData,
  type TakedownJobName,
  type TakedownJobResult,
} from './jobs/takedown.types.js';
import { createRedisConnection } from './queue/redis.js';
import { MetaClient } from './services/meta-client.js';

const redis = createRedisConnection(env.REDIS_URL);
const workerConnection = createRedisConnection(env.REDIS_URL);
const metaClient = new MetaClient(env.META_API_URL, env.HTTP_TIMEOUT_MS);

const worker = new Worker<TakedownJobData, TakedownJobResult, TakedownJobName>(
  TAKEDOWN_QUEUE_NAME,
  async (job) => processTakedownJob(job, redis, metaClient),
  {
    connection: workerConnection,
    concurrency: env.WORKER_CONCURRENCY,
  },
);

worker.on('completed', (job) => {
  console.info({ jobId: job.id }, 'Takedown job completed');
});

worker.on('failed', (job, error) => {
  console.error(
    { jobId: job?.id, attemptsMade: job?.attemptsMade, error: error.message },
    'Takedown job failed',
  );
});

async function shutdown(signal: string) {
  console.info({ signal }, 'Shutting down worker');

  await worker.close();
  redis.disconnect();
  workerConnection.disconnect();
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

export async function processTakedownJob(
  job: Job<TakedownJobData, TakedownJobResult, TakedownJobName>,
  redisClient: Pick<typeof redis, 'del'>,
  client: Pick<MetaClient, 'simulateTakedown'>,
) {
  try {
    const result = await client.simulateTakedown(job.data);
    await redisClient.del(job.data.idempotencyKey);

    return result;
  } catch (error) {
    if (isFinalAttempt(job)) {
      await redisClient.del(job.data.idempotencyKey);
    }

    throw normalizeError(error);
  }
}

function isFinalAttempt(
  job: Job<TakedownJobData, TakedownJobResult, TakedownJobName>,
) {
  const attempts = job.opts.attempts ?? TAKEDOWN_MAX_ATTEMPTS;

  return job.attemptsMade + 1 >= attempts;
}

function normalizeError(error: unknown) {
  return error instanceof Error ? error : new Error('Unknown job processing error');
}
