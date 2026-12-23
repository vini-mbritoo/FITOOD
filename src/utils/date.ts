import type { MealType } from '../types/nutrition';

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  cafe_da_manha: 'Café da manhã',
  almoco: 'Almoço',
  jantar: 'Jantar',
  lanche: 'Lanche',
};

export const MEAL_TYPE_ORDER: MealType[] = ['cafe_da_manha', 'almoco', 'lanche', 'jantar'];

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTimeString(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function suggestMealTypeByHour(date: Date = new Date()): MealType {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'cafe_da_manha';
  if (hour >= 11 && hour < 15) return 'almoco';
  if (hour >= 15 && hour < 19) return 'lanche';
  return 'jantar';
}

export function formatDatePtBr(dateKey: string): string {
  const todayKey = getLocalDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterdayDate);

  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }

  const parsed = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(parsed)
    .replace(/\./g, '');

  if (dateKey === todayKey) {
    return `Hoje, ${parsed.getDate()} de ${new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(parsed)}`;
  }
  if (dateKey === yesterdayKey) {
    return `Ontem, ${formatted}`;
  }
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}
