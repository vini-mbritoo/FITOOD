import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { PaywallModal } from '../components/PaywallModal';
import { generateDailyMealPlan } from '../services/mealPlanner';
import { DEFAULT_AI_CONFIG, DEFAULT_ONBOARDING_PROFILE } from '../services/storage';
import { DEFAULT_DAILY_GOALS, DEFAULT_USER_PROFILE } from '../utils/nutrition';

describe('Onboarding inicial (Nutri+ 9 etapas), Cardápio completo e Novos planos', () => {
  it('direciona automaticamente para o questionário de 9 etapas, exibe precauções e monta cardápio com 6 refeições x 4 opções', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Vamos montar o seu plano' })
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Como podemos te chamar/i), 'Vinícius');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /Qual é a sua idade, peso e altura/i })
    ).toBeInTheDocument();
    const peso = screen.getByLabelText('Peso atual (kg)');
    await user.clear(peso);
    await user.type(peso, '82');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /Você possui alguma doença ou condição/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Sim' }));
    await user.click(screen.getByRole('button', { name: 'Hipertensão' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByRole('heading', { name: 'O que te move hoje?' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Ganhar massa/i }));
    await user.click(screen.getByRole('radio', { name: /Performance nos treinos/i }));
    await user.type(
      screen.getByLabelText(/Conte com suas palavras/i),
      'ficar mais forte no supino'
    );
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /Como é a sua rotina de movimento/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /5–6 vezes/i }));
    await user.click(screen.getByRole('radio', { name: /^Intensa/i }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /Qual tipo de dieta você segue/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Low Carb/i }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /Alergias e intolerâncias/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Amendoim' }));
    await user.click(screen.getByRole('button', { name: 'Lactose' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: /O que você gosta e evita/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Quantas refeições por dia/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Brócolis' }));
    await user.click(screen.getByRole('button', { name: 'Frango' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByRole('heading', { name: 'Seu plano está pronto, Vinícius' })
    ).toBeInTheDocument();
    expect(screen.getByText(/Precauções identificadas/i)).toBeInTheDocument();
    expect(screen.getByText(/Hipertensão:/i)).toBeInTheDocument();
    expect(screen.getByText('R$ 12,00/mês')).toBeInTheDocument();
    expect(screen.getByText('R$ 80,00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Montar meu cardápio completo' }));

    expect(await screen.findByRole('heading', { name: 'Cardápio' })).toBeInTheDocument();
    expect(await screen.findByText(/ficar mais forte no supino/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Precauções de saúde/i })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Café da Manhã' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lanche da Manhã' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Almoço' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lanche da Tarde' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jantar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ceia' })).toBeInTheDocument();

    const opt2 = screen.getByRole('tab', { name: 'Opção 2' });
    await user.click(opt2);
    expect(opt2).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('button', { name: 'Pular hoje' }));
    expect(screen.getByText('Pulada hoje')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reativar refeição' })).toBeInTheDocument();
  });

  it('substitui automaticamente carnes, ovos e laticínios quando dieta é vegana + intolerância a glúten', async () => {
    const result = await generateDailyMealPlan({
      goals: DEFAULT_DAILY_GOALS,
      profile: { ...DEFAULT_USER_PROFILE, objetivo: 'emagrecer' },
      preferences: '',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'mock' },
      onboarding: {
        ...DEFAULT_ONBOARDING_PROFILE,
        completed: true,
        nome: 'Ana',
        motivacao: 'saude_exames',
        tipoDieta: 'vegana',
        intolerancias: ['gluten'],
        restricoes: ['vegano', 'sem_gluten'],
        estiloCozinha: 'marmita',
        diasTreinoSemana: 4,
        localTreino: 'casa',
      },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      const allNames = result.plan.secoes
        .flatMap((s) => (s.opcoes ? s.opcoes.flatMap((o) => o.itens) : s.itens))
        .map((i) => i.nome.toLowerCase());

      expect(allNames.some((n) => n.includes('frango'))).toBe(false);
      expect(allNames.some((n) => n.includes('patinho'))).toBe(false);
      expect(allNames.some((n) => n.includes('tilápia'))).toBe(false);
      expect(allNames.some((n) => n.includes('salmão'))).toBe(false);
      expect(allNames.some((n) => n.includes('ovo'))).toBe(false);
      expect(allNames.some((n) => n.includes('queijo'))).toBe(false);
      expect(allNames.some((n) => n.includes('iogurte'))).toBe(false);
      expect(allNames.some((n) => n.includes('pão francês'))).toBe(false);
      expect(result.plan.motivacaoResumo).toContain('Ana');
      expect(result.plan.observacao).toContain('Vegana');
    }
  });

  it('PaywallModal exibe exatamente R$ 80,00 (3 meses) e R$ 12,00/mês (12 meses / R$ 144,00 anual)', () => {
    render(<PaywallModal isOpen onClose={() => {}} />);

    const dialog = screen.getByRole('dialog', { name: 'FITOOD Pro' });
    expect(within(dialog).getByText('Plano 3 meses')).toBeInTheDocument();
    expect(within(dialog).getByText('R$ 80,00')).toBeInTheDocument();
    expect(within(dialog).getByText('a cada 3 meses (R$ 26,67/mês)')).toBeInTheDocument();

    expect(within(dialog).getByText('Plano 12 meses')).toBeInTheDocument();
    expect(within(dialog).getByText('R$ 12,00/mês')).toBeInTheDocument();
    expect(within(dialog).getByText('R$ 144,00 cobrado anualmente')).toBeInTheDocument();
  });
});
