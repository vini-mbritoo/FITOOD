import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { TACO_FOODS } from '../data/tacoFoods';
import type { FoodItem, FoodUnit, TacoReferenceFood } from '../types/nutrition';
import { sanitizePlainText } from '../utils/aiSchema';
import { createFoodItemFromPer100g, formatPtBrNumber, inferFoodUnit } from '../utils/nutrition';

interface FoodPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFood: (item: FoodItem) => void;
}

export function FoodPickerModal({ isOpen, onClose, onAddFood }: FoodPickerModalProps) {
  const [activeTab, setActiveTab] = useState<'taco' | 'manual'>('taco');
  const [query, setQuery] = useState('');
  const [customGrams, setCustomGrams] = useState<Record<string, string>>({});

  const [manualName, setManualName] = useState('');
  const [manualGrams, setManualGrams] = useState('100');
  const [manualUnit, setManualUnit] = useState<FoodUnit>('g');
  const [manualKcal, setManualKcal] = useState('');
  const [manualCarb, setManualCarb] = useState('');
  const [manualProt, setManualProt] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [manualFiber, setManualFiber] = useState('0');
  const [manualError, setManualError] = useState('');

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = setTimeout(() => {
      searchRef.current?.focus();
    }, 50);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  const filteredFoods = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return TACO_FOODS;
    return TACO_FOODS.filter(
      (food) =>
        food.nome.toLowerCase().includes(normalized) ||
        food.categoria.toLowerCase().includes(normalized)
    );
  }, [query]);

  if (!isOpen) return null;

  const handleAddTacoFood = (food: TacoReferenceFood) => {
    const raw = customGrams[food.id] ?? String(food.porcaoPadraoG);
    const parsedGrams = Number(raw.replace(',', '.'));
    const safeGrams =
      Number.isFinite(parsedGrams) && parsedGrams > 0 ? parsedGrams : food.porcaoPadraoG;
    onAddFood(
      createFoodItemFromPer100g(food.nome, safeGrams, food.por100g, 'taco', undefined, food.unidade)
    );
    onClose();
  };

  const handleManualSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nome = sanitizePlainText(manualName, 80);
    const gramas = Number(manualGrams.replace(',', '.'));
    const kcal = Number(manualKcal.replace(',', '.'));
    const carb = Number((manualCarb || '0').replace(',', '.'));
    const prot = Number((manualProt || '0').replace(',', '.'));
    const fat = Number((manualFat || '0').replace(',', '.'));
    const fiber = Number((manualFiber || '0').replace(',', '.'));

    if (!nome) {
      setManualError('Informe o nome do alimento.');
      return;
    }
    if (!Number.isFinite(gramas) || gramas <= 0 || gramas > 3000) {
      setManualError(
        manualUnit === 'ml'
          ? 'Informe uma porção válida em ml (1 a 3000).'
          : 'Informe uma porção válida em gramas (1 a 3000).'
      );
      return;
    }
    if (
      !Number.isFinite(kcal) ||
      kcal < 0 ||
      !Number.isFinite(carb) ||
      carb < 0 ||
      !Number.isFinite(prot) ||
      prot < 0 ||
      !Number.isFinite(fat) ||
      fat < 0 ||
      !Number.isFinite(fiber) ||
      fiber < 0
    ) {
      setManualError('Calorias e macros devem ser números maiores ou iguais a zero.');
      return;
    }

    const factorTo100g = 100 / gramas;
    onAddFood(
      createFoodItemFromPer100g(
        nome,
        gramas,
        {
          kcal: kcal * factorTo100g,
          carboidratos_g: carb * factorTo100g,
          proteinas_g: prot * factorTo100g,
          gorduras_g: fat * factorTo100g,
          fibras_g: fiber * factorTo100g,
        },
        'manual',
        undefined,
        manualUnit
      )
    );
    setManualName('');
    setManualUnit('g');
    setManualKcal('');
    setManualCarb('');
    setManualProt('');
    setManualFat('');
    setManualFiber('0');
    setManualError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A211C]/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal-alimento"
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[16px] border border-hairline bg-elevated sm:rounded-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 id="titulo-modal-alimento" className="font-serif text-xl font-medium text-ink">
            Adicionar alimento
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-ink-secondary hover:bg-well hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex border-b border-hairline px-5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'taco'}
            onClick={() => setActiveTab('taco')}
            className={`min-h-[44px] flex-1 border-b-2 text-sm transition-colors ${
              activeTab === 'taco'
                ? 'border-brand font-semibold text-ink'
                : 'border-transparent font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            Tabela TACO (Brasil)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'manual'}
            onClick={() => setActiveTab('manual')}
            className={`min-h-[44px] flex-1 border-b-2 text-sm transition-colors ${
              activeTab === 'manual'
                ? 'border-brand font-semibold text-ink'
                : 'border-transparent font-medium text-ink-secondary hover:text-ink'
            }`}
          >
            Entrada manual
          </button>
        </div>

        {activeTab === 'taco' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="border-b border-hairline px-5 py-3.5">
              <label htmlFor="busca-taco" className="sr-only">
                Buscar alimento na Tabela TACO
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-ink-secondary"
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  id="busca-taco"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ex.: arroz, feijão, tapioca..."
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper pl-9 pr-16 text-sm text-ink placeholder:text-ink-secondary/70"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 px-1.5 py-1 font-mono text-[11px] font-medium text-ink-secondary hover:text-ink"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <p className="mt-2 font-mono text-[11px] text-ink-secondary">
                {filteredFoods.length} item(ns) na base TACO
              </p>
            </div>

            <div className="flex-1 divide-y divide-hairline overflow-y-auto px-5">
              {filteredFoods.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-ink">Nenhum alimento encontrado.</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Limpe a busca ou cadastre pela aba Entrada manual.
                  </p>
                </div>
              ) : (
                filteredFoods.map((food) => {
                  const gramsValue = customGrams[food.id] ?? String(food.porcaoPadraoG);
                  const unit = food.unidade ?? inferFoodUnit(food.nome);
                  return (
                    <div
                      key={food.id}
                      className="flex items-center justify-between gap-2.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{food.nome}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
                          {food.categoria} · {formatPtBrNumber(food.por100g.kcal, 0)} kcal/100{unit}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <label htmlFor={`gramas-${food.id}`} className="sr-only">
                          {unit === 'ml' ? `Mililitros de ${food.nome}` : `Gramas de ${food.nome}`}
                        </label>
                        <input
                          id={`gramas-${food.id}`}
                          type="number"
                          inputMode="decimal"
                          min={1}
                          max={3000}
                          value={gramsValue}
                          onChange={(e) =>
                            setCustomGrams((prev) => ({ ...prev, [food.id]: e.target.value }))
                          }
                          className="h-9 w-16 rounded-[8px] border border-hairline bg-paper px-2 text-center font-mono text-xs text-ink tabular-nums"
                        />
                        <span className="font-mono text-[11px] text-ink-secondary">{unit}</span>
                        <button
                          type="button"
                          onClick={() => handleAddTacoFood(food)}
                          aria-label={`Adicionar ${food.nome}`}
                          className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-brand text-white hover:bg-brand-hover"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="overflow-y-auto p-5 space-y-4" noValidate>
            <div>
              <label htmlFor="manual-nome" className="mb-1 block text-xs font-semibold text-ink">
                Nome do alimento *
              </label>
              <input
                id="manual-nome"
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Ex.: Pão de queijo caseiro"
                className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 text-sm text-ink"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-gramas" className="mb-1 block text-xs font-semibold text-ink">
                  Porção ({manualUnit}) *
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="manual-gramas"
                    type="number"
                    inputMode="decimal"
                    value={manualGrams}
                    onChange={(e) => setManualGrams(e.target.value)}
                    className="min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                  />
                  <div
                    role="radiogroup"
                    aria-label="Unidade da porção"
                    className="flex overflow-hidden rounded-[10px] border border-hairline bg-paper"
                  >
                    {(['g', 'ml'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        role="radio"
                        aria-checked={manualUnit === u}
                        onClick={() => setManualUnit(u)}
                        className={`min-h-[44px] px-2.5 font-mono text-xs font-semibold transition-colors ${
                          manualUnit === u
                            ? 'bg-brand text-white'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="manual-kcal" className="mb-1 block text-xs font-semibold text-ink">
                  Calorias (kcal) *
                </label>
                <input
                  id="manual-kcal"
                  type="number"
                  inputMode="decimal"
                  value={manualKcal}
                  onChange={(e) => setManualKcal(e.target.value)}
                  placeholder="Ex.: 220"
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-carb" className="mb-1 block text-xs font-semibold text-ink">
                  Carboidratos (g)
                </label>
                <input
                  id="manual-carb"
                  type="number"
                  inputMode="decimal"
                  value={manualCarb}
                  onChange={(e) => setManualCarb(e.target.value)}
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="manual-prot" className="mb-1 block text-xs font-semibold text-ink">
                  Proteínas (g)
                </label>
                <input
                  id="manual-prot"
                  type="number"
                  inputMode="decimal"
                  value={manualProt}
                  onChange={(e) => setManualProt(e.target.value)}
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="manual-fat" className="mb-1 block text-xs font-semibold text-ink">
                  Gorduras (g)
                </label>
                <input
                  id="manual-fat"
                  type="number"
                  inputMode="decimal"
                  value={manualFat}
                  onChange={(e) => setManualFat(e.target.value)}
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="manual-fiber" className="mb-1 block text-xs font-semibold text-ink">
                  Fibras (g)
                </label>
                <input
                  id="manual-fiber"
                  type="number"
                  inputMode="decimal"
                  value={manualFiber}
                  onChange={(e) => setManualFiber(e.target.value)}
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-paper px-3 font-mono text-sm text-ink tabular-nums"
                />
              </div>
            </div>

            {manualError && (
              <p
                role="alert"
                className="border-l-2 border-danger bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
              >
                {manualError}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              Incluir na refeição
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
