import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { PaywallModal } from '../components/PaywallModal';
import { analyzeMealImage } from '../services/aiAnalyzer';
import { DEFAULT_AI_CONFIG } from '../services/storage';
import { AuthView } from '../views/AuthView';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('FITOOD SaaS Comercial — UI limpa, Paywall e Auth', () => {
  beforeEach(() => {
    window.localStorage.setItem(
      'nutrivision_v1_onboarding',
      JSON.stringify({ completed: true, returningUser: true })
    );
  });
  it('não exibe controles de admin, BYOK, proxy ou chave de API em Ajustes', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Ajustes' }));

    await screen.findByRole('heading', { name: 'Conta e Assinatura' });
    expect(screen.getByText('Plano Grátis')).toBeInTheDocument();
    expect(screen.getByText('Fotos comida')).toBeInTheDocument();
    expect(screen.getByText('Tabelas hoje')).toBeInTheDocument();
    expect(screen.getByText('Cardápio IA')).toBeInTheDocument();
    expect(screen.getByText('Exclusivo Pro')).toBeInTheDocument();

    expect(screen.queryByText(/BYOK/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Endpoint Proxy/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/URL HTTPS do proxy/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Chave de API/i)).not.toBeInTheDocument();
  });

  it('abre PaywallModal pelos Ajustes e informa de forma honesta sem simular compra falsa', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Ajustes' }));

    await user.click(screen.getByRole('button', { name: 'Conhecer FITOOD Pro' }));
    const dialog = screen.getByRole('dialog', { name: 'FITOOD Pro' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('R$ 12,00/mês')).toBeInTheDocument();
    expect(within(dialog).getByText('R$ 80,00')).toBeInTheDocument();
    expect(within(dialog).getByText('Fotos de comida / dia')).toBeInTheDocument();
    expect(within(dialog).getByText('Tabelas nutricionais / dia')).toBeInTheDocument();
    expect(within(dialog).getByText('Cardápio personalizado IA')).toBeInTheDocument();
    expect(within(dialog).getByText('Exclusivo Pro')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Ilimitado')).toHaveLength(2);

    await user.click(within(dialog).getByRole('button', { name: 'Assinar pela Google Play' }));
    expect(
      await within(dialog).findByText(/VITE_REVENUECAT_ANDROID_KEY/i)
    ).toBeInTheDocument();
  });

  it('PaywallModal permite alternar entre Plano 12 meses e Plano 3 meses e exibir aviso de cota atingida', async () => {
    const user = userEvent.setup();
    render(
      <PaywallModal
        isOpen
        onClose={() => {}}
        quotaReason="Você atingiu o limite diário de 3 análises por foto do plano Grátis."
      />
    );

    expect(
      screen.getByText(/limite diário de 3 análises por foto do plano Grátis/i)
    ).toBeInTheDocument();

    const trimestral = screen.getByRole('radio', { name: /Plano 3 meses/i });
    await user.click(trimestral);
    expect(trimestral).toHaveAttribute('aria-checked', 'true');
  });

  it('AuthView renderiza abas Entrar/Criar conta, valida e-mail e permite usar offline', async () => {
    const user = userEvent.setup();
    const onOffline = vi.fn();
    render(<AuthView onContinueOffline={onOffline} />);

    expect(screen.getByRole('heading', { name: 'FITOOD' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('E-mail'), 'invalido');
    await user.click(screen.getByRole('button', { name: 'Entrar no FITOOD' }));
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Criar conta' }));
    expect(screen.getByRole('button', { name: 'Criar conta gratuita' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(screen.getByRole('button', { name: 'Enviar link de recuperação' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Usar offline' }));
    expect(onOffline).toHaveBeenCalledTimes(1);
  });

  it('analyzeMealImage retorna code QUOTA_EXCEEDED quando Edge Function responde 402', async () => {
    vi.doMock('../services/supabaseClient', () => ({
      SUPABASE_URL: 'https://fitood-test.supabase.co',
      SUPABASE_ANON_KEY: 'test-anon-key',
      isCloudConfigured: true,
      isPlayBillingConfigured: false,
      supabase: null,
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 402,
        json: async () => ({
          code: 'QUOTA_EXCEEDED',
          error: 'Limite diário atingido.',
          limit: 3,
          used: 3,
          remaining: 0,
          planTier: 'free',
        }),
      })
    );

    const { analyzeMealImage: cloudAnalyze } = await import('../services/aiAnalyzer');
    const result = await cloudAnalyze({
      imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'cloud' },
      accessToken: 'fake-jwt-token',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('QUOTA_EXCEEDED');
      expect(result.quota?.limit).toBe(3);
      expect(result.quota?.remaining).toBe(0);
    }

    expect(typeof analyzeMealImage).toBe('function');
  });

  it('generateDailyMealPlan retorna code PRO_REQUIRED quando Edge Function responde 402 PRO_REQUIRED', async () => {
    vi.doMock('../services/supabaseClient', () => ({
      SUPABASE_URL: 'https://fitood-test.supabase.co',
      SUPABASE_ANON_KEY: 'test-anon-key',
      isCloudConfigured: true,
      isPlayBillingConfigured: false,
      supabase: null,
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 402,
        json: async () => ({
          code: 'PRO_REQUIRED',
          error: 'O Cardápio Personalizado com IA é exclusivo do FITOOD Pro.',
          limit: 0,
          used: 0,
          remaining: 0,
          planTier: 'free',
        }),
      })
    );

    const { generateDailyMealPlan: cloudPlan } = await import('../services/mealPlanner');
    const result = await cloudPlan({
      goals: {
        modo: 'automatico',
        kcal: 2000,
        carboidratos_g: 220,
        proteinas_g: 140,
        gorduras_g: 60,
        fibras_g: 30,
        aguaMl: 2500,
      },
      profile: {
        pesoKg: 72,
        alturaCm: 172,
        idade: 30,
        sexo: 'masculino',
        atividade: 'moderado',
        objetivo: 'manter',
      },
      includeSnack: true,
      preferences: '',
      aiConfig: { ...DEFAULT_AI_CONFIG, mode: 'cloud' },
      accessToken: 'fake-jwt-token',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('PRO_REQUIRED');
    }
  });

  it('formatPlanLabel exibe FITOOD Pro Vitalício para pro_lifetime', async () => {
    const { formatPlanLabel } = await import('../services/billing');
    expect(formatPlanLabel('pro_lifetime')).toBe('FITOOD Pro Vitalício');
  });

  it('oculta botões de reset para Free/Pro comum e exibe apenas para Pro Vitalício', async () => {
    const { SettingsView } = await import('../views/SettingsView');
    const { createDefaultQuota } = await import('../services/billing');
    const { DEFAULT_DAILY_GOALS, DEFAULT_USER_PROFILE } = await import('../utils/nutrition');

    const baseProps = {
      profile: DEFAULT_USER_PROFILE,
      goals: DEFAULT_DAILY_GOALS,
      theme: 'claro' as const,
      userEmail: 'teste@fitood.app',
      quota: createDefaultQuota(true),
      onOpenPaywall: () => {},
      onRedoOnboarding: () => {},
      onSignOut: () => {},
      onDeleteAccount: async () => {},
      onUpdateTheme: () => {},
      onUpdateProfile: () => {},
      onUpdateGoals: () => {},
      onExportBackup: () => {},
      onImportBackup: () => {},
      onClearAllData: () => {},
    };

    const { rerender } = render(
      <SettingsView
        {...baseProps}
        subscription={{
          planTier: 'pro_annual',
          status: 'active',
          isPro: true,
          currentPeriodEnd: null,
          willRenew: true,
        }}
      />
    );
    expect(screen.queryByRole('button', { name: 'Resetar todos os limites' })).not.toBeInTheDocument();

    const resetSpy = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    rerender(
      <SettingsView
        {...baseProps}
        subscription={{
          planTier: 'pro_lifetime',
          status: 'active',
          isPro: true,
          currentPeriodEnd: null,
          willRenew: false,
        }}
        onResetQuota={resetSpy}
      />
    );

    expect(screen.getByRole('button', { name: 'Resetar fotos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resetar tabelas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resetar cardápios' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resetar todos os limites' }));
    expect(resetSpy).toHaveBeenCalledWith('all');
  });

  it('resetLifetimeQuota trata sucesso 200 e bloqueio 403', async () => {
    vi.doMock('../services/supabaseClient', () => ({
      SUPABASE_URL: 'https://fitood-test.supabase.co',
      SUPABASE_ANON_KEY: 'test-anon-key',
      isCloudConfigured: true,
      isPlayBillingConfigured: false,
      supabase: null,
    }));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          quota: {
            mealScansUsed: 0,
            mealScansLimit: 30,
            mealScansRemaining: 30,
            labelScansUsed: 0,
            labelScansLimit: 20,
            labelScansRemaining: 20,
            plansUsed: 0,
            plansLimit: 10,
            plansRemaining: 10,
            usageDate: '2026-12-22',
          },
        }),
      })
    );

    const { resetLifetimeQuota } = await import('../services/billing');
    const okRes = await resetLifetimeQuota('vip-jwt', 'meal_plan');
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.quota.plansRemaining).toBe(10);
    }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ error: 'Recurso exclusivo do FITOOD Pro Vitalício.' }),
      })
    );
    const deniedRes = await resetLifetimeQuota('free-jwt', 'all');
    expect(deniedRes.ok).toBe(false);
  });
});
