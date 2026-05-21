import { Redis, type RedisOptions } from 'ioredis';

const redisOptions: RedisOptions = {
  maxRetriesPerRequest: null,
};

export function createRedisConnection(redisUrl: string) {
  return new Redis(redisUrl, redisOptions);
}
