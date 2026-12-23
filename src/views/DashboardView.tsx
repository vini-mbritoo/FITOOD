import { Camera, Moon, Plus, Sun } from 'lucide-react';
import { CalorieRing } from '../components/CalorieRing';
import { HydrationCard } from '../components/HydrationCard';
import { MacroBar } from '../components/MacroBar';
import { MealCard } from '../components/MealCard';
import type { AiMode, DailyGoals, HydrationDay, MealEntry } from '../types/nutrition';
import { formatDatePtBr, getLocalDateKey } from '../utils/date';
import { sumMealsForDate } from '../utils/nutrition';

interface DashboardViewProps {
  meals: MealEntry[];
  goals: DailyGoals;
  hydrationToday: HydrationDay;
  aiMode: AiMode;
  userName?: string;
  resolvedTheme: 'claro' | 'escuro';
  onToggleTheme: () => void;
  onOpenCamera: () => void;
  onAddWater: (ml: number) => void;
  onUndoWater: () => void;
  onEditMeal: (meal: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
}

export function DashboardView({
  meals,
  goals,
  hydrationToday,
  userName,
  resolvedTheme,
  onToggleTheme,
  onOpenCamera,
  onAddWater,
  onUndoWater,
  onEditMeal,
  onDeleteMeal,
}: DashboardViewProps) {
  const todayKey = getLocalDateKey();
  const todayMeals = meals
    .filter((meal) => meal.date === todayKey)
    .sort((a, b) => b.time.localeCompare(a.time));
  const totals = sumMealsForDate(meals, todayKey);
  const isDark = resolvedTheme === 'escuro';

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <p className="editorial-label">{formatDatePtBr(todayKey)}</p>
          <h1 className="mt-1 font-serif text-[32px] font-medium leading-[1.08] tracking-tight text-ink sm:text-[38px]">
            FITOOD
          </h1>
          {userName?.trim() && (
            <p className="mt-0.5 text-xs text-ink-secondary">
              Olá, <strong className="text-ink">{userName.trim()}</strong>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-hairline bg-elevated text-ink transition-colors hover:bg-well"
        >
          {isDark ? (
            <Sun className="h-[18px] w-[18px] text-macro-carb" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px] text-ink-secondary" aria-hidden="true" />
          )}
        </button>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
        <div className="space-y-8 lg:col-span-7">
          <CalorieRing
            consumed={totals.kcal}
            goal={goals.kcal}
            goalModeLabel={goals.modo === 'automatico' ? 'Meta automática' : 'Meta manual'}
          />

          <section aria-labelledby="titulo-refeicoes-hoje" className="border-t border-hairline pt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 id="titulo-refeicoes-hoje" className="editorial-label">
                Refeições de hoje
              </h2>
              <button
                type="button"
                onClick={onOpenCamera}
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-brand-ink underline-offset-4 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nova
              </button>
            </div>

            {todayMeals.length === 0 ? (
              <div className="border-t border-hairline pt-6">
                <p className="font-serif text-xl font-medium text-ink">
                  Nenhuma refeição registrada hoje
                </p>
                <p className="mt-1.5 max-w-[42ch] text-sm leading-relaxed text-ink-secondary">
                  Tire uma foto do prato ou adicione os alimentos manualmente.
                </p>
                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Fotografar primeira refeição
                </button>
              </div>
            ) : (
              <div className="border-t border-hairline">
                {todayMeals.map((meal) => (
                  <MealCard
                    key={meal.id}
                    meal={meal}
                    onEdit={onEditMeal}
                    onDelete={onDeleteMeal}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-7 lg:col-span-5">
          <section aria-labelledby="titulo-macros" className="space-y-4 border-t border-hairline pt-6 lg:border-t-0 lg:pt-0">
            <h2 id="titulo-macros" className="editorial-label">
              Macronutrientes
            </h2>
            <div className="space-y-4">
              <MacroBar
                label="Carboidratos"
                consumed={totals.carboidratos_g}
                goal={goals.carboidratos_g}
                barColorClass="bg-macro-carb-bar"
                textColorClass="text-macro-carb"
              />
              <MacroBar
                label="Proteínas"
                consumed={totals.proteinas_g}
                goal={goals.proteinas_g}
                barColorClass="bg-macro-protein"
                textColorClass="text-macro-protein"
              />
              <MacroBar
                label="Gorduras"
                consumed={totals.gorduras_g}
                goal={goals.gorduras_g}
                barColorClass="bg-macro-fat"
                textColorClass="text-macro-fat"
              />
              <MacroBar
                label="Fibras"
                consumed={totals.fibras_g}
                goal={goals.fibras_g}
                barColorClass="bg-macro-fiber"
                textColorClass="text-macro-fiber"
              />
            </div>
          </section>

          <div className="border-t border-hairline pt-6">
            <HydrationCard
              totalMl={hydrationToday.totalMl}
              goalMl={goals.aguaMl}
              hasEntries={hydrationToday.registros.length > 0}
              onAddWater={onAddWater}
              onUndoWater={onUndoWater}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
