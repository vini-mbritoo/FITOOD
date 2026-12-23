import { formatPtBrNumber } from '../utils/nutrition';

interface CalorieRingProps {
  consumed: number;
  goal: number;
  goalModeLabel?: string;
}

export function CalorieRing({ consumed, goal, goalModeLabel = 'Meta automática' }: CalorieRingProps) {
  const safeGoal = Math.max(1, goal);
  const ratio = Math.min(1, Math.max(0, consumed / safeGoal));
  const percent = Math.round((consumed / safeGoal) * 100);
  const diff = Math.round(safeGoal - consumed);
  const isOver = diff < 0;

  return (
    <section
      aria-labelledby="titulo-balanco-energetico"
      className="rounded-[14px] bg-hero p-5 text-ink-hero sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="titulo-balanco-energetico"
          className="font-mono text-[11px] font-medium uppercase tracking-[0.09em] text-ink-hero-muted"
        >
          Hoje
        </h2>
        <span className="font-mono text-[11px] text-ink-hero-muted">{goalModeLabel}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-baseline gap-2">
          <span className="font-serif text-[44px] font-medium leading-none tracking-tight text-ink-hero tabular-nums sm:text-[56px]">
            {formatPtBrNumber(consumed, 0)}
          </span>
          <span className="font-mono text-sm text-ink-hero-muted">kcal</span>
        </div>
        <span className="font-mono text-xs text-ink-hero-muted tabular-nums">
          {percent}% da meta
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Calorias consumidas hoje"
        aria-valuenow={Math.round(consumed)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeGoal)}
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#2C4B3B]"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            isOver ? 'bg-[#E6A95C]' : 'bg-[#83CBA2]'
          }`}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-hero-muted">
            Meta
          </p>
          <p className="mt-1 font-mono text-base font-medium text-ink-hero tabular-nums">
            {formatPtBrNumber(safeGoal, 0)} kcal
          </p>
        </div>
        <div className="border-l border-white/15 pl-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-hero-muted">
            {isOver ? 'Acima da meta' : 'Restam'}
          </p>
          <p
            className={`mt-1 font-mono text-base font-medium tabular-nums ${
              isOver ? 'text-[#F3C07A]' : 'text-[#A2DFBB]'
            }`}
          >
            {isOver ? '+' : ''}
            {formatPtBrNumber(Math.abs(diff), 0)} kcal
          </p>
        </div>
      </div>
    </section>
  );
}
