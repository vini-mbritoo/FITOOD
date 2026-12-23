import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AI_CONFIG,
  buildBackupJson,
  clearAllLocalData,
  parseAndValidateBackupJson,
  saveByokApiKey,
  saveMeals,
} from '../services/storage';
import { DEFAULT_DAILY_GOALS, DEFAULT_USER_PROFILE } from '../utils/nutrition';

describe('storage — backup, sanitização e exclusão (SEC-03 / SEC-41 / SEC-43)', () => {
  it('não inclui chave BYOK no backup JSON exportado', async () => {
    await saveByokApiKey('segredo-nao-exportar-1234', true);
    const json = buildBackupJson({
      meals: [],
      hydration: {},
      profile: DEFAULT_USER_PROFILE,
      goals: DEFAULT_DAILY_GOALS,
      aiConfig: {
        ...DEFAULT_AI_CONFIG,
        mode: 'byok',
        byokConsentAccepted: true,
        byokPersistOnDevice: true,
      },
    });

    expect(json).not.toContain('segredo-nao-exportar-1234');
    const parsed = JSON.parse(json) as { aiConfig: { mode: string; byokPersistOnDevice: boolean } };
    expect(parsed.aiConfig.mode).toBe('mock');
    expect(parsed.aiConfig.byokPersistOnDevice).toBe(false);
  });

  it('valida backup válido, sanitiza HTML e rejeita arquivo corrompido ou versão inválida', () => {
    const valid = parseAndValidateBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        meals: [
          {
            id: 'meal-1',
            date: '2026-12-20',
            time: '12:30',
            tipo: 'almoco',
            itens: [
              {
                id: 'f1',
                nome: '<b>Arroz</b> branco',
                gramas_estimadas: 120,
                kcal: 154,
                carboidratos_g: 33.7,
                proteinas_g: 3,
                gorduras_g: 0.2,
                fibras_g: 1.9,
              },
            ],
          },
        ],
        hydration: {
          '2026-12-20': { date: '2026-12-20', totalMl: 250, registros: [{ id: 'h1', ml: 250, time: '10:00' }] },
        },
        profile: DEFAULT_USER_PROFILE,
        goals: DEFAULT_DAILY_GOALS,
      })
    );

    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.meals[0].itens[0].nome).toBe('Arroz branco');
      expect(valid.data.hydration['2026-12-20'].totalMl).toBe(250);
    }

    expect(parseAndValidateBackupJson('{nao-eh-json').ok).toBe(false);
    expect(parseAndValidateBackupJson(JSON.stringify({ schemaVersion: 99, meals: [] })).ok).toBe(false);
  });

  it('limpa todos os dados locais e chaves BYOK em clearAllLocalData', async () => {
    await saveMeals([]);
    await saveByokApiKey('minha-chave-teste', true);
    expect(window.sessionStorage.getItem('nutrivision_byok_session_key')).toBe('minha-chave-teste');

    await clearAllLocalData();
    expect(window.localStorage.getItem('nutrivision_v1_meals')).toBeNull();
    expect(window.localStorage.getItem('nutrivision_v1_byok_key')).toBeNull();
    expect(window.sessionStorage.getItem('nutrivision_byok_session_key')).toBeNull();
  });
});
