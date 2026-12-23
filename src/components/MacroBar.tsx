import { formatPtBrNumber } from '../utils/nutrition';

interface MacroBarProps {
  label: string;
  consumed: number;
  goal: number;
  barColorClass: string;
  textColorClass: string;
}

export function MacroBar({
  label,
  consumed,
  goal,
  barColorClass,
  textColorClass,
}: MacroBarProps) {
  const safeGoal = Math.max(1, goal);
  const percent = Math.min(100, Math.round((consumed / safeGoal) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink">{label}</span>
        <span className="font-mono text-xs text-ink-secondary tabular-nums">
          <strong className={`font-semibold ${textColorClass}`}>
            {formatPtBrNumber(consumed, 1)} g
          </strong>
          <span className="text-ink-secondary/80"> / {formatPtBrNumber(safeGoal, 0)} g</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label}: ${formatPtBrNumber(consumed, 1)} de ${formatPtBrNumber(safeGoal, 0)} gramas`}
        aria-valuenow={Math.round(consumed)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeGoal)}
        className="h-1.5 w-full overflow-hidden rounded-full bg-well"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${barColorClass}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
