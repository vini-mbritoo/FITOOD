import type {
  ActivityLevel,
  ActivityPersona,
  CookingStyle,
  DietType,
  DietaryRestriction,
  ExerciseIntensity,
  FoodAllergy,
  FoodIntolerance,
  HealthCondition,
  MotivationId,
  OnboardingProfile,
  TrainingPlace,
  TrainingTime,
  UserProfile,
} from '../types/nutrition';
import { OBJECTIVE_LABELS } from './nutrition';

export const MOTIVATION_LABELS: Record<MotivationId, { label: string; detail: string; encouragement: string }> = {
  energia_disposicao: {
    label: 'Mais energia e disposição',
    detail: 'Acordar melhor, render no dia a dia e evitar picos de cansaço',
    encouragement: 'cada refeição equilibrada traz energia constante para o seu dia',
  },
  estetica_autoestima: {
    label: 'Estética e autoestima',
    detail: 'Sentir-se confiante no espelho e nas suas roupas',
    encouragement: 'constância simples nas porções constrói o resultado que você quer ver',
  },
  saude_exames: {
    label: 'Saúde e prevenção',
    detail: 'Melhorar exames, sono, digestão e bem-estar a longo prazo',
    encouragement: 'cuidar do prato hoje é o investimento mais direto na sua saúde',
  },
  performance_treinos: {
    label: 'Performance nos treinos',
    detail: 'Evoluir força, fôlego e recuperação muscular',
    encouragement: 'bater proteína e carboidratos nos horários certos acelera sua evolução',
  },
  rotina_pratica: {
    label: 'Rotina prática sem neura',
    detail: 'Comer comida de verdade gastando pouco tempo na cozinha',
    encouragement: 'um plano simples e possível vale mais que qualquer dieta rígida',
  },
  meta_especifica: {
    label: 'Meta ou evento específico',
    detail: 'Preparar-se para uma viagem, prova, casamento ou objetivo pessoal',
    encouragement: 'um passo por refeição mantém você firme até a linha de chegada',
  },
};

export const ACTIVITY_PERSONA_LABELS: Record<ActivityPersona, { label: string; detail: string }> = {
  sedentaria: { label: 'Sedentária', detail: 'Rotina sentada, quase sem exercícios hoje' },
  intermediaria: { label: 'Intermediária', detail: 'Movimenta-se e treina com alguma regularidade' },
  ativa: { label: 'Ativa', detail: 'Treina quase toda semana e se mantém em movimento' },
  muito_ativa: { label: 'Muito ativa', detail: 'Alta frequência de treinos ou trabalho físico' },
};

export const EXERCISE_INTENSITY_LABELS: Record<ExerciseIntensity, { label: string; detail: string }> = {
  leve: {
    label: 'Leve',
    detail: 'Caminhada lenta, alongamentos simples, tarefas domésticas leves.',
  },
  moderada: {
    label: 'Moderada',
    detail: 'Caminhada rápida, natação leve, ciclismo moderado ou musculação leve.',
  },
  intensa: {
    label: 'Intensa',
    detail: 'Corrida, natação rápida, HIIT, musculação com alta carga.',
  },
  nao_se_aplica: {
    label: 'Não se aplica',
    detail: 'Não pratico exercícios regularmente no momento.',
  },
};

export const TRAINING_PLACE_LABELS: Record<TrainingPlace, { label: string; detail: string }> = {
  academia: { label: 'Academia', detail: 'Musculação e máquinas' },
  casa: { label: 'Em casa', detail: 'Peso do corpo ou equipamentos simples' },
  ar_livre: { label: 'Ar livre', detail: 'Caminhada, corrida, bike ou parque' },
  funcional_lutas: { label: 'Funcional / lutas', detail: 'Cross, estúdio, dança ou esportes' },
  nao_treino: { label: 'Não treino agora', detail: 'Foco primeiro na alimentação' },
};

export const TRAINING_TIME_LABELS: Record<TrainingTime, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  varia: 'Varia conforme o dia',
};

export const DIET_TYPE_LABELS: Record<DietType, { label: string; detail: string }> = {
  onivora: { label: 'Onívora', detail: 'Come de tudo' },
  vegetariana: { label: 'Vegetariana', detail: 'Não come carne' },
  vegana: { label: 'Vegana', detail: 'Sem produtos de origem animal' },
  pescetariana: { label: 'Pescetariana', detail: 'Come peixe, mas não carne' },
  low_carb: { label: 'Low Carb', detail: 'Poucos carboidratos' },
  cetogenica: { label: 'Cetogênica', detail: 'Muito baixo carboidrato' },
};

export const ALLERGY_LABELS: Record<FoodAllergy, string> = {
  ovo: 'Ovo',
  amendoim: 'Amendoim',
  castanhas: 'Castanhas',
  leite: 'Leite',
  trigo: 'Trigo',
  soja: 'Soja',
  peixe: 'Peixe',
  frutos_do_mar: 'Frutos do mar',
};

export const INTOLERANCE_LABELS: Record<FoodIntolerance, string> = {
  lactose: 'Lactose',
  gluten: 'Glúten',
  frutose: 'Frutose',
};

export const HEALTH_CONDITION_LABELS: Record<HealthCondition, string> = {
  diabetes: 'Diabetes',
  hipertensao: 'Hipertensão',
  colesterol_alto: 'Colesterol alto',
  gastrite_refluxo: 'Gastrite / Refluxo',
  doenca_celiaca: 'Doença celíaca',
  hipotireoidismo: 'Hipotireoidismo',
  doenca_renal: 'Doença renal',
  sop: 'SOP',
};

export const RESTRICTION_LABELS: Record<DietaryRestriction, string> = {
  sem_lactose: 'Sem lactose',
  sem_gluten: 'Sem glúten',
  vegetariano: 'Vegetariano',
  vegano: 'Vegano',
  sem_carne_vermelha: 'Sem carne vermelha',
  sem_oleaginosas: 'Sem oleaginosas',
};

export const COOKING_STYLE_LABELS: Record<CookingStyle, { label: string; detail: string }> = {
  pratico: { label: 'Prático e rápido', detail: 'Preparos de até 15 minutos no dia a dia' },
  marmita: { label: 'Marmitas da semana', detail: 'Preparar em lote para facilitar a rotina' },
  variado: { label: 'Gosto de variar', detail: 'Mais opções diferentes ao longo dos dias' },
};

export const QUICK_DISLIKED_FOODS = [
  'Brócolis',
  'Berinjela',
  'Cebola',
  'Fígado',
  'Peixe',
  'Abacate',
  'Coentro',
  'Beterraba',
] as const;

export const QUICK_LIKED_FOODS = [
  'Frango',
  'Ovo',
  'Arroz e feijão',
  'Batata-doce',
  'Tapioca',
  'Cuscuz',
  'Banana',
  'Aveia',
  'Iogurte',
  'Carne magra',
] as const;

export interface HealthPrecaution {
  titulo: string;
  texto: string;
  categoria: 'saude' | 'alergia' | 'dieta';
}

const CONDITION_PRECAUTIONS: Record<HealthCondition, string> = {
  diabetes:
    'Priorize carboidratos ricos em fibras e evite açúcares simples isolados. Acompanhe sua glicemia e ajuste porções com médico ou nutricionista.',
  hipertensao:
    'Reduza sal de adição, embutidos e temperos prontos ultraprocessados. Prefira ervas naturais, alho, limão e boa hidratação.',
  colesterol_alto:
    'Modere gorduras saturadas (frituras, embutidos, laticínios integrais) e priorize fibras solúveis (aveia, leguminosas, verduras) e azeite.',
  gastrite_refluxo:
    'Evite jejuns prolongados, excesso de café, pimenta, álcool, frituras e refeições muito volumosas antes de deitar.',
  doenca_celiaca:
    'Exclua totalmente trigo, cevada e centeio e redobre atenção à contaminação cruzada em rótulos (procure "Não contém glúten").',
  hipotireoidismo:
    'Se usar levotiroxina, mantenha o intervalo orientado pelo médico entre o remédio e o café da manhã (especialmente café, leite e soja).',
  doenca_renal:
    'Atenção redobrada à quantidade de proteínas, sódio, potássio e fósforo. Só siga planos alimentares validados por nefrologista ou nutricionista.',
  sop:
    'Combine carboidratos integrais com proteínas e fibras em cada refeição para ajudar na resposta glicêmica e na saciedade.',
};

export function mapOnboardingToActivityLevel(
  persona: ActivityPersona,
  diasTreinoSemana: number,
  intensidadeTreino?: ExerciseIntensity
): ActivityLevel {
  const days = Math.max(0, Math.min(7, Math.round(diasTreinoSemana)));
  if (days === 0 && (persona === 'sedentaria' || intensidadeTreino === 'nao_se_aplica')) {
    return 'sedentario';
  }
  if (days >= 7 && intensidadeTreino === 'intensa') return 'muito_intenso';
  if (persona === 'muito_ativa' || days >= 6) {
    return days >= 6 && persona === 'muito_ativa' && intensidadeTreino !== 'leve'
      ? 'muito_intenso'
      : 'intenso';
  }
  if (persona === 'ativa' || days >= 4) {
    return intensidadeTreino === 'intensa' ? 'intenso' : 'moderado';
  }
  if (persona === 'intermediaria' || days >= 1) {
    return intensidadeTreino === 'intensa' && days >= 3 ? 'moderado' : 'leve';
  }
  return 'sedentario';
}

export function derivePersonaFromFrequency(
  diasTreinoSemana: number,
  intensidadeTreino: ExerciseIntensity
): ActivityPersona {
  if (diasTreinoSemana <= 0 || intensidadeTreino === 'nao_se_aplica') return 'sedentaria';
  if (diasTreinoSemana >= 7 || (diasTreinoSemana >= 5 && intensidadeTreino === 'intensa')) {
    return 'muito_ativa';
  }
  if (diasTreinoSemana >= 3 || (diasTreinoSemana >= 2 && intensidadeTreino === 'intensa')) {
    return 'ativa';
  }
  return 'intermediaria';
}

export function deriveLegacyRestrictions(
  onboarding: Pick<
    OnboardingProfile,
    'tipoDieta' | 'alergias' | 'intolerancias' | 'doencas' | 'restricoes'
  >
): DietaryRestriction[] {
  const set = new Set<DietaryRestriction>();

  if (onboarding.tipoDieta === 'vegana') {
    set.add('vegano');
    set.add('vegetariano');
    set.add('sem_lactose');
  } else if (onboarding.tipoDieta === 'vegetariana') {
    set.add('vegetariano');
  } else if (onboarding.tipoDieta === 'pescetariana') {
    set.add('sem_carne_vermelha');
  }

  if (onboarding.alergias?.includes('leite') || onboarding.intolerancias?.includes('lactose')) {
    set.add('sem_lactose');
  }
  if (
    onboarding.alergias?.includes('trigo') ||
    onboarding.intolerancias?.includes('gluten') ||
    onboarding.doencas?.includes('doenca_celiaca')
  ) {
    set.add('sem_gluten');
  }
  if (onboarding.alergias?.includes('amendoim') || onboarding.alergias?.includes('castanhas')) {
    set.add('sem_oleaginosas');
  }

  if (onboarding.restricoes?.includes('sem_carne_vermelha')) {
    set.add('sem_carne_vermelha');
  }

  return Array.from(set);
}

export function buildHealthPrecautions(onboarding: OnboardingProfile): HealthPrecaution[] {
  const precautions: HealthPrecaution[] = [];
  const hasConditions = onboarding.possuiDoenca && (onboarding.doencas?.length > 0 || onboarding.doencasOutras.trim().length > 0);

  if (hasConditions) {
    for (const cond of onboarding.doencas ?? []) {
      const texto = CONDITION_PRECAUTIONS[cond];
      if (texto) {
        precautions.push({
          titulo: HEALTH_CONDITION_LABELS[cond],
          texto,
          categoria: 'saude',
        });
      }
    }
    const outras = onboarding.doencasOutras?.trim();
    if (outras) {
      precautions.push({
        titulo: `Outras condições (${outras})`,
        texto:
          'O FITOOD não personaliza prescrições clínicas para condições específicas. Revise este cardápio com seu médico ou nutricionista antes de seguir.',
        categoria: 'saude',
      });
    }
  }

  const allergyLabels = (onboarding.alergias ?? []).map((a) => ALLERGY_LABELS[a]);
  if (onboarding.alergiasOutras?.trim()) {
    allergyLabels.push(onboarding.alergiasOutras.trim());
  }
  if (allergyLabels.length > 0) {
    precautions.push({
      titulo: `Alergias (${allergyLabels.join(', ')})`,
      texto:
        'Confira sempre os rótulos e o preparo para evitar traços e contaminação cruzada. Em caso de alergia severa, valide cada substituição com profissional.',
      categoria: 'alergia',
    });
  }

  const intoleranceLabels = (onboarding.intolerancias ?? []).map((i) => INTOLERANCE_LABELS[i]);
  if (onboarding.intoleranciasOutras?.trim()) {
    intoleranceLabels.push(onboarding.intoleranciasOutras.trim());
  }
  if (intoleranceLabels.length > 0 && !onboarding.doencas?.includes('doenca_celiaca')) {
    precautions.push({
      titulo: `Intolerâncias (${intoleranceLabels.join(', ')})`,
      texto:
        'Evite ingredientes ocultos em molhos, pães e temperos industrializados. Prefira versões certificadas sem o composto indicado.',
      categoria: 'alergia',
    });
  }

  if (onboarding.tipoDieta === 'cetogenica') {
    precautions.push({
      titulo: 'Dieta cetogênica',
      texto:
        'Redução acentuada de carboidratos exige atenção à hidratação, fibras e eletrólitos. Não é recomendada sem avaliação médica em alguns casos (ex.: diabetes em uso de medicação).',
      categoria: 'dieta',
    });
  }

  return precautions;
}

export function buildTrainingSummaryLabel(onboarding: OnboardingProfile): string {
  const intensityText =
    onboarding.intensidadeTreino && onboarding.intensidadeTreino !== 'nao_se_aplica'
      ? ` · intensidade ${EXERCISE_INTENSITY_LABELS[onboarding.intensidadeTreino].label.toLowerCase()}`
      : '';
  if (onboarding.localTreino === 'nao_treino' || onboarding.diasTreinoSemana === 0) {
    return `${ACTIVITY_PERSONA_LABELS[onboarding.perfilAtividade].label} · foco inicial na alimentação`;
  }
  const diaText =
    onboarding.diasTreinoSemana === 1 ? '1 dia/semana' : `${onboarding.diasTreinoSemana} dias/semana`;
  return `${ACTIVITY_PERSONA_LABELS[onboarding.perfilAtividade].label} · ${diaText} (${TRAINING_PLACE_LABELS[onboarding.localTreino].label})${intensityText}`;
}

export function buildDietAndRestrictionsSummary(onboarding: OnboardingProfile): string {
  const parts: string[] = [`Dieta ${DIET_TYPE_LABELS[onboarding.tipoDieta ?? 'onivora'].label}`];

  const allergies = (onboarding.alergias ?? []).map((a) => ALLERGY_LABELS[a]);
  if (onboarding.alergiasOutras?.trim()) allergies.push(onboarding.alergiasOutras.trim());
  if (allergies.length > 0) parts.push(`Alergias: ${allergies.join(', ')}`);

  const intolerances = (onboarding.intolerancias ?? []).map((i) => INTOLERANCE_LABELS[i]);
  if (onboarding.intoleranciasOutras?.trim()) intolerances.push(onboarding.intoleranciasOutras.trim());
  if (intolerances.length > 0) parts.push(`Intolerâncias: ${intolerances.join(', ')}`);

  if (onboarding.possuiDoenca && (onboarding.doencas?.length > 0 || onboarding.doencasOutras?.trim())) {
    const conds = (onboarding.doencas ?? []).map((d) => HEALTH_CONDITION_LABELS[d]);
    if (onboarding.doencasOutras?.trim()) conds.push(onboarding.doencasOutras.trim());
    parts.push(`Precauções: ${conds.join(', ')}`);
  }

  return parts.join(' · ');
}

export function buildPersonalizedMotivationText(
  onboarding: OnboardingProfile,
  profile: UserProfile
): string {
  const namePrefix = onboarding.nome.trim() ? `${onboarding.nome.trim()}, ` : '';
  const mot = MOTIVATION_LABELS[onboarding.motivacao];
  const objLabel = OBJECTIVE_LABELS[profile.objetivo].label.toLowerCase();
  const detail = onboarding.motivacaoDetalhe.trim();

  if (detail) {
    return `${namePrefix}foco em ${objLabel} por "${detail}" — ${mot.encouragement}.`;
  }
  return `${namePrefix}foco em ${objLabel} buscando ${mot.label.toLowerCase()} — ${mot.encouragement}.`;
}

export function normalizeOnboardingProfile(
  defaults: OnboardingProfile,
  raw: Partial<OnboardingProfile> | null | undefined
): OnboardingProfile {
  const merged: Partial<OnboardingProfile> = raw ?? {};
  const legacyRestrictions = Array.isArray(merged.restricoes) ? merged.restricoes : [];

  let tipoDieta: DietType = defaults.tipoDieta;
  if (
    merged.tipoDieta === 'onivora' ||
    merged.tipoDieta === 'vegetariana' ||
    merged.tipoDieta === 'vegana' ||
    merged.tipoDieta === 'pescetariana' ||
    merged.tipoDieta === 'low_carb' ||
    merged.tipoDieta === 'cetogenica'
  ) {
    tipoDieta = merged.tipoDieta;
  } else if (legacyRestrictions.includes('vegano')) {
    tipoDieta = 'vegana';
  } else if (legacyRestrictions.includes('vegetariano')) {
    tipoDieta = 'vegetariana';
  }

  const intolerancias = Array.isArray(merged.intolerancias)
    ? merged.intolerancias
    : [
        ...(legacyRestrictions.includes('sem_lactose') ? (['lactose'] as FoodIntolerance[]) : []),
        ...(legacyRestrictions.includes('sem_gluten') ? (['gluten'] as FoodIntolerance[]) : []),
      ];

  const alergias = Array.isArray(merged.alergias) ? merged.alergias : [];
  const doencas = Array.isArray(merged.doencas) ? merged.doencas : [];

  const intensidadeTreino: ExerciseIntensity =
    merged.intensidadeTreino === 'leve' ||
    merged.intensidadeTreino === 'moderada' ||
    merged.intensidadeTreino === 'intensa' ||
    merged.intensidadeTreino === 'nao_se_aplica'
      ? merged.intensidadeTreino
      : (merged.diasTreinoSemana ?? defaults.diasTreinoSemana) === 0
        ? 'nao_se_aplica'
        : 'moderada';

  const result: OnboardingProfile = {
    ...defaults,
    ...merged,
    tipoDieta,
    intensidadeTreino,
    possuiDoenca: Boolean(merged.possuiDoenca || doencas.length > 0 || (merged.doencasOutras ?? '').trim().length > 0),
    doencas,
    doencasOutras: typeof merged.doencasOutras === 'string' ? merged.doencasOutras : '',
    alergias,
    alergiasOutras: typeof merged.alergiasOutras === 'string' ? merged.alergiasOutras : '',
    intolerancias,
    intoleranciasOutras: typeof merged.intoleranciasOutras === 'string' ? merged.intoleranciasOutras : '',
    alimentosEvitados: typeof merged.alimentosEvitados === 'string' ? merged.alimentosEvitados : '',
    alimentosDesejados:
      typeof merged.alimentosDesejados === 'string'
        ? merged.alimentosDesejados
        : typeof merged.preferenciasExtras === 'string'
          ? merged.preferenciasExtras
          : '',
    restricoes: legacyRestrictions,
    completed: Boolean(merged.completed),
  };

  result.restricoes = deriveLegacyRestrictions(result);
  return result;
}
