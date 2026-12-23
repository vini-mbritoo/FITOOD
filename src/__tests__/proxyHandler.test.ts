import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { resetProxyRateLimitForTests, type ResponseLike } from '../../api/analyze-meal';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;

  const res: ResponseLike = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    json(payload: unknown) {
      body = payload;
    },
    end() {
      body = null;
    },
  };

  return { res, getStatus: () => statusCode, getHeaders: () => headers, getBody: () => body };
}

beforeEach(() => {
  resetProxyRateLimitForTests();
  vi.stubEnv('ALLOWED_ORIGIN', 'https://nutrivision.app');
  vi.stubEnv('GEMINI_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('api/analyze-meal.ts — hardening server-side', () => {
  it('define cabeçalhos de segurança e rejeita método GET com 405', async () => {
    const mock = createMockRes();
    await handler({ method: 'GET', headers: { origin: 'https://nutrivision.app' } }, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getHeaders()['cache-control']).toContain('no-store');
    expect(mock.getHeaders()['x-content-type-options']).toBe('nosniff');
    expect(mock.getHeaders()['x-frame-options']).toBe('DENY');
  });

  it('bloqueia origem não autorizada com 403 (SEC-25)', async () => {
    const mock = createMockRes();
    await handler({ method: 'POST', headers: { origin: 'https://malicioso.example' } }, mock.res);
    expect(mock.getStatus()).toBe(403);
  });

  it('rejeita MIME não permitido e conteúdo binário falso (SEC-12 / SEC-32)', async () => {
    const badMime = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { origin: 'https://nutrivision.app', 'x-forwarded-for': '1.1.1.1' },
        body: { mimeType: 'image/svg+xml', imageBase64: 'PHN2Zz4=' },
      },
      badMime.res
    );
    expect(badMime.getStatus()).toBe(400);

    const fakeJpeg = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { origin: 'https://nutrivision.app', 'x-forwarded-for': '1.1.1.2' },
        body: {
          mimeType: 'image/jpeg',
          imageBase64: globalThis.btoa('<script>alert(1)</script>'),
        },
      },
      fakeJpeg.res
    );
    expect(fakeJpeg.getStatus()).toBe(400);
  });

  it('aplica rate limit 429 após 20 requisições do mesmo IP (SEC-20 / SEC-44)', async () => {
    for (let i = 0; i < 20; i += 1) {
      const mock = createMockRes();
      await handler(
        {
          method: 'POST',
          headers: { origin: 'https://nutrivision.app', 'x-forwarded-for': '9.9.9.9' },
          body: { mimeType: 'image/svg+xml', imageBase64: 'abc' },
        },
        mock.res
      );
      expect(mock.getStatus()).toBe(400);
    }

    const blocked = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { origin: 'https://nutrivision.app', 'x-forwarded-for': '9.9.9.9' },
        body: { mimeType: 'image/svg+xml', imageBase64: 'abc' },
      },
      blocked.res
    );
    expect(blocked.getStatus()).toBe(429);
    expect(blocked.getHeaders()['retry-after']).toBeDefined();
  });
});
