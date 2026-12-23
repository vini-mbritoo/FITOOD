import { RotateCcw } from 'lucide-react';
import { formatPtBrNumber } from '../utils/nutrition';

interface HydrationCardProps {
  totalMl: number;
  goalMl: number;
  hasEntries: boolean;
  onAddWater: (ml: number) => void;
  onUndoWater: () => void;
}

const QUICK_AMOUNTS = [200, 250, 500];

export function HydrationCard({
  totalMl,
  goalMl,
  hasEntries,
  onAddWater,
  onUndoWater,
}: HydrationCardProps) {
  const safeGoal = Math.max(500, goalMl);
  const percent = Math.min(100, Math.round((totalMl / safeGoal) * 100));
  const glasses = Math.round((totalMl / 250) * 10) / 10;

  return (
    <section aria-labelledby="titulo-hidratacao" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 id="titulo-hidratacao" className="editorial-label">
            Hidratação
          </h2>
          <p className="mt-1 font-serif text-2xl font-medium leading-none text-water tabular-nums">
            {formatPtBrNumber(totalMl, 0)} ml
          </p>
        </div>
        <div className="text-right font-mono text-xs text-ink-secondary tabular-nums">
          <p>{formatPtBrNumber(glasses, 1)} {glasses === 1 ? 'copo' : 'copos'} (250 ml)</p>
          <p className="mt-0.5 text-ink-secondary/80">meta {formatPtBrNumber(safeGoal, 0)} ml</p>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={`Água consumida hoje: ${totalMl} de ${safeGoal} ml`}
        aria-valuenow={totalMl}
        aria-valuemin={0}
        aria-valuemax={safeGoal}
        className="h-1.5 w-full overflow-hidden rounded-full bg-well"
      >
        <div
          className="h-full rounded-full bg-water transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="space-y-2 pt-1">
        <div className="grid grid-cols-3 gap-2">
          {QUICK_AMOUNTS.map((ml) => (
            <button
              key={ml}
              type="button"
              onClick={() => onAddWater(ml)}
              className="min-h-[42px] whitespace-nowrap rounded-[10px] border border-hairline bg-elevated px-2.5 py-2 font-mono text-xs font-medium text-water transition-colors hover:border-water hover:bg-well tabular-nums"
            >
              +{ml} ml
            </button>
          ))}
        </div>
        {hasEntries && (
          <button
            type="button"
            onClick={onUndoWater}
            aria-label="Desfazer último registro de água"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Desfazer último registro</span>
          </button>
        )}
      </div>
    </section>
  );
}
