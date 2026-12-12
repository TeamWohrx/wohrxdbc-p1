import {
  AreaName,
  BdcStatus,
  Commitment,
  DimensionKey,
  FormTemplate,
  HrMetricBucket,
  LeaderReview,
  Objective,
  ReviewCycle,
  ScaleAnswerValue,
  SelfAssessment,
  User,
} from '../types/bdc';
import { DIMENSION_NAME_TO_KEY, SATISFACTION_GROUPS } from './templateCatalog';

export const DIMENSION_ORDER: DimensionKey[] = [
  'resultados_calidad',
  'responsabilidad_autonomia',
  'colaboracion_comunicacion',
  'proactividad_aprendizaje',
  'valores_cultura',
];

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  resultados_calidad: 'Resultados y calidad',
  responsabilidad_autonomia: 'Responsabilidad y autonomía',
  colaboracion_comunicacion: 'Colaboración y comunicación',
  proactividad_aprendizaje: 'Proactividad y aprendizaje',
  valores_cultura: 'Valores y cultura',
};

export const DIMENSION_SHORT_LABELS: Record<DimensionKey, string> = {
  resultados_calidad: 'Resultados',
  responsabilidad_autonomia: 'Autonomía',
  colaboracion_comunicacion: 'Colaboración',
  proactividad_aprendizaje: 'Proactividad',
  valores_cultura: 'Valores',
};

export const BDC_STATUS_LABELS: Record<BdcStatus, string> = {
  abierto: 'Abierto',
  autoevaluacion_enviada: 'Autoevaluación enviada',
  revisado_lider: 'Revisado por líder',
  reunion_realizada: 'Reunión realizada',
  cerrado: 'Cerrado',
};

export const OBJECTIVE_STATUS_LABELS: Record<Objective['status'], string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  completado: 'Completado',
  bloqueado: 'Bloqueado',
};

export const COMMITMENT_STATUS_LABELS: Record<Commitment['progressStatus'], string> = {
  propuesto_colaborador: 'Propuesto por colaborador',
  pendiente: 'Acordado (pendiente)',
  en_progreso: 'En progreso',
  cumplido: 'Cumplido',
  reprogramado: 'Reprogramado',
};

export const ALL_AREAS: AreaName[] = [
  'Tecnología y Proyectos Digitales',
  'Diseño e Identidad',
  'Legal, Compliance, Risk & Governance',
  'RRHH y Operaciones',
  'Marketing y Business Development',
];

/**
 * Calcula el promedio por cada una de las 5 dimensiones de desempeño:
 * - Solo toma preguntas activas de tipo 'escala' con countsForPerformance === true.
 * - Excluye estrictamente respuestas 'NA' ("No aplica").
 * - Nunca incluye Bienestar ni Satisfacción.
 */
export function computeDimensionAverages(
  scaleAnswers: Record<string, ScaleAnswerValue>,
  template: FormTemplate
): Partial<Record<DimensionKey, number>> {
  const buckets: Record<DimensionKey, number[]> = {
    resultados_calidad: [],
    responsabilidad_autonomia: [],
    colaboracion_comunicacion: [],
    proactividad_aprendizaje: [],
    valores_cultura: [],
  };

  for (const q of template.questions) {
    if (!q.active || q.type !== 'escala' || !q.countsForPerformance) continue;
    if (q.dimension === 'Bienestar' || q.dimension === 'Satisfacción') continue;
    const dimKey = DIMENSION_NAME_TO_KEY[q.dimension];
    if (!dimKey) continue;
    const raw = scaleAnswers[q.id];
    if (raw === 'NA' || typeof raw !== 'number' || raw < 1 || raw > 5) continue;
    buckets[dimKey].push(raw);
  }

  const result: Partial<Record<DimensionKey, number>> = {};
  for (const dimKey of DIMENSION_ORDER) {
    const vals = buckets[dimKey];
    if (vals.length > 0) {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      result[dimKey] = Math.round(avg * 10) / 10;
    }
  }
  return result;
}

/**
 * Detecta señales discretas para el líder en un período:
 * - Cualquier dimensión de desempeño con promedio < 3.0
 * - Cualquier pregunta de desempeño que haya recibido puntaje 1 o 2 (excluyendo NA)
 */
export function detectDiscreteSignals(
  sa: SelfAssessment | undefined,
  template: FormTemplate
): {
  lowDimensions: Array<{ dimension: DimensionKey; average: number }>;
  lowQuestions: Array<{ questionId: string; text: string; dimension: DimensionKey; score: number }>;
} {
  if (!sa) return { lowDimensions: [], lowQuestions: [] };

  const lowDimensions: Array<{ dimension: DimensionKey; average: number }> = [];
  for (const dim of DIMENSION_ORDER) {
    const avg = sa.dimensionAverages[dim];
    if (typeof avg === 'number' && avg < 3.0) {
      lowDimensions.push({ dimension: dim, average: avg });
    }
  }

  const lowQuestions: Array<{
    questionId: string;
    text: string;
    dimension: DimensionKey;
    score: number;
  }> = [];
  for (const q of template.questions) {
    if (!q.active || q.type !== 'escala' || !q.countsForPerformance) continue;
    const dimKey = DIMENSION_NAME_TO_KEY[q.dimension];
    if (!dimKey) continue;
    const val = sa.scaleAnswers[q.id];
    if (typeof val === 'number' && val <= 2) {
      lowQuestions.push({
        questionId: q.id,
        text: q.text,
        dimension: dimKey,
        score: val,
      });
    }
  }

  return { lowDimensions, lowQuestions };
}

/**
 * Detecta si una persona tuvo promedio < 3 en una misma dimensión de desempeño
 * durante 2 o más períodos consecutivos (alerta discreta sin sanciones).
 */
export function detectPersistentLowRatings(
  userId: string,
  cycles: ReviewCycle[],
  selfAssessments: SelfAssessment[]
): Array<{ dimension: DimensionKey; cycleLabels: string[]; latestRating: number }> {
  const sorted = getSortedCycles(cycles);
  const byCycle = new Map<string, SelfAssessment>();
  for (const sa of selfAssessments) {
    if (sa.userId === userId && sa.status === 'enviada') {
      byCycle.set(sa.cycleId, sa);
    }
  }

  const alerts: Array<{ dimension: DimensionKey; cycleLabels: string[]; latestRating: number }> = [];
  for (const dim of DIMENSION_ORDER) {
    let streakLabels: string[] = [];
    let latest = 0;
    for (const cycle of sorted) {
      const sa = byCycle.get(cycle.id);
      const val = sa?.dimensionAverages[dim];
      if (typeof val === 'number' && val < 3.0) {
        streakLabels.push(cycle.shortLabel);
        latest = val;
      } else if (typeof val === 'number') {
        streakLabels = [];
      }
    }
    if (streakLabels.length >= 2) {
      alerts.push({ dimension: dim, cycleLabels: streakLabels, latestRating: latest });
    }
  }
  return alerts;
}

export function getPreviousCycle(
  cycles: ReviewCycle[],
  currentCycleId: string
): ReviewCycle | undefined {
  const sorted = getSortedCycles(cycles);
  const idx = sorted.findIndex((c) => c.id === currentCycleId);
  return idx > 0 ? sorted[idx - 1] : undefined;
}

export function getSortedCycles(cycles: ReviewCycle[]): ReviewCycle[] {
  return [...cycles].sort((a, b) => a.year * 100 + a.month - (b.year * 100 + b.month));
}

export interface AreaDimensionTrend {
  area: AreaName;
  memberCount: number;
  isAnonymityProtected: boolean; // true si respondieron/hay < 3 personas
  averagesByDimension: Partial<Record<DimensionKey, number>>;
  participationRate: number;
  closedWithCommitmentsRate: number;
}

export function computeAreaMetrics(
  users: User[],
  cycleId: string,
  selfAssessments: SelfAssessment[],
  leaderReviews: LeaderReview[],
  commitments: Commitment[]
): AreaDimensionTrend[] {
  const activeCollaborators = users.filter(
    (u) => u.active && !u.isSystemAccount && u.roles.includes('collaborator')
  );

  return ALL_AREAS.map((area) => {
    const areaUsers = activeCollaborators.filter((u) => u.area === area);
    const memberCount = areaUsers.length;
    const userIds = new Set(areaUsers.map((u) => u.id));

    const submitted = selfAssessments.filter(
      (sa) => sa.cycleId === cycleId && userIds.has(sa.userId) && sa.status === 'enviada'
    );
    const isAnonymityProtected = memberCount < 3 || submitted.length < 3;
    const participationRate =
      memberCount > 0 ? Math.round((submitted.length / memberCount) * 100) : 0;

    const closedReviews = leaderReviews.filter(
      (lr) =>
        lr.cycleId === cycleId &&
        userIds.has(lr.collaboratorId) &&
        (lr.bdcStatus === 'reunion_realizada' || lr.bdcStatus === 'cerrado')
    );
    const withCommitments = closedReviews.filter((lr) =>
      commitments.some(
        (c) =>
          (c.sourceReviewId === lr.id || (c.cycleId === cycleId && c.collaboratorId === lr.collaboratorId)) &&
          c.progressStatus !== 'propuesto_colaborador'
      )
    );
    const closedWithCommitmentsRate =
      memberCount > 0 ? Math.round((withCommitments.length / memberCount) * 100) : 0;

    const averagesByDimension: Partial<Record<DimensionKey, number>> = {};
    if (!isAnonymityProtected) {
      for (const dim of DIMENSION_ORDER) {
        const vals: number[] = [];
        for (const sa of submitted) {
          const v = sa.dimensionAverages[dim];
          if (typeof v === 'number') vals.push(v);
        }
        if (vals.length >= 3) {
          averagesByDimension[dim] =
            Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
        }
      }
    }

    return {
      area,
      memberCount,
      isAnonymityProtected,
      averagesByDimension,
      participationRate,
      closedWithCommitmentsRate,
    };
  });
}

export interface SatisfactionGroupAggregate {
  group: string;
  respondentCount: number;
  isAnonymityProtected: boolean; // true si respondieron < 3 personas
  average: number | null;
}

export function computeIndividualSatisfactionGroupAverages(
  scaleAnswers: Record<string, ScaleAnswerValue>,
  template: FormTemplate
): Record<string, number> {
  const result: Record<string, number> = {};
  const groupSet = new Set<string>([...SATISFACTION_GROUPS]);
  for (const q of template.questions) {
    if (q.dimension === 'Satisfacción' && q.type === 'escala' && q.group) {
      groupSet.add(q.group);
    }
  }

  for (const group of groupSet) {
    const qs = template.questions.filter(
      (q) =>
        q.active &&
        q.dimension === 'Satisfacción' &&
        q.type === 'escala' &&
        q.group === group &&
        q.visibility === 'persona+líder, agregable a RR. HH. (mínimo 3 personas)'
    );
    const vals: number[] = [];
    for (const q of qs) {
      const v = scaleAnswers[q.id];
      if (typeof v === 'number' && v >= 1 && v <= 5) {
        vals.push(v);
      }
    }
    if (vals.length > 0) {
      result[group] = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
    }
  }
  return result;
}

/**
 * Calcula promedios agregados de Satisfacción por grupo para RR. HH.:
 * - Solo se muestra si respondieron al menos 3 personas en ese grupo.
 * - Nunca expone respuestas individuales.
 * - Cuando recibe `hrMetricBuckets` (modo Firestore), calcula directamente desde los
 *   buckets numéricos sin necesitar las autoevaluaciones individuales.
 */
export function computeSatisfactionGroupAggregates(params: {
  cycleIds: string[];
  selfAssessments: SelfAssessment[];
  templates: FormTemplate[];
  allowedUserIds?: Set<string>;
  hrMetricBuckets?: HrMetricBucket[];
}): SatisfactionGroupAggregate[] {
  const { cycleIds, selfAssessments, templates, allowedUserIds, hrMetricBuckets } = params;
  const cycleSet = new Set(cycleIds);

  // Recolectar nombres de grupos dinámicamente + los 4 estándar
  const groupSet = new Set<string>([...SATISFACTION_GROUPS]);
  for (const tpl of templates) {
    for (const q of tpl.questions) {
      if (q.dimension === 'Satisfacción' && q.type === 'escala' && q.group) {
        groupSet.add(q.group);
      }
    }
  }

  // Si existen buckets numéricos de Firestore, calcular desde allí (cero respuestas individuales)
  if (hrMetricBuckets && hrMetricBuckets.length > 0) {
    const relevantBuckets = hrMetricBuckets.filter(
      (b) => cycleSet.has(b.cycleId) && (!allowedUserIds || allowedUserIds.has(b.ownerMemberId))
    );

    return Array.from(groupSet).map((group) => {
      const respondents = new Set<string>();
      const values: number[] = [];
      for (const b of relevantBuckets) {
        const val = b.satisfactionGroupAverages?.[group];
        if (typeof val === 'number' && val >= 1 && val <= 5) {
          values.push(val);
          respondents.add(b.ownerMemberId);
        }
      }
      const respondentCount = respondents.size;
      const isAnonymityProtected = respondentCount < 3;
      return {
        group,
        respondentCount,
        isAnonymityProtected,
        average:
          !isAnonymityProtected && values.length > 0
            ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
            : null,
      };
    });
  }

  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const relevantSas = selfAssessments.filter(
    (sa) =>
      cycleSet.has(sa.cycleId) &&
      sa.status === 'enviada' &&
      (!allowedUserIds || allowedUserIds.has(sa.userId))
  );

  return Array.from(groupSet).map((group) => {
    const respondents = new Set<string>();
    const values: number[] = [];

    for (const sa of relevantSas) {
      const tpl = templateMap.get(sa.formTemplateId);
      if (!tpl) continue;
      const groupQuestions = tpl.questions.filter(
        (q) =>
          q.active &&
          q.dimension === 'Satisfacción' &&
          q.type === 'escala' &&
          q.group === group &&
          q.visibility === 'persona+líder, agregable a RR. HH. (mínimo 3 personas)'
      );
      let userAnsweredGroup = false;
      for (const q of groupQuestions) {
        const val = sa.scaleAnswers[q.id];
        if (typeof val === 'number' && val >= 1 && val <= 5) {
          values.push(val);
          userAnsweredGroup = true;
        }
      }
      if (userAnsweredGroup) {
        respondents.add(sa.userId);
      }
    }

    const respondentCount = respondents.size;
    const isAnonymityProtected = respondentCount < 3;

    return {
      group,
      respondentCount,
      isAnonymityProtected,
      average:
        !isAnonymityProtected && values.length > 0
          ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
          : null,
    };
  });
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeOnly(isoDate?: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}
