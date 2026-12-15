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

export type HrScopeReportType = 'individual' | 'team' | 'department' | 'organization';

export interface HrReportCompetencyRow {
  dimension: DimensionKey;
  label: string;
  average: number | null;
  previousAverage: number | null;
  delta: number | null;
  respondentCount: number;
}

export interface HrDetailedReport {
  scope: HrScopeReportType;
  scopeLabel: string;
  targetLabel: string;
  cycleId: string;
  periodLabel: string;
  previousPeriodLabel?: string;
  generatedAt: string;
  results: {
    participantCount: number;
    submittedCount: number;
    submissionRate: number;
    closedBdcCount: number;
    closedRate: number;
    objectivesTotal: number;
    objectivesCompleted: number;
    objectivesCompletedRate: number;
    commitmentsTotal: number;
    commitmentsCompleted: number;
    commitmentsCompletedRate: number;
  };
  competencies: HrReportCompetencyRow[];
  strengths: {
    topDimensions: Array<{ dimension: DimensionKey; label: string; average: number }>;
    topQuestions: Array<{ questionId: string; text: string; dimensionLabel: string; average: number }>;
    leaderHighlights: Array<{ collaboratorName: string; text: string }>;
  };
  improvements: {
    lowDimensions: Array<{ dimension: DimensionKey; label: string; average: number }>;
    lowQuestions: Array<{ questionId: string; text: string; dimensionLabel: string; average: number }>;
    improvementPlans: Array<{
      collaboratorName: string;
      dimension: DimensionKey;
      aspectToImprove: string;
      expectedResult: string;
      reviewDate: string;
    }>;
    pendingCommitments: Array<{
      collaboratorName: string;
      description: string;
      statusLabel: string;
      dueDate: string;
    }>;
  };
  evolution: Array<{
    cycleId: string;
    periodLabel: string;
    shortLabel: string;
    values: Partial<Record<DimensionKey, number>>;
  }>;
  memberSummaries: Array<{
    userId: string;
    userName: string;
    area: string;
    mentorName: string;
    selfStatus: 'abierto' | 'borrador' | 'enviada';
    bdcStatus: BdcStatus;
    overallAverage: number | null;
    dimensionAverages: Partial<Record<DimensionKey, number>>;
  }>;
}

export function computeHrScopeReport(params: {
  scope: HrScopeReportType;
  targetId?: string;
  cycleId: string;
  users: User[];
  mentorAssignments: Array<{ collaboratorId: string; mentorId: string; active: boolean }>;
  cycles: ReviewCycle[];
  templates: FormTemplate[];
  selfAssessments: SelfAssessment[];
  leaderReviews: LeaderReview[];
  objectives: Objective[];
  commitments: Commitment[];
}): HrDetailedReport {
  const {
    scope,
    targetId,
    cycleId,
    users,
    mentorAssignments,
    cycles,
    templates,
    selfAssessments,
    leaderReviews,
    objectives,
    commitments,
  } = params;

  const sortedCycles = getSortedCycles(cycles);
  const selectedCycle = sortedCycles.find((c) => c.id === cycleId) ?? sortedCycles[sortedCycles.length - 1];
  const prevCycle = selectedCycle ? getPreviousCycle(sortedCycles, selectedCycle.id) : undefined;
  const activeTpl =
    templates.find((t) => t.id === selectedCycle?.formTemplateId) ??
    templates.find((t) => t.active) ??
    templates[0];

  const evaluated = users.filter(
    (u) => u.active && !u.isSystemAccount && u.roles.includes('collaborator')
  );
  const userMap = new Map(users.map((u) => [u.id, u]));
  const activeMentorByCollab = new Map<string, string>();
  for (const ma of mentorAssignments) {
    if (ma.active) activeMentorByCollab.set(ma.collaboratorId, ma.mentorId);
  }

  let includedUsers: User[] = evaluated;
  let scopeLabel = 'Organizacional';
  let targetLabel = 'Toda la organización Wohrx';

  if (scope === 'individual') {
    scopeLabel = 'Individual';
    const targetUser = evaluated.find((u) => u.id === targetId) ?? evaluated[0];
    includedUsers = targetUser ? [targetUser] : [];
    targetLabel = targetUser ? `${targetUser.name} (${targetUser.area ?? 'Sin área'})` : 'Sin colaborador';
  } else if (scope === 'team') {
    scopeLabel = 'Por equipo (Supervisor)';
    const leaderUser = users.find((u) => u.id === targetId && u.active && !u.isSystemAccount);
    const teamIds = new Set(
      mentorAssignments
        .filter((ma) => ma.active && ma.mentorId === leaderUser?.id)
        .map((ma) => ma.collaboratorId)
    );
    includedUsers = evaluated.filter((u) => teamIds.has(u.id));
    targetLabel = leaderUser ? `Equipo de ${leaderUser.name}` : 'Equipo sin supervisor seleccionado';
  } else if (scope === 'department') {
    scopeLabel = 'Por departamento (Área)';
    const areaName = (ALL_AREAS.find((a) => a === targetId) ?? ALL_AREAS[0]) as AreaName;
    includedUsers = evaluated.filter((u) => u.area === areaName);
    targetLabel = areaName;
  }

  const includedIds = new Set(includedUsers.map((u) => u.id));
  const participantCount = includedUsers.length;

  const submittedInCycle = selfAssessments.filter(
    (sa) => sa.cycleId === selectedCycle?.id && includedIds.has(sa.userId) && sa.status === 'enviada'
  );
  const submittedCount = submittedInCycle.length;
  const submissionRate =
    participantCount > 0 ? Math.round((submittedCount / participantCount) * 100) : 0;

  const reviewsInCycle = leaderReviews.filter(
    (lr) => lr.cycleId === selectedCycle?.id && includedIds.has(lr.collaboratorId)
  );
  const closedBdcCount = reviewsInCycle.filter(
    (lr) => lr.bdcStatus === 'reunion_realizada' || lr.bdcStatus === 'cerrado'
  ).length;
  const closedRate =
    participantCount > 0 ? Math.round((closedBdcCount / participantCount) * 100) : 0;

  const scopedObjectives = objectives.filter((o) => includedIds.has(o.userId));
  const objectivesTotal = scopedObjectives.length;
  const objectivesCompleted = scopedObjectives.filter((o) => o.status === 'completado').length;
  const objectivesCompletedRate =
    objectivesTotal > 0 ? Math.round((objectivesCompleted / objectivesTotal) * 100) : 0;

  const scopedCommitments = commitments.filter(
    (c) =>
      includedIds.has(c.collaboratorId) &&
      c.progressStatus !== 'propuesto_colaborador' &&
      (!selectedCycle || c.cycleId === selectedCycle.id || c.progressStatus !== 'cumplido')
  );
  const cycleOrActiveCommitments = commitments.filter(
    (c) => includedIds.has(c.collaboratorId) && c.progressStatus !== 'propuesto_colaborador'
  );
  const commitmentsTotal = cycleOrActiveCommitments.length;
  const commitmentsCompleted = cycleOrActiveCommitments.filter(
    (c) => c.progressStatus === 'cumplido'
  ).length;
  const commitmentsCompletedRate =
    commitmentsTotal > 0 ? Math.round((commitmentsCompleted / commitmentsTotal) * 100) : 0;

  const computeDimStats = (targetCycleId: string | undefined) => {
    const out: Record<DimensionKey, { avg: number | null; count: number }> = {
      resultados_calidad: { avg: null, count: 0 },
      responsabilidad_autonomia: { avg: null, count: 0 },
      colaboracion_comunicacion: { avg: null, count: 0 },
      proactividad_aprendizaje: { avg: null, count: 0 },
      valores_cultura: { avg: null, count: 0 },
    };
    if (!targetCycleId) return out;
    const sas = selfAssessments.filter(
      (sa) => sa.cycleId === targetCycleId && includedIds.has(sa.userId) && sa.status === 'enviada'
    );
    for (const dim of DIMENSION_ORDER) {
      const vals: number[] = [];
      for (const sa of sas) {
        const val = sa.dimensionAverages[dim];
        if (typeof val === 'number') vals.push(val);
      }
      if (vals.length > 0) {
        out[dim] = {
          avg: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
          count: vals.length,
        };
      }
    }
    return out;
  };

  const currDims = computeDimStats(selectedCycle?.id);
  const prevDims = computeDimStats(prevCycle?.id);

  const competencies: HrReportCompetencyRow[] = DIMENSION_ORDER.map((dim) => {
    const avg = currDims[dim].avg;
    const previousAverage = prevDims[dim].avg;
    const delta =
      avg !== null && previousAverage !== null
        ? Math.round((avg - previousAverage) * 10) / 10
        : null;
    return {
      dimension: dim,
      label: DIMENSION_LABELS[dim],
      average: avg,
      previousAverage,
      delta,
      respondentCount: currDims[dim].count,
    };
  });

  // Fortalezas y oportunidades por pregunta (excluye Bienestar y Satisfacción)
  const questionStats: Array<{
    questionId: string;
    text: string;
    dimensionLabel: string;
    average: number;
  }> = [];
  if (activeTpl && submittedInCycle.length > 0) {
    for (const q of activeTpl.questions) {
      if (!q.active || q.type !== 'escala' || !q.countsForPerformance) continue;
      const vals: number[] = [];
      for (const sa of submittedInCycle) {
        const raw = sa.scaleAnswers[q.id];
        if (typeof raw === 'number' && raw >= 1 && raw <= 5) {
          vals.push(raw);
        }
      }
      if (vals.length > 0) {
        const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
        questionStats.push({
          questionId: q.id,
          text: q.text,
          dimensionLabel: q.dimension,
          average: avg,
        });
      }
    }
  }

  const validCompetencies = competencies.filter(
    (c): c is HrReportCompetencyRow & { average: number } => c.average !== null
  );
  const highDims = validCompetencies
    .filter((c) => c.average >= 4.0)
    .sort((a, b) => b.average - a.average)
    .map((c) => ({ dimension: c.dimension, label: c.label, average: c.average }));
  const fallbackTopDims =
    highDims.length > 0
      ? highDims
      : [...validCompetencies]
          .sort((a, b) => b.average - a.average)
          .slice(0, 2)
          .map((c) => ({ dimension: c.dimension, label: c.label, average: c.average }));

  const lowDims = validCompetencies
    .filter((c) => c.average < 3.5)
    .sort((a, b) => a.average - b.average)
    .map((c) => ({ dimension: c.dimension, label: c.label, average: c.average }));
  const fallbackLowDims =
    lowDims.length > 0
      ? lowDims
      : [...validCompetencies]
          .filter((c) => c.average < 4.2)
          .sort((a, b) => a.average - b.average)
          .slice(0, 2)
          .map((c) => ({ dimension: c.dimension, label: c.label, average: c.average }));

  const topQuestions = [...questionStats]
    .filter((q) => q.average >= 4.0)
    .sort((a, b) => b.average - a.average)
    .slice(0, 4);

  const lowQuestions = [...questionStats]
    .filter((q) => q.average <= 3.3)
    .sort((a, b) => a.average - b.average)
    .slice(0, 4);

  const leaderHighlights = reviewsInCycle
    .filter((lr) => lr.generalFeedback.trim().length > 0)
    .slice(0, 5)
    .map((lr) => ({
      collaboratorName: userMap.get(lr.collaboratorId)?.name ?? lr.collaboratorId,
      text: lr.generalFeedback.trim(),
    }));

  const improvementPlans = reviewsInCycle.flatMap((lr) =>
    lr.improvementPlan.map((item) => ({
      collaboratorName: userMap.get(lr.collaboratorId)?.name ?? lr.collaboratorId,
      dimension: item.dimension,
      aspectToImprove: item.aspectToImprove,
      expectedResult: item.expectedResult,
      reviewDate: item.reviewDate,
    }))
  );

  const pendingCommitments = scopedCommitments
    .filter((c) => c.progressStatus !== 'cumplido')
    .slice(0, 8)
    .map((c) => ({
      collaboratorName: userMap.get(c.collaboratorId)?.name ?? c.collaboratorId,
      description: c.description,
      statusLabel: COMMITMENT_STATUS_LABELS[c.progressStatus],
      dueDate: c.dueDate,
    }));

  const evolution = sortedCycles.map((cyc) => {
    const dimStats = computeDimStats(cyc.id);
    const values: Partial<Record<DimensionKey, number>> = {};
    for (const dim of DIMENSION_ORDER) {
      if (dimStats[dim].avg !== null) values[dim] = dimStats[dim].avg!;
    }
    return {
      cycleId: cyc.id,
      periodLabel: cyc.periodLabel,
      shortLabel: cyc.shortLabel,
      values,
    };
  });

  const memberSummaries = includedUsers.map((u) => {
    const mentorId = activeMentorByCollab.get(u.id);
    const mentorName = mentorId ? userMap.get(mentorId)?.name ?? 'Sin asignar' : 'Sin asignar';
    const sa = selfAssessments.find(
      (s) => s.cycleId === selectedCycle?.id && s.userId === u.id
    );
    const lr = leaderReviews.find(
      (r) => r.cycleId === selectedCycle?.id && r.collaboratorId === u.id
    );
    const selfStatus: 'abierto' | 'borrador' | 'enviada' = sa?.status ?? 'abierto';
    const bdcStatus: BdcStatus =
      lr?.bdcStatus ?? (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
    const dimVals = sa?.status === 'enviada'
      ? DIMENSION_ORDER.map((d) => sa.dimensionAverages[d]).filter(
          (v): v is number => typeof v === 'number'
        )
      : [];
    const overallAverage =
      dimVals.length > 0
        ? Math.round((dimVals.reduce((a, b) => a + b, 0) / dimVals.length) * 10) / 10
        : null;

    return {
      userId: u.id,
      userName: u.name,
      area: u.area ?? 'Sin área',
      mentorName,
      selfStatus,
      bdcStatus,
      overallAverage,
      dimensionAverages: sa?.dimensionAverages ?? {},
    };
  });

  return {
    scope,
    scopeLabel,
    targetLabel,
    cycleId: selectedCycle?.id ?? cycleId,
    periodLabel: selectedCycle?.periodLabel ?? cycleId,
    previousPeriodLabel: prevCycle?.periodLabel,
    generatedAt: new Date().toISOString(),
    results: {
      participantCount,
      submittedCount,
      submissionRate,
      closedBdcCount,
      closedRate,
      objectivesTotal,
      objectivesCompleted,
      objectivesCompletedRate,
      commitmentsTotal,
      commitmentsCompleted,
      commitmentsCompletedRate,
    },
    competencies,
    strengths: {
      topDimensions: fallbackTopDims,
      topQuestions,
      leaderHighlights,
    },
    improvements: {
      lowDimensions: fallbackLowDims,
      lowQuestions,
      improvementPlans,
      pendingCommitments,
    },
    evolution,
    memberSummaries,
  };
}
