export type RoleId = 'admin' | 'leader' | 'collaborator';

export type AreaName =
  | 'Tecnología y Proyectos Digitales'
  | 'Diseño e Identidad'
  | 'Legal, Compliance, Risk & Governance'
  | 'RRHH y Operaciones'
  | 'Marketing y Business Development';

/**
 * 5 dimensiones de desempeño (nunca incluyen Bienestar ni Satisfacción).
 */
export type DimensionKey =
  | 'resultados_calidad'
  | 'responsabilidad_autonomia'
  | 'colaboracion_comunicacion'
  | 'proactividad_aprendizaje'
  | 'valores_cultura';

export type QuestionDimension =
  | 'Resultados y calidad'
  | 'Responsabilidad y autonomía'
  | 'Colaboración y comunicación'
  | 'Proactividad y aprendizaje'
  | 'Valores y cultura'
  | 'Bienestar'
  | 'Satisfacción'
  | 'Narrativa'
  | 'Plan';

export type TemplateType = 'autoevaluacion' | 'valoracion_lider';

export type QuestionType = 'escala' | 'texto_corto' | 'texto_largo';

export type QuestionVisibility =
  | 'persona+líder'
  | 'persona+líder, agregable a RR. HH. (mínimo 3 personas)'
  | 'persona+líder, RR. HH. solo ve completado/no';

export type QuestionFrequency = 'mensual' | 'trimestral';

export type ScaleId =
  | 'E_ACUERDO'
  | 'E_BIENESTAR'
  | 'E_VALORES'
  | 'E_COMPROMISO'
  | 'E_RESULTADOS'
  | string;

export interface ScaleOption {
  value: number;
  label: string;
}

export interface ScaleDefinition {
  id: ScaleId;
  name: string;
  description?: string;
  options: ScaleOption[];
}

export interface FormSectionConfig {
  id: string;
  order: number;
  title: string;
  instructions?: string;
  privacyNotice?: string;
}

export interface TemplateQuestion {
  id: string;
  sectionId: string;
  order: number;
  group?: string;
  subheadingBefore?: string;
  text: string;
  type: QuestionType;
  scaleId?: ScaleId;
  dimension: QuestionDimension;
  countsForPerformance: boolean;
  required: boolean;
  allowNotApplicable: boolean;
  visibility: QuestionVisibility;
  frequency: QuestionFrequency;
  active: boolean;
  hasExampleField?: boolean;
  exampleLabel?: string;
}

export interface FormTemplate {
  id: string;
  type: TemplateType;
  version: string; // ej: "1.0", "1.1", "1.2"
  versionNumber: number;
  title: string;
  active: boolean;
  effectiveFrom: string;
  createdAt: string;
  createdBy: string;
  sections: FormSectionConfig[];
  questions: TemplateQuestion[];
}

export type BdcStatus =
  | 'abierto'
  | 'autoevaluacion_enviada'
  | 'revisado_lider'
  | 'reunion_realizada'
  | 'cerrado';

export type ObjectiveStatus = 'pendiente' | 'en_progreso' | 'completado' | 'bloqueado';

export type CommitmentStatus =
  | 'propuesto_colaborador'
  | 'pendiente'
  | 'en_progreso'
  | 'cumplido'
  | 'reprogramado';

export type CommitmentOwnerRole = 'collaborator' | 'leader' | 'shared';

export type ValidationResult = { ok: true } | { ok: false; error: string };

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
}

export interface User {
  id: string;
  name: string;
  legajo?: string;
  email: string;
  title: string;
  area: AreaName | null;
  roles: RoleId[];
  projects: string[];
  active: boolean;
  isSystemAccount?: boolean;
  allowLeaderOnly?: boolean; // Solo Mario puede ser Líder sin ser Colaborador
  avatarInitials: string;
}

export interface UserCredential {
  id: string;
  userId: string;
  legajo: string;
  passwordSalt: string;
  passwordHash: string;
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  updatedAt: string;
  updatedBy: string;
}

export interface MentorAssignment {
  id: string;
  collaboratorId: string;
  mentorId: string;
  assignedAt: string;
  active: boolean;
}

export interface ReviewCycle {
  id: string;
  periodLabel: string;
  shortLabel: string;
  year: number;
  month: number;
  quarter: string;
  status: 'abierto' | 'cerrado';
  dueDate: string;
  formTemplateId: string;
  formVersion: string;
}

export interface ProposedObjectiveDraft {
  id: string;
  description: string;
  expectedResult: string;
  dueDate: string;
}

export type ScaleAnswerValue = number | 'NA';

export interface SelfAssessment {
  id: string;
  cycleId: string;
  userId: string;
  formTemplateId: string;
  formVersion: string;
  /** Respuestas de escala (1..5 o 'NA') para preguntas fuera de Bienestar */
  scaleAnswers: Record<string, ScaleAnswerValue>;
  /** Respuestas de texto_corto y texto_largo fuera de Bienestar */
  textAnswers: Record<string, string>;
  /** Ejemplos concretos opcionales (Sección 5: Valores Wohrx) */
  exampleAnswers: Record<string, string>;
  /** Objetivos propuestos en la Sección 8 (1 a 3) conectados a compromisos */
  proposedObjectives: ProposedObjectiveDraft[];
  /** Promedio por cada una de las 5 dimensiones de desempeño (excluye NA, Bienestar y Satisfacción) */
  dimensionAverages: Partial<Record<DimensionKey, number>>;
  /** Indicador booleano de bienestar completado (sin exponer respuestas) */
  wellbeingCompleted: boolean;
  status: 'borrador' | 'enviada';
  updatedAt: string;
  submittedAt?: string;
}

/**
 * Colección estrictamente aislada para Sección 3 (Bienestar personal):
 * - No influye en ningún cálculo de desempeño.
 * - Solo visible para la persona y su líder directo.
 * - RR. HH. y Administrador solo ven si fue completado o no.
 */
export interface WellbeingResponse {
  id: string;
  cycleId: string;
  userId: string;
  mentorId: string;
  scores: Record<string, number>;
  textAnswers: Record<string, string>;
  completed: boolean;
  updatedAt: string;
}

export interface ImprovementPlanItem {
  dimension: DimensionKey;
  aspectToImprove: string;
  expectedResult: string;
  collaboratorActions: string;
  wohrxSupport: string;
  reviewDate: string;
}

/**
 * Registro de la instancia BDC del líder.
 * Por ahora el líder NO califica 1-5: lee la autoevaluación, registra acuerdos,
 * confirma compromisos propuestos y, si hace falta, sugiere un plan de mejora.
 * El campo dimensionRatings queda reservado para el futuro formulario `valoracion_lider`.
 */
export interface LeaderReview {
  id: string;
  cycleId: string;
  collaboratorId: string;
  mentorId: string;
  dimensionRatings: Partial<Record<DimensionKey, number>>;
  generalFeedback: string;
  meetingDate?: string;
  meetingNotes: string;
  improvementPlan: ImprovementPlanItem[];
  bdcStatus: BdcStatus;
  updatedAt: string;
  reviewedAt?: string;
  closedAt?: string;
}

export interface Objective {
  id: string;
  userId: string;
  title: string;
  expectedResult: string;
  dueDate: string;
  status: ObjectiveStatus;
  proposedBy: string;
  agreedByLeader: boolean;
  leaderNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Commitment {
  id: string;
  cycleId: string;
  sourceReviewId?: string;
  sourceSelfAssessmentId?: string;
  collaboratorId: string;
  mentorId: string;
  description: string;
  expectedResult?: string;
  ownerRole: CommitmentOwnerRole;
  dueDate: string;
  progressStatus: CommitmentStatus;
  progressNote: string;
  confirmedByLeader?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HrReportAreaTrend {
  area: AreaName;
  memberCount: number;
  isAnonymityProtected: boolean;
  averagesByDimension: Partial<Record<DimensionKey, number>>;
  participationRate: number;
  closedWithCommitmentsRate: number;
}

export interface HrReportSatisfactionGroup {
  group: string;
  average: number | null;
  respondentCount: number;
  isAnonymityProtected: boolean;
}

export interface HrReportPayload {
  scope: 'monthly' | 'quarterly';
  periodLabel: string;
  cycleId: string;
  generatedBy: string;
  generatedAt: string;
  executiveNote: string;
  overallParticipation: number;
  bdcWithCommitmentsRate: number;
  objectivesCompletedRate: number;
  totalObjectives: number;
  completedObjectives: number;
  evaluatedCount: number;
  hrAlertsCount: number;
  areaTrends: HrReportAreaTrend[];
  satisfactionGroups: HrReportSatisfactionGroup[];
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'reminder'
    | 'review_ready'
    | 'commitment_due'
    | 'low_rating_alert'
    | 'bdc_closed'
    | 'hr_report';
  title: string;
  message: string;
  emailSubject: string;
  emailPreview: string;
  read: boolean;
  createdAt: string;
  relatedCycleId?: string;
  relatedUserId?: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  entityType:
    | 'self_assessment'
    | 'leader_review'
    | 'commitment'
    | 'objective'
    | 'user'
    | 'mentor_assignment'
    | 'form_template'
    | 'scale'
    | 'review_cycle'
    | 'hr_report';
  entityId: string;
  action: string;
  previousValue?: string;
  newValue?: string;
  summary: string;
  timestamp: string;
}

export interface AssessmentStatusSummary {
  id: string;
  cycleId: string;
  userId: string;
  mentorId: string;
  area: string;
  selfStatus: 'abierto' | 'borrador' | 'enviada';
  wellbeingCompleted: boolean;
  bdcStatus: BdcStatus;
  hasCommitments: boolean;
  updatedAt: string;
}

export interface HrMetricBucket {
  id: string;
  cycleId: string;
  area: string;
  ownerMemberId: string;
  dimensionAverages: Partial<Record<DimensionKey, number>>;
  satisfactionGroupAverages: Record<string, number>;
  updatedAt: string;
}

export interface WohrxDatabaseState {
  roles: RoleDefinition[];
  users: User[];
  userCredentials?: UserCredential[];
  mentorAssignments: MentorAssignment[];
  scales: ScaleDefinition[];
  formTemplates: FormTemplate[];
  reviewCycles: ReviewCycle[];
  selfAssessments: SelfAssessment[];
  wellbeingResponses: WellbeingResponse[];
  leaderReviews: LeaderReview[];
  objectives: Objective[];
  commitments: Commitment[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  hrMetricBuckets?: HrMetricBucket[];
}
