import { describe, expect, it } from 'vitest';
import {
  calculateImc,
  calculateMifflinStJeor,
  createFoodItemFromPer100g,
  estimateHouseholdMeasure,
  inferFoodUnit,
  scaleFoodItem,
  sumMacros,
} from '../utils/nutrition';

describe('calculateMifflinStJeor', () => {
  it('calcula corretamente TMB e TDEE masculino moderado para manutenção', () => {
    const result = calculateMifflinStJeor({
      pesoKg: 70,
      alturaCm: 175,
      idade: 30,
      sexo: 'masculino',
      atividade: 'moderado',
      objetivo: 'manter',
    });

    expect(result.bmr).toBe(1649);
    expect(result.tdee).toBe(Math.round(1649 * 1.55));
    expect(result.targetKcal).toBe(result.tdee);
    expect(result.clampedMin).toBe(false);
    expect(result.goals.proteinas_g).toBe(Math.round(70 * 1.8));
    expect(result.goals.fibras_g).toBe(35);
  });

  it('calcula corretamente perfil feminino com déficit e aplica piso de segurança quando necessário', () => {
    const result = calculateMifflinStJeor({
      pesoKg: 42,
      alturaCm: 152,
      idade: 58,
      sexo: 'feminino',
      atividade: 'sedentario',
      objetivo: 'emagrecer',
    });

    expect(result.clampedMin).toBe(true);
    expect(result.targetKcal).toBe(1200);
    expect(result.goals.fibras_g).toBe(28);
  });

  it('aplica superávit leve para ganho de massa', () => {
    const base = calculateMifflinStJeor({
      pesoKg: 72,
      alturaCm: 172,
      idade: 28,
      sexo: 'masculino',
      atividade: 'leve',
      objetivo: 'manter',
    });
    const bulk = calculateMifflinStJeor({
      pesoKg: 72,
      alturaCm: 172,
      idade: 28,
      sexo: 'masculino',
      atividade: 'leve',
      objetivo: 'ganhar_massa',
    });

    expect(bulk.targetKcal).toBe(Math.round(base.tdee * 1.12));
  });
});

describe('scaleFoodItem e sumMacros', () => {
  it('mantém precisão nutricional mesmo passando por 0g e retornando a 150g', () => {
    const arroz = createFoodItemFromPer100g(
      'Arroz branco cozido',
      150,
      { kcal: 128, carboidratos_g: 28.1, proteinas_g: 2.5, gorduras_g: 0.2, fibras_g: 1.6 },
      'taco'
    );

    expect(arroz.kcal).toBe(192);
    const zeroed = scaleFoodItem(arroz, 0);
    expect(zeroed.kcal).toBe(0);
    expect(zeroed.carboidratos_g).toBe(0);

    const restored = scaleFoodItem(zeroed, 150);
    expect(restored.kcal).toBe(192);
    expect(restored.carboidratos_g).toBe(42.2);
  });

  it('soma corretamente múltiplos alimentos', () => {
    const a = createFoodItemFromPer100g(
      'Arroz',
      100,
      { kcal: 128, carboidratos_g: 28.1, proteinas_g: 2.5, gorduras_g: 0.2, fibras_g: 1.6 },
      'taco'
    );
    const b = createFoodItemFromPer100g(
      'Feijão',
      100,
      { kcal: 76, carboidratos_g: 13.6, proteinas_g: 4.8, gorduras_g: 0.5, fibras_g: 8.5 },
      'taco'
    );

    const total = sumMacros([a, b]);
    expect(total.kcal).toBe(204);
    expect(total.carboidratos_g).toBe(41.7);
    expect(total.proteinas_g).toBe(7.3);
    expect(total.fibras_g).toBe(10.1);
  });
});

describe('calculateImc (OMS)', () => {
  it('calcula 82 kg / 174 cm como IMC 27,1 (Sobrepeso) e faixa saudável correta', () => {
    const res = calculateImc(82, 174, 18);
    expect(res.imc).toBe(27.1);
    expect(res.category).toBe('sobrepeso');
    expect(res.label).toBe('Sobrepeso');
    expect(res.pesoMinSaudavelKg).toBe(56);
    expect(res.pesoMaxSaudavelKg).toBe(75.4);
    expect(res.ageNote).toBeUndefined();
  });

  it('classifica corretamente todas as faixas da tabela OMS', () => {
    expect(calculateImc(50, 175).category).toBe('abaixo');
    expect(calculateImc(70, 175).category).toBe('adequado');
    expect(calculateImc(82, 174).category).toBe('sobrepeso');
    expect(calculateImc(95, 174).category).toBe('obesidade_1');
    expect(calculateImc(110, 174).category).toBe('obesidade_2');
    expect(calculateImc(130, 174).category).toBe('obesidade_3');
  });

  it('exibe nota etária para menores de 18 e pessoas com 60+ anos', () => {
    expect(calculateImc(60, 165, 15).ageNote).toMatch(/menores de 18/i);
    expect(calculateImc(70, 170, 65).ageNote).toMatch(/60 anos ou mais/i);
  });
});

describe('inferFoodUnit (g vs ml)', () => {
  it('classifica bebidas e líquidos como ml e alimentos sólidos como g', () => {
    expect(inferFoodUnit('Cerveja pilsen')).toBe('ml');
    expect(inferFoodUnit('Suco integral de uva')).toBe('ml');
    expect(inferFoodUnit('Café com leite sem açúcar')).toBe('ml');
    expect(inferFoodUnit('Refrigerante zero')).toBe('ml');
    expect(inferFoodUnit('Batata frita')).toBe('g');
    expect(inferFoodUnit('Arroz branco cozido')).toBe('g');
    expect(inferFoodUnit('Produto custom', 'ml')).toBe('ml');
  });
});

describe('estimateHouseholdMeasure (medidas caseiras sem balança)', () => {
  it('converte alimentos brasileiros comuns para medidas caseiras legíveis', () => {
    expect(estimateHouseholdMeasure('Arroz branco cozido', 120)).toBe('4 colheres de sopa');
    expect(estimateHouseholdMeasure('Feijão carioca cozido', 100)).toBe('1 concha média');
    expect(estimateHouseholdMeasure('Peito de frango grelhado', 120)).toBe(
      '1 filé médio (palma da mão)'
    );
    expect(estimateHouseholdMeasure('Ovo de galinha cozido', 100)).toBe('2 ovos');
    expect(estimateHouseholdMeasure('Azeite de oliva extra virgem', 5)).toBe('1 colher de chá');
    expect(estimateHouseholdMeasure('Azeite de oliva extra virgem', 12)).toBe('1 colher de sopa');
    expect(estimateHouseholdMeasure('Chá verde sem açúcar', 200, 'ml')).toBe('1 xícara');
    expect(estimateHouseholdMeasure('Suco de laranja', 200, 'ml')).toBe('1 copo americano');
    expect(estimateHouseholdMeasure('Banana prata', 80)).toBe('1 unidade média');
    expect(estimateHouseholdMeasure('Pão francês', 50)).toBe('1 pão francês');
    expect(estimateHouseholdMeasure('Iogurte natural integral', 170)).toBe('1 pote');
  });
});
