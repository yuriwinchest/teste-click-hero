import type { TakedownJobData, TakedownJobResult } from '../jobs/takedown.types.js';

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export class MetaApiRequestError extends Error {
  public constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'MetaApiRequestError';
  }
}

export class MetaClient {
  public constructor(
    private readonly endpointUrl: string,
    private readonly timeoutMs: number,
    private readonly fetchFn: FetchLike = globalThis.fetch,
  ) {}

  public async simulateTakedown(
    _jobData: TakedownJobData,
  ): Promise<TakedownJobResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchFn(this.endpointUrl, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new MetaApiRequestError(
          `External API request failed with status ${response.status}`,
          response.status,
        );
      }

      return {
        ok: true,
        statusCode: response.status,
        completedAt: new Date().toISOString(),
      };
    } catch (error) {
      if (error instanceof MetaApiRequestError) {
        throw error;
      }

      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new MetaApiRequestError(
          `External API request timed out after ${this.timeoutMs}ms`,
        );
      }

      throw new MetaApiRequestError(
        `External API request failed: ${getErrorMessage(error)}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'unknown error';
}
