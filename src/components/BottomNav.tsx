import { Camera, Clock, Home, Moon, SlidersHorizontal, Sun, Utensils } from 'lucide-react';
import type { AiMode, AppTab } from '../types/nutrition';

interface BottomNavProps {
  activeTab: AppTab;
  aiMode?: AiMode;
  resolvedTheme: 'claro' | 'escuro';
  onToggleTheme: () => void;
  onSelectTab: (tab: AppTab) => void;
}

const AI_MODE_SHORT: Record<AiMode, string> = {
  cloud: 'IA FITOOD',
  mock: 'Modo local',
  proxy: 'Servidor HTTPS',
  byok: 'Chave externa',
};

export function BottomNav({
  activeTab,
  aiMode = 'mock',
  resolvedTheme,
  onToggleTheme,
  onSelectTab,
}: BottomNavProps) {
  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof Home;
    primary?: boolean;
  }> = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'cardapio', label: 'Cardápio', icon: Utensils },
    { id: 'camera', label: 'Câmera', icon: Camera, primary: true },
    { id: 'historico', label: 'Histórico', icon: Clock },
    { id: 'ajustes', label: 'Ajustes', icon: SlidersHorizontal },
  ];

  const isDark = resolvedTheme === 'escuro';

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-hairline bg-elevated/95 backdrop-blur-sm pb-safe lg:bottom-0 lg:right-auto lg:top-0 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-t-0 lg:bg-elevated lg:px-5 lg:py-8 lg:backdrop-blur-none"
    >
      <div className="hidden lg:block lg:border-b lg:border-hairline lg:pb-6">
        <p className="font-serif text-[28px] font-medium leading-none tracking-tight text-ink">
          FITOOD
        </p>
        <p className="editorial-label mt-2">Diário e cardápio</p>
      </div>

      <div className="mx-auto grid max-w-lg grid-cols-5 items-center gap-0.5 px-1.5 pt-1.5 lg:mx-0 lg:mt-6 lg:flex lg:max-w-none lg:flex-1 lg:flex-col lg:items-stretch lg:gap-1 lg:px-0 lg:pt-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          if (item.primary) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`order-none flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-full bg-brand px-1 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-brand-hover sm:px-2 sm:text-[11px] lg:order-first lg:mb-5 lg:min-h-[48px] lg:flex-row lg:justify-start lg:gap-2.5 lg:rounded-[10px] lg:px-4 lg:text-sm ${
                  isActive ? 'bg-brand-hover ring-2 ring-brand ring-offset-2 ring-offset-elevated' : ''
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 px-0.5 py-2 text-[10px] transition-colors sm:text-[11px] lg:min-h-[42px] lg:flex-row lg:justify-start lg:gap-3 lg:rounded-none lg:border-l-2 lg:px-3.5 lg:py-2 lg:text-sm ${
                isActive
                  ? 'font-semibold text-ink lg:border-brand'
                  : 'font-medium text-ink-secondary hover:text-ink lg:border-transparent lg:hover:border-hairline'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-0.5 w-5 rounded-full transition-colors lg:hidden ${
                  isActive ? 'bg-brand' : 'bg-transparent'
                }`}
              />
              <Icon
                className={`h-[17px] w-[17px] shrink-0 ${
                  isActive ? 'text-brand-ink' : 'text-ink-secondary'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="hidden lg:mt-auto lg:block lg:space-y-4 lg:border-t lg:border-hairline lg:pt-5">
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex min-h-[38px] w-full items-center gap-2.5 rounded-[8px] border border-hairline bg-paper px-3 text-xs font-medium text-ink transition-colors hover:bg-well"
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-macro-carb" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          )}
          <span>{isDark ? 'Modo claro' : 'Modo escuro'}</span>
        </button>

        <div>
          <p className="editorial-label">Conta</p>
          <p className="mt-1 font-mono text-xs text-ink">{AI_MODE_SHORT[aiMode]}</p>
        </div>
      </div>
    </nav>
  );
}
