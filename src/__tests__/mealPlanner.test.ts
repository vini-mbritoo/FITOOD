import { describe, expect, it } from 'vitest';
import { generateDailyMealPlan } from '../services/mealPlanner';
import { DEFAULT_AI_CONFIG, DEFAULT_ONBOARDING_PROFILE } from '../services/storage';
import { validateMealPlanResponse } from '../utils/mealPlanSchema';
import { DEFAULT_DAILY_GOALS, DEFAULT_USER_PROFILE } from '../utils/nutrition';

describe('validateMealPlanResponse (SEC-11 / SEC-49)', () => {
  it('sanitiza HTML e valida formato legado de 5 seções do cardápio', () => {
    const res = validateMealPlanResponse(
      {
        observacao: '<b>Cardápio</b> diário',
        secoes: {
          cafe_da_manha: {
            dica: 'Sem açúcar',
            alimentos: [
              {
                nome: '<script>x</script>Tapioca',
                gramas_estimadas: 80,
                kcal: 192,
                carboidratos_g: 47,
                proteinas_g: 0.2,
                gorduras_g: 0.1,
                fibras_g: 0.3,
              },
            ],
          },
          almoco: {
            alimentos: [
              {
                nome: 'Frango grelhado',
                gramas_estimadas: 150,
                kcal: 239,
                carboidratos_g: 0,
                proteinas_g: 48,
                gorduras_g: 3.8,
                fibras_g: 0,
              },
            ],
          },
          lanche: {
            alimentos: [
              {
                nome: 'Banana prata',
                gramas_estimadas: 80,
                kcal: 78,
                carboidratos_g: 21,
                proteinas_g: 1,
                gorduras_g: 0.1,
                fibras_g: 1.6,
              },
            ],
          },
          jantar: {
            alimentos: [
              {
                nome: 'Cuscuz',
                gramas_estimadas: 120,
                kcal: 136,
                carboidratos_g: 30,
                proteinas_g: 2.6,
                gorduras_g: 0.8,
                fibras_g: 2.5,
              },
            ],
          },
          refeicao_livre: {
            alimentos: [
              {
                nome: 'Pepino',
                gramas_estimadas: 100,
                kcal: 12,
                carboidratos_g: 2.5,
                proteinas_g: 0.6,
                gorduras_g: 0.1,
                fibras_g: 0.8,
              },
            ],
          },
        },
      },
      { aiMode: 'ia' as 'mock', objetivo: 'manter', includeSnack: true, preferences: '' }
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.plan.secoes.map((s) => s.id)).toEqual([
        'cafe_da_manha',
        'almoco',
        'lanche',
        'jantar',
        'refeicao_livre',
      ]);
      expect(res.plan.secoes[0].itens[0].nome).not.toContain('<script>');
      expect(res.plan.totaisPlanejados.kcal).toBe(192 + 239 + 78 + 136);
    }
  });

  it('valida novo formato multi-opções (opcoes[]) e sanitiza precaucoes e substituicoes', () => {
    const res = validateMealPlanResponse(
      {
        observacao: 'Plano completo',
        precaucoes: ['<b>Hipertensão:</b> reduza o sal.'],
        secoes: {
          cafe_da_manha: {
            metaKcal: 360,
            opcoes: [
              {
                titulo: 'Opção 1',
                dica: 'Sem açúcar',
                substituicoes: ['<i>Ovo</i> -> Tofu (100g)'],
                alimentos: [
                  {
                    nome: 'Ovo cozido',
                    gramas_estimadas: 100,
                    medida_caseira: '<b>2 ovos</b>',
                    kcal: 146,
                    carboidratos_g: 0.6,
                    proteinas_g: 13.3,
                    gorduras_g: 9.5,
                    fibras_g: 0,
                  },
                ],
              },
              {
                titulo: 'Opção 2',
                alimentos: [
                  {
                    nome: 'Cuscuz cozido',
                    gramas_estimadas: 120,
                    kcal: 136,
                    carboidratos_g: 30,
                    proteinas_g: 2.6,
                    gorduras_g: 0.8,
                    fibras_g: 2.5,
                  },
                ],
              },
            ],
          },
        },
      },
      { aiMode: 'cloud', objetivo: 'emagrecer', tipoDieta: 'low_carb', preferences: '' }
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.plan.precaucoes?.[0]).not.toContain('<b>');
      expect(res.plan.secoes[0].opcoes).toHaveLength(2);
      expect(res.plan.secoes[0].opcoes?.[0].substituicoes?.[0]).not.toContain('<i>');
      expect(res.plan.secoes[0].opcoes?.[0].itens[0].medida_caseira).toBe('2 ovos');
      expect(res.plan.secoes[0].metaKcal).toBe(360);
    }
  });
});

describe('generateDailyMealPlan', () => {
  it('gera sempre o cardápio completo com 6 refeições x 4 opções + refeicao_livre no modo mock', async () => {
    const result = await generateDailyMealPlan({
      goals: DEFAULT_DAILY_GOALS,
      profile: DEFAULT_USER_PROFILE,
      preferences: '',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'mock' },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.isSimulation).toBe(true);
      expect(result.plan.secoes.map((s) => s.id)).toEqual([
        'cafe_da_manha',
        'lanche_manha',
        'almoco',
        'lanche_tarde',
        'jantar',
        'ceia',
        'refeicao_livre',
      ]);
      const mainSections = result.plan.secoes.filter((s) => s.id !== 'refeicao_livre');
      for (const section of mainSections) {
        expect(section.opcoes).toHaveLength(4);
        for (const opt of section.opcoes ?? []) {
          expect(opt.itens.length).toBeGreaterThan(0);
          expect(opt.itens.every((i) => Boolean(i.medida_caseira))).toBe(true);
          expect(opt.totais.kcal).toBeGreaterThan(0);
          expect(opt.substituicoes?.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('respeita alergias, intolerâncias, aversões e gera precauções para doenças', async () => {
    const result = await generateDailyMealPlan({
      goals: DEFAULT_DAILY_GOALS,
      profile: { ...DEFAULT_USER_PROFILE, objetivo: 'emagrecer' },
      preferences: '',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'mock' },
      onboarding: {
        ...DEFAULT_ONBOARDING_PROFILE,
        completed: true,
        possuiDoenca: true,
        doencas: ['diabetes', 'hipertensao'],
        alergias: ['amendoim', 'ovo'],
        intolerancias: ['lactose'],
        alimentosEvitados: 'brócolis, tilápia',
        alimentosDesejados: 'frango',
      },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      const allItemNames = result.plan.secoes
        .flatMap((s) => (s.opcoes ? s.opcoes.flatMap((o) => o.itens) : s.itens))
        .map((i) => i.nome.toLowerCase());

      expect(allItemNames.some((n) => n.includes('amendoim'))).toBe(false);
      expect(allItemNames.some((n) => n.includes('ovo'))).toBe(false);
      expect(allItemNames.some((n) => n.includes('iogurte'))).toBe(false);
      expect(allItemNames.some((n) => n.includes('queijo'))).toBe(false);
      expect(allItemNames.some((n) => n.includes('brócolis'))).toBe(false);
      expect(allItemNames.some((n) => n.includes('tilápia'))).toBe(false);

      expect(result.plan.precaucoes?.some((p) => p.includes('Diabetes'))).toBe(true);
      expect(result.plan.precaucoes?.some((p) => p.includes('Hipertensão'))).toBe(true);
      expect(result.plan.precaucoes?.some((p) => p.includes('Alergias'))).toBe(true);
    }
  });

  it('bloqueia geração BYOK sem consentimento ou sem chave', async () => {
    const blocked = await generateDailyMealPlan({
      goals: DEFAULT_DAILY_GOALS,
      profile: DEFAULT_USER_PROFILE,
      includeSnack: true,
      preferences: '',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'byok', byokConsentAccepted: false },
      byokApiKey: 'chave-teste',
    });
    expect(blocked.ok).toBe(false);
  });
});
