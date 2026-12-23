import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';

describe('FITOOD — Fluxos críticos do MVP', () => {
  beforeEach(() => {
    window.localStorage.setItem(
      'nutrivision_v1_onboarding',
      JSON.stringify({ completed: true, returningUser: true })
    );
  });
  it('permite registrar e desfazer hidratação no dashboard e alternar modo escuro', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    expect(screen.getByText('0 ml')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+250 ml' }));
    expect(screen.getByText('250 ml')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+500 ml' }));
    expect(screen.getByText('750 ml')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Desfazer último registro de água' }));
    expect(screen.getByText('250 ml')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ativar modo escuro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: 'Ativar modo claro' })).toBeInTheDocument();
  });

  it('executa fluxo completo: simular, editar gramas, salvar, editar no histórico e excluir', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });

    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Câmera' }));

    await screen.findByRole('heading', { name: 'Scanner de refeição' });
    await user.click(screen.getByRole('button', { name: 'Simular análise' }));

    const riceInput = await screen.findByLabelText('Gramas de Arroz branco cozido');
    expect(riceInput).toHaveValue(150);

    await user.click(screen.getByRole('button', { name: 'Aumentar 10 gramas de Arroz branco cozido' }));
    expect(riceInput).toHaveValue(160);

    await user.click(screen.getByRole('button', { name: 'Salvar no diário' }));

    await screen.findByRole('heading', { name: 'FITOOD' });
    expect(await screen.findByText(/Arroz branco cozido/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: 'Histórico' }));
    await screen.findByRole('heading', { name: 'Histórico' });
    await user.click(screen.getByRole('button', { name: 'Editar' }));

    await screen.findByRole('heading', { name: 'Editar refeição' });
    const editedRiceInput = await screen.findByLabelText('Gramas de Arroz branco cozido');
    expect(editedRiceInput).toHaveValue(160);
    await user.click(screen.getByRole('button', { name: 'Aumentar 10 gramas de Arroz branco cozido' }));
    expect(editedRiceInput).toHaveValue(170);
    await user.click(screen.getByRole('button', { name: 'Atualizar refeição' }));

    await screen.findByRole('heading', { name: 'FITOOD' });
    await user.click(within(nav).getByRole('button', { name: 'Histórico' }));
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));

    await waitFor(() => {
      expect(screen.getByText('Seu histórico ainda está vazio')).toBeInTheDocument();
    });
  });

  it('oferece modo separado de Tabela nutricional no Scanner e simula leitura', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Câmera' }));

    await user.click(screen.getByRole('radio', { name: 'Tabela nutricional' }));
    expect(screen.getByRole('button', { name: 'Foto da tabela nutricional' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Simular leitura da tabela' }));

    const matches = await screen.findAllByText(/rótulo simulado/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it('gera cardápio completo com 6 refeições + refeição livre e registra uma refeição no diário', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Cardápio' }));

    await screen.findByRole('heading', { name: 'Cardápio' });
    await user.click(screen.getByRole('button', { name: 'Gerar cardápio completo' }));

    expect(await screen.findByRole('heading', { name: 'Café da Manhã' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lanche da Manhã' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Almoço' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lanche da Tarde' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jantar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ceia' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Refeição Livre' })).toBeInTheDocument();

    const logButton = screen.getByRole('button', { name: 'Registrar Opção 1 no diário' });
    await user.click(logButton);
    expect(screen.getByText('Café da Manhã (Opção 1) registrado no diário.')).toBeInTheDocument();
  });

  it('permite apagar e redigitar Peso, Altura e Idade sem travar nos valores mínimos', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Ajustes' }));

    const peso = await screen.findByLabelText('Peso (kg)');
    const altura = screen.getByLabelText('Altura (cm)');
    const idade = screen.getByLabelText('Idade (anos)');

    await user.clear(peso);
    expect(peso).toHaveValue('');
    await user.type(peso, '82');
    expect(peso).toHaveValue('82');

    await user.clear(altura);
    expect(altura).toHaveValue('');
    await user.type(altura, '180');
    expect(altura).toHaveValue('180');

    await user.clear(idade);
    expect(idade).toHaveValue('');
    await user.type(idade, '26');
    expect(idade).toHaveValue('26');

    await user.tab();
    expect(screen.getByText(/1\.820 kcal/)).toBeInTheDocument();
    expect(screen.getByText('25,3')).toBeInTheDocument();
    expect(screen.getByText('Tabela de referência (OMS)')).toBeInTheDocument();
    expect(screen.getByText('Atual')).toBeInTheDocument();
  });

  it('recalcula meta automática Mifflin-St Jeor e abre modal de Privacidade nos Ajustes', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'FITOOD' });
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(nav).getByRole('button', { name: 'Ajustes' }));

    await screen.findByRole('heading', { name: 'Ajustes' });
    await user.selectOptions(screen.getByLabelText('Objetivo'), 'emagrecer');
    expect(screen.getByText(/Meta ativa/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Privacidade, Termos e Transparência de IA' })
    );
    expect(screen.getByRole('dialog', { name: 'Privacidade, Termos e IA' })).toBeInTheDocument();
    expect(screen.getByText(/Minuta técnica/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entendi' }));
    expect(
      screen.queryByRole('dialog', { name: 'Privacidade, Termos e IA' })
    ).not.toBeInTheDocument();
  });
});
