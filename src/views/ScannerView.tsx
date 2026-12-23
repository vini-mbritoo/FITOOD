import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { FoodPickerModal } from '../components/FoodPickerModal';
import { MOCK_MEAL_PRESETS } from '../data/tacoFoods';
import { analyzeMealImage, type QuotaUpdatePayload } from '../services/aiAnalyzer';
import type { QuotaStatus } from '../services/billing';
import { captureMealPhoto } from '../services/camera';
import { isCloudConfigured } from '../services/supabaseClient';
import type { AiConfig, FoodItem, MealEntry, MealType, ScanKind } from '../types/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  getLocalDateKey,
  getLocalTimeString,
  suggestMealTypeByHour,
} from '../utils/date';
import { processImageForAnalysis } from '../utils/imageProcessor';
import {
  formatPtBrNumber,
  generateId,
  inferFoodUnit,
  resolveHouseholdMeasure,
  scaleFoodItem,
  sumMacros,
} from '../utils/nutrition';

interface ScannerViewProps {
  aiConfig: AiConfig;
  byokApiKey: string;
  accessToken?: string;
  isLifetimePro?: boolean;
  isResettingQuota?: boolean;
  onResetQuota?: (target: 'meal_scan' | 'label_scan') => Promise<void>;
  quota?: QuotaStatus;
  onQuotaUpdated?: (quota: QuotaUpdatePayload) => void;
  onQuotaExceeded?: (reason: string) => void;
  editingMeal: MealEntry | null;
  onCancelEdit: () => void;
  onSaveMeal: (meal: MealEntry) => void;
}

export function ScannerView({
  aiConfig,
  byokApiKey,
  accessToken,
  isLifetimePro = false,
  isResettingQuota = false,
  onResetQuota,
  quota,
  onQuotaUpdated,
  onQuotaExceeded,
  editingMeal,
  onCancelEdit,
  onSaveMeal,
}: ScannerViewProps) {
  const [mealType, setMealType] = useState<MealType>(
    () => editingMeal?.tipo ?? suggestMealTypeByHour()
  );
  const [scanKind, setScanKind] = useState<ScanKind>('meal');
  const [items, setItems] = useState<FoodItem[]>(() => editingMeal?.itens ?? []);
  const [analysisDataUrl, setAnalysisDataUrl] = useState<string | undefined>(undefined);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string | undefined>(
    editingMeal?.thumbnailDataUrl
  );
  const [observacao, setObservacao] = useState<string | undefined>(editingMeal?.observacao);
  const [usedMode, setUsedMode] = useState<MealEntry['aiMode']>(
    editingMeal?.aiMode ?? aiConfig.mode
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedMockPreset, setSelectedMockPreset] = useState<string>(MOCK_MEAL_PRESETS[0].id);
  const [gramsDrafts, setGramsDrafts] = useState<Record<string, string>>({});

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (editingMeal) {
      setMealType(editingMeal.tipo);
      setItems(editingMeal.itens);
      setThumbnailDataUrl(editingMeal.thumbnailDataUrl);
      setObservacao(editingMeal.observacao);
      setUsedMode(editingMeal.aiMode);
      setAnalysisDataUrl(undefined);
      setErrorMessage(null);
    }
  }, [editingMeal]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const runAnalysis = async (
    imageDataUrl?: string,
    mockPresetId?: string,
    kind: ScanKind = scanKind
  ) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsAnalyzing(true);
    setErrorMessage(null);

    const result = await analyzeMealImage({
      imageDataUrl,
      aiConfig: isCloudConfigured && accessToken ? { ...aiConfig, mode: 'cloud' } : aiConfig,
      byokApiKey,
      accessToken,
      mockPresetId,
      scanKind: kind,
      signal: controller.signal,
    });

    if (controller.signal.aborted) return;

    setIsAnalyzing(false);
    if (!result.ok) {
      if (result.quota && onQuotaUpdated) {
        onQuotaUpdated({
          ...result.quota,
          kind: result.quota.kind ?? (kind === 'nutrition_label' ? 'label_scan' : 'meal_scan'),
        });
      }
      if ((result.code === 'QUOTA_EXCEEDED' || result.code === 'PRO_REQUIRED') && onQuotaExceeded) {
        onQuotaExceeded(result.error);
      }
      setErrorMessage(result.error);
      return;
    }

    if (result.quota && onQuotaUpdated) {
      onQuotaUpdated({
        ...result.quota,
        kind: result.quota.kind ?? (kind === 'nutrition_label' ? 'label_scan' : 'meal_scan'),
      });
    }
    setItems(result.items);
    setObservacao(result.observacao);
    setUsedMode(result.modeUsed);
    if (result.suggestedMealType && !editingMeal) {
      setMealType(result.suggestedMealType);
    }
  };

  const handleImageInput = async (source: File | string) => {
    setErrorMessage(null);
    try {
      const processed = await processImageForAnalysis(source);
      setAnalysisDataUrl(processed.analysisDataUrl);
      setThumbnailDataUrl(processed.thumbnailDataUrl);
      await runAnalysis(processed.analysisDataUrl, undefined, scanKind);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  };

  const handleCaptureClick = async (source: 'camera' | 'gallery') => {
    setErrorMessage(null);
    const nativeResult = await captureMealPhoto(source);
    if (nativeResult.status === 'use-web-fallback') {
      if (source === 'camera') {
        cameraInputRef.current?.click();
      } else {
        galleryInputRef.current?.click();
      }
      return;
    }
    if (nativeResult.status === 'ok') {
      await handleImageInput(nativeResult.dataUrl);
      return;
    }
    if (nativeResult.status === 'error') {
      setErrorMessage(nativeResult.message);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void handleImageInput(file);
  };

  const handleCancelAnalysis = () => {
    abortControllerRef.current?.abort();
    setIsAnalyzing(false);
  };

  const handleUpdateGrams = (itemId: string, nextGrams: number, syncDraft = true) => {
    const safe = Math.min(3000, Math.max(0, nextGrams));
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? scaleFoodItem(item, safe) : item))
    );
    if (syncDraft) {
      setGramsDrafts((prev) => {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      });
    }
  };

  const handleRemoveItem = (itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleAddFood = (item: FoodItem) => {
    setItems((prev) => [...prev, item]);
    if (items.length === 0 && !analysisDataUrl) {
      setUsedMode('manual');
    }
  };

  const handleResetDraft = () => {
    abortControllerRef.current?.abort();
    setItems([]);
    setGramsDrafts({});
    setAnalysisDataUrl(undefined);
    setThumbnailDataUrl(undefined);
    setObservacao(undefined);
    setErrorMessage(null);
    setIsAnalyzing(false);
    setUsedMode(aiConfig.mode);
    if (editingMeal) onCancelEdit();
  };

  const handleSave = () => {
    if (isSaving) return;
    if (items.length === 0) {
      setErrorMessage('Adicione pelo menos um alimento antes de salvar a refeição.');
      return;
    }

    setIsSaving(true);
    const now = new Date();
    const entry: MealEntry = {
      id: editingMeal?.id ?? generateId('meal'),
      date: editingMeal?.date ?? getLocalDateKey(now),
      time: editingMeal?.time ?? getLocalTimeString(now),
      tipo: mealType,
      itens: items,
      totais: sumMacros(items),
      thumbnailDataUrl,
      aiMode: usedMode,
      observacao,
      createdAt: editingMeal?.createdAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
    };

    onSaveMeal(entry);
    handleResetDraft();
    setIsSaving(false);
  };

  const totals = sumMacros(items);
  const usingCloudAi = isCloudConfigured && Boolean(accessToken);
  const showLocalSimulation = !usingCloudAi && aiConfig.mode === 'mock';

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline pb-5">
        <div>
          <p className="editorial-label">
            {editingMeal ? 'Revisão de porções' : 'Análise por imagem'}
          </p>
          <h1 className="mt-1.5 font-serif text-[30px] font-medium leading-tight tracking-tight text-ink sm:text-[36px]">
            {editingMeal ? 'Editar refeição' : 'Scanner de refeição'}
          </h1>
        </div>
        {(editingMeal || items.length > 0 || thumbnailDataUrl) && (
          <button
            type="button"
            onClick={handleResetDraft}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {editingMeal ? 'Cancelar edição' : 'Limpar rascunho'}
          </button>
        )}
      </header>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Capturar foto com a câmera"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Escolher foto da galeria"
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
        <div className="space-y-7 lg:col-span-7">
          {usingCloudAi && quota ? (
            <div className="space-y-2 border-b border-hairline pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-ink-secondary">
                  {scanKind === 'nutrition_label'
                    ? 'Leitura de tabela nutricional por IA'
                    : 'Análise de foto da comida por IA'}
                </span>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-medium text-brand-ink tabular-nums">
                    {scanKind === 'nutrition_label'
                      ? `${quota.labelScansRemaining} de ${quota.labelScansLimit} tabelas restantes hoje`
                      : `${quota.mealScansRemaining} de ${quota.mealScansLimit} fotos restantes hoje`}
                  </span>
                  {isLifetimePro &&
                    onResetQuota &&
                    ((scanKind === 'nutrition_label' && quota.labelScansUsed > 0) ||
                      (scanKind === 'meal' && quota.mealScansUsed > 0)) && (
                      <button
                        type="button"
                        disabled={isResettingQuota}
                        onClick={() =>
                          void onResetQuota(
                            scanKind === 'nutrition_label' ? 'label_scan' : 'meal_scan'
                          )
                        }
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border border-brand bg-brand-tint px-2 text-[11px] font-semibold text-brand-ink hover:bg-well disabled:opacity-55"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Resetar limite
                      </button>
                    )}
                </div>
              </div>
              {((scanKind === 'nutrition_label' && quota.labelScansRemaining === 0) ||
                (scanKind === 'meal' && quota.mealScansRemaining === 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-warn-border bg-warn-bg px-3 py-2 text-xs text-warn-text">
                  <span>
                    Cota diária atingida — você pode continuar adicionando alimentos{' '}
                    <strong>manualmente</strong> abaixo.
                  </span>
                  {onQuotaExceeded && (
                    <button
                      type="button"
                      onClick={() =>
                        onQuotaExceeded(
                          scanKind === 'nutrition_label'
                            ? 'Você já usou sua leitura diária de tabela nutricional do plano Grátis.'
                            : 'Você já usou suas fotos diárias de comida do plano Grátis.'
                        )
                      }
                      className="shrink-0 font-semibold text-brand-ink underline underline-offset-4"
                    >
                      Ver FITOOD Pro
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : showLocalSimulation ? (
            <p role="note" className="text-xs text-ink-secondary">
              Modo local offline — use os exemplos ou adicione alimentos manualmente.
            </p>
          ) : null}

          <section aria-label="Tipo de captura" className="space-y-2.5">
            <div
              className="flex gap-5 border-b border-hairline"
              role="radiogroup"
              aria-label="O que você deseja fotografar"
            >
              <button
                type="button"
                role="radio"
                aria-checked={scanKind === 'meal'}
                onClick={() => setScanKind('meal')}
                className={`min-h-[40px] border-b-2 pb-2 text-sm transition-colors ${
                  scanKind === 'meal'
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                Foto da comida
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={scanKind === 'nutrition_label'}
                onClick={() => setScanKind('nutrition_label')}
                className={`min-h-[40px] border-b-2 pb-2 text-sm transition-colors ${
                  scanKind === 'nutrition_label'
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                Tabela nutricional
              </button>
            </div>
            <p className="text-xs text-ink-secondary">
              {scanKind === 'nutrition_label'
                ? 'Enquadre a tabela nutricional da embalagem.'
                : 'Tire foto do prato inteiro.'}
            </p>
          </section>

          <section aria-label="Captura de imagem" className="space-y-4">
            {analysisDataUrl || thumbnailDataUrl ? (
              <div className="relative overflow-hidden rounded-[12px] border border-hairline bg-well">
                <img
                  src={analysisDataUrl ?? thumbnailDataUrl}
                  alt="Prévia da foto da refeição"
                  className="max-h-72 w-full object-cover"
                />
                {isAnalyzing && (
                  <div
                    aria-live="polite"
                    className="absolute inset-0 flex flex-col items-center justify-center bg-[#1A211C]/70 p-4 text-center text-white"
                  >
                    <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium">Analisando alimentos da refeição...</p>
                    <button
                      type="button"
                      onClick={handleCancelAnalysis}
                      className="mt-3 min-h-[38px] rounded-[8px] border border-white/30 px-4 text-xs font-semibold text-white hover:bg-white/15"
                    >
                      Cancelar análise
                    </button>
                  </div>
                )}
              </div>
            ) : isAnalyzing ? (
              <div
                aria-live="polite"
                className="space-y-3 rounded-[12px] border border-hairline bg-elevated p-5"
              >
                <div className="flex items-center gap-2.5 text-sm font-medium text-ink">
                  <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
                  <span>Estimando alimentos brasileiros e porções...</span>
                </div>
                <div className="space-y-2.5 pt-1" aria-hidden="true">
                  <div className="h-3 w-3/4 animate-pulse rounded bg-well" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-well" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-well" />
                </div>
                <button
                  type="button"
                  onClick={handleCancelAnalysis}
                  className="min-h-[36px] text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
                >
                  Cancelar
                </button>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleCaptureClick('camera')}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                {scanKind === 'nutrition_label' ? (
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                {scanKind === 'nutrition_label' ? 'Foto da tabela nutricional' : 'Tirar foto'}
              </button>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleCaptureClick('gallery')}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] border border-hairline bg-elevated px-4 text-sm font-semibold text-ink transition-colors hover:bg-well disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {scanKind === 'nutrition_label' ? 'Galeria (tabela)' : 'Escolher da galeria'}
              </button>
            </div>

            {showLocalSimulation && scanKind === 'meal' && (
              <div className="border-t border-hairline pt-4 space-y-2">
                <label htmlFor="preset-mock" className="editorial-label block">
                  Testar com prato brasileiro (simulação)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    id="preset-mock"
                    value={selectedMockPreset}
                    onChange={(e) => setSelectedMockPreset(e.target.value)}
                    className="min-h-[44px] flex-1 rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink"
                  >
                    {MOCK_MEAL_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.titulo}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => void runAnalysis(analysisDataUrl, selectedMockPreset, 'meal')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-brand bg-brand-tint px-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-well disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Simular análise
                  </button>
                </div>
              </div>
            )}

            {showLocalSimulation && scanKind === 'nutrition_label' && (
              <div className="border-t border-hairline pt-4">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void runAnalysis(analysisDataUrl, undefined, 'nutrition_label')}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-brand bg-brand-tint px-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-well disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Simular leitura da tabela
                </button>
              </div>
            )}
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border-l-2 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <p>{errorMessage}</p>
                <div className="flex flex-wrap gap-3">
                  {analysisDataUrl && (
                    <button
                      type="button"
                      onClick={() => void runAnalysis(analysisDataUrl, selectedMockPreset)}
                      className="text-xs font-semibold underline underline-offset-4"
                    >
                      Tentar novamente
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="text-xs font-semibold text-ink underline underline-offset-4"
                  >
                    Adicionar manualmente
                  </button>
                </div>
              </div>
            </div>
          )}

          <section aria-labelledby="titulo-itens-refeicao" className="border-t border-hairline pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
              <h2 id="titulo-itens-refeicao" className="editorial-label">
                Alimentos ({items.length})
              </h2>
              <button
                type="button"
                onClick={() => setIsPickerOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-brand-ink underline-offset-4 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar alimento
              </button>
            </div>

            {observacao && (
              <p className="mb-3 border-l-2 border-hairline pl-3 text-xs leading-relaxed text-ink-secondary">
                {observacao}
              </p>
            )}

            {items.length === 0 ? (
              <div className="border-t border-hairline py-8 text-sm text-ink-secondary">
                Nenhum item ainda. Fotografe seu prato, simule um prato brasileiro ou adicione
                alimentos pela Tabela TACO / entrada manual.
              </div>
            ) : (
              <div className="divide-y divide-hairline border-t border-hairline">
                {items.map((item) => {
                  const unit = item.unidade ?? inferFoodUnit(item.nome);
                  return (
                  <div key={item.id} className="space-y-2.5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-ink">{item.nome}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
                          {formatPtBrNumber(item.kcal, 0)} kcal ·{' '}
                          <span className="text-macro-carb">
                            C {formatPtBrNumber(item.carboidratos_g, 0)}g
                          </span>{' '}
                          ·{' '}
                          <span className="text-macro-protein">
                            P {formatPtBrNumber(item.proteinas_g, 0)}g
                          </span>{' '}
                          ·{' '}
                          <span className="text-macro-fat">
                            G {formatPtBrNumber(item.gorduras_g, 0)}g
                          </span>
                          {item.fibras_g > 0 && (
                            <>
                              {' '}
                              ·{' '}
                              <span className="text-macro-fiber">
                                F {formatPtBrNumber(item.fibras_g, 0)}g
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        aria-label={`Remover ${item.nome}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-ink-secondary hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="editorial-label mr-1">Porção</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateGrams(item.id, Math.max(0, item.gramas_estimadas - 10))
                        }
                        aria-label={
                          unit === 'ml'
                            ? `Diminuir 10 ml de ${item.nome}`
                            : `Diminuir 10 gramas de ${item.nome}`
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-elevated text-ink hover:bg-well"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor={`peso-${item.id}`} className="sr-only">
                          {unit === 'ml'
                            ? `Mililitros de ${item.nome}`
                            : `Gramas de ${item.nome}`}
                        </label>
                        <input
                          id={`peso-${item.id}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={3000}
                          value={gramsDrafts[item.id] ?? String(item.gramas_estimadas)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setGramsDrafts((prev) => ({ ...prev, [item.id]: raw }));
                            if (raw.trim() === '') return;
                            const val = Number(raw.replace(',', '.'));
                            if (Number.isFinite(val) && val >= 0 && val <= 3000) {
                              handleUpdateGrams(item.id, val, false);
                            }
                          }}
                          onBlur={() => {
                            const raw = gramsDrafts[item.id];
                            if (raw === undefined) return;
                            const val = Number(raw.replace(',', '.'));
                            const normalized =
                              raw.trim() === '' || !Number.isFinite(val) ? item.gramas_estimadas : val;
                            handleUpdateGrams(item.id, normalized, true);
                          }}
                          className="h-9 w-20 rounded-[8px] border border-hairline bg-elevated px-2 text-center font-mono text-sm font-medium text-ink tabular-nums"
                        />
                        <span className="font-mono text-xs text-ink-secondary">{unit}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateGrams(item.id, Math.min(3000, item.gramas_estimadas + 10))
                        }
                        aria-label={
                          unit === 'ml'
                            ? `Aumentar 10 ml de ${item.nome}`
                            : `Aumentar 10 gramas de ${item.nome}`
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-elevated text-ink hover:bg-well"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="ml-1 text-[11px] font-medium text-brand-ink">
                        ≈ {resolveHouseholdMeasure(item)}
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6 border-t border-hairline pt-6 lg:sticky lg:top-8 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <div className="space-y-3">
            <p className="editorial-label">Tipo de refeição</p>
            <div
              className="grid grid-cols-2 gap-2"
              role="radiogroup"
              aria-label="Tipo de refeição"
            >
              {MEAL_TYPE_ORDER.map((type) => {
                const active = mealType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMealType(type)}
                    className={`min-h-[42px] rounded-[10px] border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-brand bg-brand-tint text-brand-ink'
                        : 'border-hairline bg-elevated text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {MEAL_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 border-t border-hairline pt-5">
            <div>
              <p className="editorial-label">Total estimado</p>
              <p className="mt-1 font-serif text-[40px] font-medium leading-none tracking-tight text-ink tabular-nums">
                {formatPtBrNumber(totals.kcal, 0)}{' '}
                <span className="font-mono text-sm text-ink-secondary">kcal</span>
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2 border-y border-hairline py-3 font-mono text-xs tabular-nums">
              <div>
                <p className="text-[10px] uppercase text-ink-secondary">Carb</p>
                <p className="mt-0.5 font-semibold text-macro-carb">
                  {formatPtBrNumber(totals.carboidratos_g, 1)}g
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-ink-secondary">Prot</p>
                <p className="mt-0.5 font-semibold text-macro-protein">
                  {formatPtBrNumber(totals.proteinas_g, 1)}g
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-ink-secondary">Gord</p>
                <p className="mt-0.5 font-semibold text-macro-fat">
                  {formatPtBrNumber(totals.gorduras_g, 1)}g
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-ink-secondary">Fibr</p>
                <p className="mt-0.5 font-semibold text-macro-fiber">
                  {formatPtBrNumber(totals.fibras_g, 1)}g
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={items.length === 0 || isAnalyzing || isSaving}
              onClick={handleSave}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-45"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {editingMeal ? 'Atualizar refeição' : 'Salvar no diário'}
            </button>
          </div>
        </aside>
      </div>

      <FoodPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onAddFood={handleAddFood}
      />
    </div>
  );
}
