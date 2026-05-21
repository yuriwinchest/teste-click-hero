import { describe, expect, it, vi } from 'vitest';

import { MetaApiRequestError, MetaClient } from '../src/services/meta-client.js';

const jobData = {
  adId: 'ad_123',
  tenantId: 'tenant_abc',
  violationType: 'PROHIBITED_TERM',
  severity: 'HIGH',
  detectedAt: '2026-05-21T10:00:00.000Z',
  idempotencyKey: 'idempotency:takedown:test',
} as const;

describe('MetaClient', () => {
  it('returns a successful job result for 2xx responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const client = new MetaClient('https://example.com/posts/1', 1_000, fetchMock);

    const result = await client.simulateTakedown(jobData);

    expect(result.ok).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.completedAt).toEqual(expect.any(String));
  });

  it('throws a typed error for non-2xx responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
    const client = new MetaClient('https://example.com/posts/1', 1_000, fetchMock);

    await expect(client.simulateTakedown(jobData)).rejects.toMatchObject({
      name: 'MetaApiRequestError',
      statusCode: 500,
    });
  });

  it('wraps network failures in a typed error', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('connection refused'));
    const client = new MetaClient('https://example.com/posts/1', 1_000, fetchMock);

    await expect(client.simulateTakedown(jobData)).rejects.toBeInstanceOf(
      MetaApiRequestError,
    );
  });
});
