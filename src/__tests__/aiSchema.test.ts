import { describe, expect, it } from 'vitest';
import { sanitizePlainText, validateAiMealResponse } from '../utils/aiSchema';

describe('sanitizePlainText (SEC-11)', () => {
  it('remove tags HTML e caracteres de controle', () => {
    const cleaned = sanitizePlainText('<script>alert(1)</script>Arroz\u0000 cozido', 80);
    expect(cleaned).not.toContain('<script>');
    expect(cleaned).not.toContain('</script>');
    expect(cleaned).toContain('Arroz cozido');
  });
});

describe('validateAiMealResponse (SEC-49)', () => {
  it('valida resposta JSON encapsulada em bloco markdown', () => {
    const raw = [
      '```json',
      JSON.stringify({
        alimentos: [
          {
            nome: 'Frango grelhado',
            gramas_estimadas: 150,
            kcal: 238.5,
            carboidratos_g: 0,
            proteinas_g: 48,
            gorduras_g: 3.8,
            fibras_g: 0,
          },
        ],
        observacao: 'Estimativa padrão TACO.',
      }),
      '```',
    ].join('\n');

    const result = validateAiMealResponse(raw, 'ia');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.items).toHaveLength(1);
      expect(result.items[0].nome).toBe('Frango grelhado');
      expect(result.items[0].gramas_estimadas).toBe(150);
      expect(result.observacao).toBe('Estimativa padrão TACO.');
    }
  });

  it('rejeita JSON malformado ou lista vazia', () => {
    expect(validateAiMealResponse('texto inválido').ok).toBe(false);
    expect(validateAiMealResponse({ alimentos: [] }).ok).toBe(false);
  });

  it('limita valores numéricos extremos e sanitiza nomes maliciosos', () => {
    const result = validateAiMealResponse({
      alimentos: [
        {
          nome: '<img src=x onerror=alert(1)>Feijão',
          gramas_estimadas: 99999,
          kcal: 999999,
          carboidratos_g: -50,
          proteinas_g: 10,
          gorduras_g: 2,
          fibras_g: 5,
        },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.items[0].nome).toBe('Feijão');
      expect(result.items[0].gramas_estimadas).toBe(3000);
      expect(result.items[0].kcal).toBe(5000);
      expect(result.items[0].carboidratos_g).toBe(0);
    }
  });

  it('preserva unidade ml explícita ou inferida para bebidas', () => {
    const result = validateAiMealResponse({
      alimentos: [
        {
          nome: 'Cerveja pilsen',
          gramas_estimadas: 250,
          kcal: 105,
          carboidratos_g: 8.8,
          proteinas_g: 0.8,
          gorduras_g: 0,
          fibras_g: 0,
        },
        {
          nome: 'Porção do rótulo',
          gramas_estimadas: 200,
          unidade: 'ml',
          kcal: 110,
          carboidratos_g: 25,
          proteinas_g: 0,
          gorduras_g: 0,
          fibras_g: 0,
        },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.items[0].unidade).toBe('ml');
      expect(result.items[1].unidade).toBe('ml');
    }
  });
});
