import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeMealImage, validateProxyUrl } from '../services/aiAnalyzer';
import { DEFAULT_AI_CONFIG } from '../services/storage';

const SAMPLE_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validateProxyUrl (SEC-30 / SEC-40)', () => {
  it('aceita URLs HTTPS e localhost em dev', () => {
    expect(validateProxyUrl('https://nutrivision.exemplo.br/api/analyze-meal').valid).toBe(true);
    expect(validateProxyUrl('http://localhost:3000/api/analyze-meal').valid).toBe(true);
    expect(validateProxyUrl('http://127.0.0.1:8787/analyze').valid).toBe(true);
  });

  it('rejeita HTTP remoto, javascript: e URLs vazias', () => {
    expect(validateProxyUrl('http://api-insegura.com/analyze').valid).toBe(false);
    expect(validateProxyUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateProxyUrl('').valid).toBe(false);
  });
});

describe('analyzeMealImage', () => {
  it('executa modo mock retornando alimentos brasileiros válidos', async () => {
    const result = await analyzeMealImage({
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'mock' },
      mockPresetId: 'pf-classico',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.isSimulation).toBe(true);
      expect(result.items.some((i) => i.nome.includes('Arroz'))).toBe(true);
      expect(result.items.some((i) => i.nome.includes('Feijão'))).toBe(true);
    }
  });

  it('bloqueia modo BYOK sem consentimento explícito ou sem chave', async () => {
    const noConsent = await analyzeMealImage({
      imageDataUrl: SAMPLE_DATA_URL,
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'byok', byokConsentAccepted: false },
      byokApiKey: 'chave-de-teste',
    });
    expect(noConsent.ok).toBe(false);

    const noKey = await analyzeMealImage({
      imageDataUrl: SAMPLE_DATA_URL,
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'byok', byokConsentAccepted: true },
      byokApiKey: '',
    });
    expect(noKey.ok).toBe(false);
  });

  it('trata resposta válida, erro 429, erro 500 e falha de rede/offline no modo Proxy', async () => {
    const proxyConfig = {
      ...DEFAULT_AI_CONFIG,
      mode: 'proxy' as const,
      proxyUrl: 'https://nutrivision.exemplo.br/api/analyze-meal',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          alimentos: [
            {
              nome: 'Tapioca com queijo',
              gramas_estimadas: 110,
              kcal: 270,
              carboidratos_g: 48,
              proteinas_g: 7,
              gorduras_g: 6,
              fibras_g: 0.4,
            },
          ],
        }),
      })
    );
    const okRes = await analyzeMealImage({ imageDataUrl: SAMPLE_DATA_URL, aiConfig: proxyConfig });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.isSimulation).toBe(false);
      expect(okRes.items[0].nome).toBe('Tapioca com queijo');
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    const res429 = await analyzeMealImage({ imageDataUrl: SAMPLE_DATA_URL, aiConfig: proxyConfig });
    expect(res429.ok).toBe(false);
    if (!res429.ok) expect(res429.error).toMatch(/limite/i);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const res500 = await analyzeMealImage({ imageDataUrl: SAMPLE_DATA_URL, aiConfig: proxyConfig });
    expect(res500.ok).toBe(false);
    if (!res500.ok) expect(res500.error).toMatch(/indisponível/i);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const resOffline = await analyzeMealImage({
      imageDataUrl: SAMPLE_DATA_URL,
      aiConfig: proxyConfig,
    });
    expect(resOffline.ok).toBe(false);
    if (!resOffline.ok) expect(resOffline.error).toMatch(/conexão/i);
  });

  it('suporta scanKind nutrition_label no modo mock e envia scanKind no proxy', async () => {
    const mockLabel = await analyzeMealImage({
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'mock' },
      scanKind: 'nutrition_label',
    });
    expect(mockLabel.ok).toBe(true);
    if (mockLabel.ok) {
      expect(mockLabel.items[0].nome).toMatch(/rótulo simulado/i);
    }

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        alimentos: [
          {
            nome: 'Suco integral (rótulo)',
            gramas_estimadas: 200,
            kcal: 118,
            carboidratos_g: 28,
            proteinas_g: 0.4,
            gorduras_g: 0,
            fibras_g: 0.2,
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const proxyLabel = await analyzeMealImage({
      imageDataUrl: SAMPLE_DATA_URL,
      scanKind: 'nutrition_label',
      aiConfig: {
        ...DEFAULT_AI_CONFIG,
        mode: 'proxy',
        proxyUrl: 'https://fitood.exemplo.br/api/analyze-meal',
      },
    });
    expect(proxyLabel.ok).toBe(true);
    const bodySent = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as { scanKind: string };
    expect(bodySent.scanKind).toBe('nutrition_label');
  });
});
