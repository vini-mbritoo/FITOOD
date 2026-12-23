import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { MealCard } from '../components/MealCard';
import type { HydrationDay, MealEntry, MealType } from '../types/nutrition';
import { MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, formatDatePtBr } from '../utils/date';
import { formatPtBrNumber, sumMacros } from '../utils/nutrition';

interface HistoryViewProps {
  meals: MealEntry[];
  hydration: Record<string, HydrationDay>;
  onEditMeal: (meal: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
}

export function HistoryView({ meals, hydration, onEditMeal, onDeleteMeal }: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<MealType | 'todas'>('todas');

  const hasFilters = searchQuery.trim() !== '' || typeFilter !== 'todas';

  const filteredMeals = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return meals.filter((meal) => {
      if (typeFilter !== 'todas' && meal.tipo !== typeFilter) return false;
      if (!query) return true;
      const inItems = meal.itens.some((item) => item.nome.toLowerCase().includes(query));
      const inType = MEAL_TYPE_LABELS[meal.tipo].toLowerCase().includes(query);
      return inItems || inType;
    });
  }, [meals, searchQuery, typeFilter]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, MealEntry[]>();
    for (const meal of filteredMeals) {
      const current = groups.get(meal.date) ?? [];
      current.push(meal);
      groups.set(meal.date, current);
    }
    return Array.from(groups.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([date, dayMeals]) => ({
        date,
        meals: dayMeals.sort((a, b) => b.time.localeCompare(a.time)),
        totals: sumMacros(dayMeals.flatMap((m) => m.itens)),
        waterMl: hydration[date]?.totalMl ?? 0,
      }));
  }, [filteredMeals, hydration]);

  return (
    <div className="max-w-3xl space-y-7">
      <header className="border-b border-hairline pb-5">
        <p className="editorial-label">Arquivo alimentar</p>
        <h1 className="mt-1.5 font-serif text-[30px] font-medium leading-tight tracking-tight text-ink sm:text-[36px]">
          Histórico
        </h1>
      </header>

      <section aria-label="Filtros do histórico" className="space-y-4">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-ink-secondary"
            aria-hidden="true"
          />
          <label htmlFor="busca-historico" className="sr-only">
            Buscar alimento no histórico
          </label>
          <input
            id="busca-historico"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar alimento (ex.: feijão)..."
            className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated pl-9 pr-10 text-sm text-ink placeholder:text-ink-secondary/70"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-well hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          className="flex flex-wrap gap-x-5 gap-y-2 border-b border-hairline"
          role="group"
          aria-label="Filtrar por tipo de refeição"
        >
          <button
            type="button"
            onClick={() => setTypeFilter('todas')}
            aria-pressed={typeFilter === 'todas'}
            className={`min-h-[38px] border-b-2 pb-2 text-xs transition-colors ${
              typeFilter === 'todas'
                ? 'border-brand font-semibold text-ink'
                : 'border-transparent font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            Todas
          </button>
          {MEAL_TYPE_ORDER.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              aria-pressed={typeFilter === type}
              className={`min-h-[38px] border-b-2 pb-2 text-xs transition-colors ${
                typeFilter === type
                  ? 'border-brand font-semibold text-ink'
                  : 'border-transparent font-medium text-ink-secondary hover:text-ink'
              }`}
            >
              {MEAL_TYPE_LABELS[type]}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] text-ink-secondary">
          <span>{filteredMeals.length} refeição(ões)</span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('todas');
              }}
              className="font-sans text-xs font-semibold text-brand-ink underline-offset-4 hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {groupedByDate.length === 0 ? (
        <div className="border-t border-hairline py-10">
          <h2 className="font-serif text-xl font-medium text-ink">
            {meals.length === 0
              ? 'Seu histórico ainda está vazio'
              : 'Nenhum resultado para os filtros aplicados'}
          </h2>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {meals.length === 0
              ? 'Suas refeições salvas aparecerão aqui agrupadas por dia.'
              : 'Limpe a busca ou selecione outro tipo de refeição.'}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByDate.map((group) => (
            <section key={group.date} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/20 pb-2.5">
                <h2 className="font-serif text-xl font-medium text-ink">
                  {formatDatePtBr(group.date)}
                </h2>
                <div className="flex flex-wrap items-baseline gap-3 font-mono text-xs tabular-nums">
                  <span className="font-semibold text-ink">
                    {formatPtBrNumber(group.totals.kcal, 0)} kcal
                  </span>
                  <span className="text-ink-secondary">
                    C {formatPtBrNumber(group.totals.carboidratos_g, 0)} · P{' '}
                    {formatPtBrNumber(group.totals.proteinas_g, 0)} · G{' '}
                    {formatPtBrNumber(group.totals.gorduras_g, 0)}
                  </span>
                  {group.waterMl > 0 && (
                    <span className="text-water">{formatPtBrNumber(group.waterMl, 0)} ml</span>
                  )}
                </div>
              </div>
              <div>
                {group.meals.map((meal) => (
                  <MealCard
                    key={meal.id}
                    meal={meal}
                    onEdit={onEditMeal}
                    onDelete={onDeleteMeal}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
