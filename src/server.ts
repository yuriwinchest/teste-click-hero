import { env } from './config/env.js';
import { buildApp } from './http/app.js';
import { createRedisConnection } from './queue/redis.js';
import { BullMqTakedownQueueService } from './queue/takedown.service.js';
import { createTakedownQueue } from './queue/takedown.queue.js';

const redis = createRedisConnection(env.REDIS_URL);
const queue = createTakedownQueue(redis);
const queueService = new BullMqTakedownQueueService(
  queue,
  redis,
  env.IDEMPOTENCY_TTL_SECONDS,
);
const app = buildApp({ queueService });

async function shutdown(signal: string) {
  app.log.info({ signal }, 'Shutting down API');

  await app.close();
  await queue.close();
  redis.disconnect();
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

app
  .listen({
    port: env.PORT,
    host: '0.0.0.0',
  })
  .catch((error: unknown) => {
    app.log.error({ error }, 'Could not start API');
    process.exit(1);
  });
