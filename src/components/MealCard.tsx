import { useState } from 'react';
import type { MealEntry } from '../types/nutrition';
import { MEAL_TYPE_LABELS } from '../utils/date';
import { formatPtBrNumber } from '../utils/nutrition';

interface MealCardProps {
  meal: MealEntry;
  onEdit: (meal: MealEntry) => void;
  onDelete: (mealId: string) => void;
}

export function MealCard({ meal, onEdit, onDelete }: MealCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const summaryNames = meal.itens
    .slice(0, 3)
    .map((item) => item.nome)
    .join(', ');
  const extraCount = meal.itens.length > 3 ? ` +${meal.itens.length - 3}` : '';

  return (
    <article className="border-b border-hairline py-4 last:border-b-0">
      <div className="flex gap-3.5">
        {meal.thumbnailDataUrl ? (
          <img
            src={meal.thumbnailDataUrl}
            alt={`Foto de ${MEAL_TYPE_LABELS[meal.tipo]} às ${meal.time}`}
            className="h-14 w-14 shrink-0 rounded-[8px] border border-hairline object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[8px] border border-hairline bg-well font-mono text-[11px] font-medium text-ink-secondary tabular-nums"
          >
            {meal.time}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="text-[15px] font-semibold text-ink">
                {MEAL_TYPE_LABELS[meal.tipo]}
              </h3>
              {meal.thumbnailDataUrl && (
                <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                  {meal.time}
                </span>
              )}
              {meal.aiMode === 'mock' && (
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-warn-text">
                  simulação
                </span>
              )}
            </div>
            <p className="shrink-0 font-serif text-lg font-medium leading-none text-ink tabular-nums">
              {formatPtBrNumber(meal.totais.kcal, 0)}{' '}
              <span className="font-mono text-[11px] text-ink-secondary">kcal</span>
            </p>
          </div>

          <p className="mt-1 text-sm leading-snug text-ink-secondary">
            {summaryNames}
            {extraCount}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
              <span className="text-macro-carb">
                C {formatPtBrNumber(meal.totais.carboidratos_g, 0)}g
              </span>
              <span className="text-macro-protein">
                P {formatPtBrNumber(meal.totais.proteinas_g, 0)}g
              </span>
              <span className="text-macro-fat">
                G {formatPtBrNumber(meal.totais.gorduras_g, 0)}g
              </span>
              {meal.totais.fibras_g > 0 && (
                <span className="text-macro-fiber">
                  F {formatPtBrNumber(meal.totais.fibras_g, 0)}g
                </span>
              )}
            </div>

            {confirmingDelete ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-medium text-danger">Remover?</span>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[34px] text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(meal.id)}
                  className="min-h-[34px] rounded-[8px] bg-danger-bg px-2.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  Confirmar exclusão
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onEdit(meal)}
                  className="min-h-[34px] text-xs font-medium text-ink-secondary underline-offset-4 hover:text-brand-ink hover:underline"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="min-h-[34px] text-xs font-medium text-danger underline-offset-4 hover:underline"
                >
                  Excluir
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
