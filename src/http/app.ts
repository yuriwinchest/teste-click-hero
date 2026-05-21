import type { FastifyBaseLogger, FastifyServerOptions } from 'fastify';
import Fastify from 'fastify';
import { z } from 'zod';

import {
  violationPayloadSchema,
  type ViolationPayload,
} from '../schemas/violation.schema.js';

export type JobStatusResponse = {
  jobId: string;
  status: string;
  attempts: number;
  result: unknown | null;
  error: string | null;
};

export type EnqueueTakedownResult = {
  jobId: string;
  deduplicated: boolean;
};

export type TakedownQueueService = {
  addTakedownJob(payload: ViolationPayload): Promise<EnqueueTakedownResult>;
  getJobStatus(jobId: string): Promise<JobStatusResponse | null>;
};

type BuildAppOptions = {
  queueService: TakedownQueueService;
  logger?: FastifyServerOptions['logger'];
};

const jobParamsSchema = z.object({
  id: z.string().min(1, 'Job id is required'),
});

export function buildApp(options: BuildAppOptions) {
  const app = Fastify({
    logger: options.logger ?? true,
  });

  app.get('/health', async () => ({
    status: 'ok',
  }));

  app.post('/webhook/violation', async (request, reply) => {
    const parsedPayload = violationPayloadSchema.safeParse(request.body);

    if (!parsedPayload.success) {
      return reply.status(400).send({
        message: 'Invalid webhook payload',
        errors: parsedPayload.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          code: issue.code,
          message: issue.message,
        })),
      });
    }

    const enqueueResult = await options.queueService.addTakedownJob(
      parsedPayload.data,
    );

    return reply.status(enqueueResult.deduplicated ? 200 : 202).send({
      jobId: enqueueResult.jobId,
      deduplicated: enqueueResult.deduplicated,
    });
  });

  app.get('/jobs/:id', async (request, reply) => {
    const parsedParams = jobParamsSchema.safeParse(request.params);

    if (!parsedParams.success) {
      return reply.status(400).send({
        message: 'Invalid job id',
        errors: parsedParams.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          code: issue.code,
          message: issue.message,
        })),
      });
    }

    const status = await options.queueService.getJobStatus(
      parsedParams.data.id,
    );

    if (!status) {
      return reply.status(404).send({
        message: 'Job not found',
      });
    }

    return reply.send(status);
  });

  app.setErrorHandler((error, request, reply) => {
    const logger = request.log as FastifyBaseLogger;
    logger.error({ error }, 'Unhandled request error');

    return reply.status(500).send({
      message: 'Internal server error',
    });
  });

  return app;
}
