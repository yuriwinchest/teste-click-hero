import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildApp, type TakedownQueueService } from '../src/http/app.js';
import type { ViolationPayload } from '../src/schemas/violation.schema.js';

const validPayload: ViolationPayload = {
  adId: 'ad_123',
  tenantId: 'tenant_abc',
  violationType: 'PROHIBITED_TERM',
  severity: 'HIGH',
  detectedAt: '2026-05-21T10:00:00.000Z',
};

function createQueueServiceMock(
  overrides: Partial<TakedownQueueService> = {},
): TakedownQueueService {
  return {
    addTakedownJob: vi.fn().mockResolvedValue({
      jobId: 'job-1',
      deduplicated: false,
    }),
    getJobStatus: vi.fn().mockResolvedValue({
      jobId: 'job-1',
      status: 'waiting',
      attempts: 0,
      result: null,
      error: null,
    }),
    ...overrides,
  };
}

describe('HTTP app', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 with detailed errors when webhook payload is invalid', async () => {
    const queueService = createQueueServiceMock();
    const app = buildApp({ queueService, logger: false });

    const response = await app.inject({
      method: 'POST',
      url: '/webhook/violation',
      payload: {
        adId: '',
        tenantId: 'tenant_abc',
        violationType: 'INVALID',
        severity: 'HIGH',
        detectedAt: 'not-a-date',
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      message: 'Invalid webhook payload',
    });
    expect(response.json().errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'adId' }),
        expect.objectContaining({ path: 'violationType' }),
        expect.objectContaining({ path: 'detectedAt' }),
      ]),
    );
    expect(queueService.addTakedownJob).not.toHaveBeenCalled();

    await app.close();
  });

  it('enqueues a takedown job for a valid webhook payload', async () => {
    const queueService = createQueueServiceMock();
    const app = buildApp({ queueService, logger: false });

    const response = await app.inject({
      method: 'POST',
      url: '/webhook/violation',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({
      jobId: 'job-1',
      deduplicated: false,
    });
    expect(queueService.addTakedownJob).toHaveBeenCalledWith(validPayload);

    await app.close();
  });

  it('returns the existing job id when the webhook is deduplicated', async () => {
    const queueService = createQueueServiceMock({
      addTakedownJob: vi.fn().mockResolvedValue({
        jobId: 'existing-job',
        deduplicated: true,
      }),
    });
    const app = buildApp({ queueService, logger: false });

    const response = await app.inject({
      method: 'POST',
      url: '/webhook/violation',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      jobId: 'existing-job',
      deduplicated: true,
    });

    await app.close();
  });

  it('returns job status by id', async () => {
    const queueService = createQueueServiceMock();
    const app = buildApp({ queueService, logger: false });

    const response = await app.inject({
      method: 'GET',
      url: '/jobs/job-1',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      jobId: 'job-1',
      status: 'waiting',
      attempts: 0,
      result: null,
      error: null,
    });

    await app.close();
  });

  it('returns 404 when job does not exist', async () => {
    const queueService = createQueueServiceMock({
      getJobStatus: vi.fn().mockResolvedValue(null),
    });
    const app = buildApp({ queueService, logger: false });

    const response = await app.inject({
      method: 'GET',
      url: '/jobs/missing-job',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      message: 'Job not found',
    });

    await app.close();
  });
});
