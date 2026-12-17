import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  bootstrapFirestoreDatabase,
  checkSystemBootstrapped,
  ensureDefaultCredentialsAndLegajos,
  fsAssignMentor,
  fsBulkUpdateLegajos,
  fsCreateHrReport,
  fsCreateNotification,
  fsCreateReviewCycle,
  fsCreateUser,
  fsDeactivateUser,
  fsGenerateCycleEvaluations,
  fsHrUpdateEvaluation,
  fsMarkAllNotificationsRead,
  fsMarkNotificationRead,
  fsPublishFormTemplateVersion,
  fsSaveLeaderReview,
  fsSaveSelfAssessment,
  fsSaveUserCredential,
  fsSaveWellbeingResponse,
  fsUpdateCommitmentProgress,
  fsUpdateReviewCycle,
  fsUpdateScale,
  fsUpdateUserAccess,
  fsUpsertObjective,
  loadSharedDatabaseState,
} from '../data/firestoreRepository';
import { loadSavedSessionUserId, saveSessionUserId } from '../data/repository';
import {
  ACTIVE_FIRESTORE_DATABASE_ID,
  diagnoseFirestoreDatabase,
  FIREBASE_PROJECT_ID,
} from '../firebase';
import { ROLES_SEED } from '../data/seedData';
import {
  AppNotification,
  AreaName,
  AuditLog,
  BdcStatus,
  Commitment,
  CommitmentOwnerRole,
  CommitmentStatus,
  FormSectionConfig,
  FormTemplate,
  HrReportPayload,
  ImprovementPlanItem,
  LeaderReview,
  MentorAssignment,
  Objective,
  ObjectiveStatus,
  ProposedObjectiveDraft,
  ReviewCycle,
  RoleId,
  ScaleAnswerValue,
  ScaleDefinition,
  SelfAssessment,
  TemplateQuestion,
  User,
  UserCredential,
  ValidationResult,
  WellbeingResponse,
  WohrxDatabaseState,
} from '../types/bdc';
import {
  createPasswordCredentialRecord,
  generateRandomPassword,
  verifyPassword,
} from '../utils/authCrypto';
import { computeDimensionAverages, detectPersistentLowRatings } from '../utils/calculations';
import { normalizeLegajo, normalizeLegajoKey, validateLegajoFormat } from '../utils/legajos';
import {
  canDeleteCollaborators,
  formatUserFunctions,
  getAuditActorName,
  hasHrPermissions,
  isEvaluatedCollaborator,
  isPrimaryAdmin,
} from '../utils/permissions';
import { FORM_TEMPLATE_V1, SCALES_CATALOG_SEED } from '../utils/templateCatalog';
import {
  validateMentorAssignment,
  validateNewUserCreation,
  validateRoleChange,
  validateUserLegajoUniqueness,
} from '../utils/validations';

export type WorkspaceStatus = 'loading' | 'needs_bootstrap' | 'ready' | 'error';

const EMPTY_DB: WohrxDatabaseState = {
  roles: ROLES_SEED,
  users: [],
  userCredentials: [],
  mentorAssignments: [],
  scales: SCALES_CATALOG_SEED,
  formTemplates: [FORM_TEMPLATE_V1],
  reviewCycles: [],
  selfAssessments: [],
  wellbeingResponses: [],
  leaderReviews: [],
  objectives: [],
  commitments: [],
  notifications: [],
  auditLogs: [],
};

interface BdcContextValue {
  db: WohrxDatabaseState;
  currentUser: User | null;
  activeCycleId: string;
  setActiveCycleId: (cycleId: string) => void;

  // Estado de base compartida (Firestore wohrxdbc-p1)
  workspaceStatus: WorkspaceStatus;
  workspaceError: string | null;
  syncError: string | null;
  clearSyncError: () => void;
  syncing: boolean;
  initializeWorkspace: (mode: 'demo' | 'clean') => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  loginWithCredentials: (legajo: string, password: string) => Promise<ValidationResult>;
  switchAccountAsPrimaryAdmin: (userId: string) => ValidationResult;
  logout: () => void;

  // Helpers relacionales
  getMentorOf: (userId: string) => User | undefined;
  getAssignedCollaborators: (mentorId: string) => User[];
  getCycleTemplate: (cycleId: string) => FormTemplate;

  // Acciones Colaborador
  saveSelfAssessmentDraft: (params: {
    cycleId: string;
    userId: string;
    scaleAnswers: Record<string, ScaleAnswerValue>;
    textAnswers: Record<string, string>;
    exampleAnswers: Record<string, string>;
    proposedObjectives: ProposedObjectiveDraft[];
    wellbeingCompleted?: boolean;
    submit?: boolean;
  }) => void;
  saveWellbeingResponse: (params: {
    cycleId: string;
    userId: string;
    scores: Record<string, number>;
    textAnswers: Record<string, string>;
    completed: boolean;
  }) => void;

  // Acciones Líder / BDC
  saveLeaderReview: (params: {
    cycleId: string;
    collaboratorId: string;
    generalFeedback: string;
    meetingDate?: string;
    meetingNotes: string;
    improvementPlan: ImprovementPlanItem[];
    nextStatus: BdcStatus;
    confirmedCommitments?: Array<{
      id?: string;
      description: string;
      expectedResult?: string;
      ownerRole: CommitmentOwnerRole;
      dueDate: string;
      progressStatus?: CommitmentStatus;
    }>;
  }) => void;

  // Objetivos y Compromisos
  upsertObjective: (obj: {
    id?: string;
    userId: string;
    title: string;
    expectedResult: string;
    dueDate: string;
    status: ObjectiveStatus;
    agreedByLeader?: boolean;
    leaderNote?: string;
  }) => void;
  updateCommitmentProgress: (params: {
    commitmentId: string;
    progressStatus: CommitmentStatus;
    progressNote: string;
  }) => void;

  // Notificaciones y reportes RR. HH. a Administración
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (userId: string) => void;
  sendReminderNotification: (targetUserId: string, cycleId: string) => void;
  generateHrReportForAdmin: (
    payload: Omit<HrReportPayload, 'generatedBy' | 'generatedAt'>
  ) => { ok: boolean; error?: string };

  // Administración y gestión de ciclos, plantillas y escalas
  createUser: (params: {
    name: string;
    legajo?: string;
    email?: string;
    title: string;
    area: AreaName;
    roles: RoleId[];
    projects: string[];
    mentorId: string;
  }) => ValidationResult;
  updateUserAccess: (params: {
    userId: string;
    name?: string;
    legajo?: string;
    title?: string;
    email?: string;
    roles: RoleId[];
    area: AreaName | null;
    projects: string[];
    mentorId?: string;
    active: boolean;
  }) => ValidationResult;
  generateUserPassword: (
    userId: string
  ) => Promise<
    | { ok: true; password: string; userName: string; legajo: string }
    | { ok: false; error: string }
  >;
  bulkImportLegajos: (
    assignments: Array<{ userId: string; legajo: string }>
  ) => ValidationResult;
  deleteUser: (userId: string) => ValidationResult;
  assignMentor: (collaboratorId: string, mentorId: string) => ValidationResult;
  createFormTemplateVersion: (params: {
    title: string;
    sections: FormSectionConfig[];
    questions: TemplateQuestion[];
    changeSummary?: string;
  }) => FormTemplate;
  updateScale: (scale: ScaleDefinition) => void;
  createReviewCycle: (params: {
    periodLabel: string;
    shortLabel: string;
    month: number;
    year: number;
    quarter: string;
    dueDate: string;
    formTemplateId: string;
  }) => void;
  generateEvaluationsForCycle: (cycleId: string) => number;
  toggleCycleStatus: (cycleId: string) => void;
  updateCycleDueDate: (cycleId: string, dueDate: string) => void;
  updateCycleConfig: (params: {
    cycleId: string;
    periodLabel: string;
    shortLabel: string;
    quarter: string;
    dueDate: string;
  }) => ValidationResult;

  // Gestión RR. HH. (evaluaciones con trazabilidad y pool de supervisores)
  reopenEvaluationByHr: (params: {
    cycleId: string;
    collaboratorId: string;
    target: 'self_assessment' | 'leader_review' | 'both';
    reason: string;
  }) => ValidationResult;
  correctEvaluationByHr: (params: {
    cycleId: string;
    collaboratorId: string;
    scaleAnswers?: Record<string, ScaleAnswerValue>;
    textAnswers?: Record<string, string>;
    exampleAnswers?: Record<string, string>;
    generalFeedback?: string;
    meetingNotes?: string;
    meetingDate?: string;
    improvementPlan?: ImprovementPlanItem[];
    reason: string;
  }) => ValidationResult;
  toggleLeaderRoleByHr: (userId: string) => ValidationResult;
}

const BdcContext = createContext<BdcContextValue | null>(null);

function makeAuditLog(
  users: User[],
  actorId: string,
  entityType: AuditLog['entityType'],
  entityId: string,
  action: string,
  summary: string,
  previousValue?: string,
  newValue?: string
): AuditLog {
  const actor = users.find((u) => u.id === actorId);
  const actorName = getAuditActorName(actor, actorId);
  return {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    actorName,
    entityType,
    entityId,
    action,
    previousValue,
    newValue,
    summary,
    timestamp: new Date().toISOString(),
  };
}

function formatFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Se alcanzó el límite diario gratuito de Firestore (plan Spark). Se restablece a las 00:00 (hora del Pacífico).';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `Permisos insuficientes en Firestore. Pegá el contenido de firestore.rules en Firebase Console (${FIREBASE_PROJECT_ID} → Firestore Database → Reglas → Publicar).`;
  }
  if (lower.includes('offline') || lower.includes('network')) {
    return 'No se pudo conectar con Firestore. Verificá tu conexión a internet e intentá de nuevo.';
  }
  return 'No se pudo sincronizar con Firestore. Reintentá en unos segundos.';
}

export const BdcProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<WohrxDatabaseState>(EMPTY_DB);
  const dbRef = useRef<WohrxDatabaseState>(EMPTY_DB);
  dbRef.current = db;

  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    loadSavedSessionUserId()
  );
  const [workspaceStatus, setWorkspaceStatus] = useState<WorkspaceStatus>('loading');
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [activeCycleId, setActiveCycleId] = useState<string>('cyc_2026_12');

  const clearSyncError = useCallback(() => setSyncError(null), []);

  const runPersist = useCallback((task: () => Promise<void>) => {
    setSyncing(true);
    task()
      .then(() => {
        setSyncError(null);
      })
      .catch((err) => {
        console.error('Firestore sync error:', err);
        setSyncError(formatFriendlyFirestoreError(err));
      })
      .finally(() => {
        setSyncing(false);
      });
  }, []);

  const loadWorkspace = useCallback(async () => {
    setSyncing(true);
    setWorkspaceError(null);
    try {
      const diag = await diagnoseFirestoreDatabase();
      if (diag.status === 'missing_database') {
        setWorkspaceError(
          `En el proyecto ${FIREBASE_PROJECT_ID} todavía no existe la base de datos "${ACTIVE_FIRESTORE_DATABASE_ID}" de Cloud Firestore (o fue creada con otro nombre).`
        );
        setWorkspaceStatus('error');
        return;
      }
      if (diag.status === 'permission_denied') {
        setWorkspaceError(
          `Permisos insuficientes en Firestore (${FIREBASE_PROJECT_ID} / ${ACTIVE_FIRESTORE_DATABASE_ID}). Pegá el contenido de firestore.rules en Firebase Console → Firestore Database → Reglas → Publicar.`
        );
        setWorkspaceStatus('error');
        return;
      }
      if (diag.status === 'network_error') {
        setWorkspaceError(diag.detail);
        setWorkspaceStatus('error');
        return;
      }

      const bootstrapped = await checkSystemBootstrapped();
      if (!bootstrapped) {
        setWorkspaceStatus('needs_bootstrap');
        return;
      }

      const rawData = await loadSharedDatabaseState();
      const data = await ensureDefaultCredentialsAndLegajos(rawData);
      setDb(data);

      const openCycle = data.reviewCycles.find((c) => c.status === 'abierto');
      const fallbackCycle = data.reviewCycles[data.reviewCycles.length - 1];
      if (openCycle) {
        setActiveCycleId(openCycle.id);
      } else if (fallbackCycle) {
        setActiveCycleId(fallbackCycle.id);
      }

      const savedId = loadSavedSessionUserId();
      if (savedId && data.users.some((u) => u.id === savedId && u.active)) {
        setCurrentUserId(savedId);
      } else {
        setCurrentUserId(null);
      }

      setWorkspaceStatus('ready');
      setSyncError(null);
    } catch (err) {
      setWorkspaceError(formatFriendlyFirestoreError(err));
      setWorkspaceStatus('error');
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const initializeWorkspace = useCallback(
    async (mode: 'demo' | 'clean') => {
      setSyncing(true);
      setWorkspaceError(null);
      try {
        await bootstrapFirestoreDatabase(mode);
        await loadWorkspace();
      } catch (err) {
        console.error('Bootstrap error:', err);
        setWorkspaceError(formatFriendlyFirestoreError(err));
      } finally {
        setSyncing(false);
      }
    },
    [loadWorkspace]
  );

  const refreshWorkspace = useCallback(async () => {
    await loadWorkspace();
  }, [loadWorkspace]);

  const loginWithCredentials = useCallback(
    async (legajoInput: string, passwordInput: string): Promise<ValidationResult> => {
      const genericError = 'Número de legajo o contraseña incorrectos.';
      const cleanLegajoKey = normalizeLegajoKey(legajoInput);
      if (!cleanLegajoKey) {
        return {
          ok: false,
          error: 'Ingresá tu número de legajo.',
        };
      }

      const prev = dbRef.current;
      let matchedUser = prev.users.find(
        (u) => u.active && u.legajo && normalizeLegajoKey(u.legajo) === cleanLegajoKey
      );
      if (!matchedUser) {
        const credByAccess = (prev.userCredentials ?? []).find(
          (c) => normalizeLegajoKey(c.legajo) === cleanLegajoKey
        );
        if (credByAccess) {
          const candidate = prev.users.find(
            (u) => u.id === credByAccess.userId && u.active
          );
          if (candidate && !candidate.legajo) {
            matchedUser = candidate;
          }
        }
      }
      if (!matchedUser) {
        return {
          ok: false,
          error: genericError,
        };
      }

      const credential = (prev.userCredentials ?? []).find(
        (c) => c.userId === matchedUser.id
      );

      if (!credential) {
        if (passwordInput.length > 0) {
          return {
            ok: false,
            error: genericError,
          };
        }
        setCurrentUserId(matchedUser.id);
        saveSessionUserId(matchedUser.id);
        return { ok: true };
      }

      if (!passwordInput) {
        return {
          ok: false,
          error: genericError,
        };
      }

      const valid = await verifyPassword(passwordInput, credential);
      if (!valid) {
        return {
          ok: false,
          error: genericError,
        };
      }

      setCurrentUserId(matchedUser.id);
      saveSessionUserId(matchedUser.id);
      return { ok: true };
    },
    []
  );

  const switchAccountAsPrimaryAdmin = useCallback(
    (userId: string): ValidationResult => {
      const prev = dbRef.current;
      const actor = prev.users.find((u) => u.id === currentUserId);
      if (!isPrimaryAdmin(actor)) {
        return {
          ok: false,
          error: 'Solo el Administrador principal puede cambiar de cuenta desde el selector.',
        };
      }
      const target = prev.users.find((u) => u.id === userId && u.active);
      if (!target) {
        return { ok: false, error: 'Cuenta destino no encontrada o inactiva.' };
      }
      setCurrentUserId(target.id);
      saveSessionUserId(target.id);
      return { ok: true };
    },
    [currentUserId]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    saveSessionUserId(null);
  }, []);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === currentUserId) ?? null,
    [db.users, currentUserId]
  );

  const getMentorOf = useCallback(
    (userId: string): User | undefined => {
      const assignment = db.mentorAssignments.find(
        (m) => m.collaboratorId === userId && m.active
      );
      if (!assignment) return undefined;
      return db.users.find((u) => u.id === assignment.mentorId && !u.isSystemAccount);
    },
    [db.mentorAssignments, db.users]
  );

  const getAssignedCollaborators = useCallback(
    (mentorId: string): User[] => {
      const ids = new Set(
        db.mentorAssignments
          .filter((m) => m.mentorId === mentorId && m.active)
          .map((m) => m.collaboratorId)
      );
      return db.users.filter((u) => isEvaluatedCollaborator(u) && ids.has(u.id));
    },
    [db.mentorAssignments, db.users]
  );

  const getCycleTemplate = useCallback(
    (cycleId: string): FormTemplate => {
      const cycle = db.reviewCycles.find((c) => c.id === cycleId);
      const tpl = db.formTemplates.find((t) => t.id === cycle?.formTemplateId);
      return tpl ?? db.formTemplates.find((t) => t.active) ?? db.formTemplates[0] ?? FORM_TEMPLATE_V1;
    },
    [db.formTemplates, db.reviewCycles]
  );

  const saveSelfAssessmentDraft: BdcContextValue['saveSelfAssessmentDraft'] = useCallback(
    ({
      cycleId,
      userId,
      scaleAnswers,
      textAnswers,
      exampleAnswers,
      proposedObjectives,
      wellbeingCompleted,
      submit,
    }) => {
      const prev = dbRef.current;
      const user = prev.users.find((u) => u.id === userId);
      if (!isEvaluatedCollaborator(user)) return;

      const mentorId = prev.mentorAssignments.find(
        (m) => m.collaboratorId === userId && m.active
      )?.mentorId;
      if (!mentorId) return;

      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
      const tpl =
        prev.formTemplates.find((t) => t.id === cycle?.formTemplateId) ??
        prev.formTemplates.find((t) => t.active) ??
        prev.formTemplates[0];

      const dimensionAverages = computeDimensionAverages(scaleAnswers, tpl);
      const now = new Date().toISOString();

      const existingIdx = prev.selfAssessments.findIndex(
        (sa) => sa.cycleId === cycleId && sa.userId === userId
      );
      const existingSa = existingIdx >= 0 ? prev.selfAssessments[existingIdx] : undefined;
      const saId = existingSa ? existingSa.id : `sa_${cycleId}_${userId}`;
      const prevStatus = existingSa ? existingSa.status : 'abierto';
      const nextStatus = submit
        ? 'enviada'
        : existingSa && existingSa.status === 'enviada'
          ? 'enviada'
          : 'borrador';

      const wbRec = prev.wellbeingResponses.find(
        (w) => w.cycleId === cycleId && w.userId === userId
      );
      const isWbDone = wellbeingCompleted ?? wbRec?.completed ?? existingSa?.wellbeingCompleted ?? false;

      const cleanedProposed = proposedObjectives
        .filter((o) => o.description.trim().length > 0)
        .slice(0, 3);

      const updatedSa: SelfAssessment = {
        id: saId,
        cycleId,
        userId,
        formTemplateId: tpl.id,
        formVersion: tpl.version,
        scaleAnswers,
        textAnswers,
        exampleAnswers,
        proposedObjectives: cleanedProposed,
        dimensionAverages,
        wellbeingCompleted: isWbDone,
        status: nextStatus,
        updatedAt: now,
        submittedAt: submit ? now : existingSa?.submittedAt,
      };

      const selfAssessments =
        existingIdx >= 0
          ? prev.selfAssessments.map((s, i) => (i === existingIdx ? updatedSa : s))
          : [...prev.selfAssessments, updatedSa];

      let commitments = prev.commitments;
      let proposedToCreate: Commitment[] = [];
      let removedProposedIds: string[] = [];

      if (submit) {
        const alreadyConfirmedForCycle = prev.commitments.some(
          (c) => c.cycleId === cycleId && c.collaboratorId === userId && c.confirmedByLeader
        );
        if (!alreadyConfirmedForCycle) {
          removedProposedIds = prev.commitments
            .filter(
              (c) =>
                c.cycleId === cycleId &&
                c.collaboratorId === userId &&
                c.progressStatus === 'propuesto_colaborador'
            )
            .map((c) => c.id);
          const others = prev.commitments.filter((c) => !removedProposedIds.includes(c.id));
          proposedToCreate = cleanedProposed.map((po, idx) => ({
            id: `cmp_prop_${cycleId}_${userId}_${idx + 1}`,
            cycleId,
            sourceSelfAssessmentId: saId,
            collaboratorId: userId,
            mentorId,
            description: po.description.trim(),
            expectedResult: po.expectedResult.trim() || undefined,
            ownerRole: 'collaborator',
            dueDate: po.dueDate || cycle?.dueDate || now.slice(0, 10),
            progressStatus: 'propuesto_colaborador',
            progressNote:
              'Propuesto en la Sección 8 de la autoevaluación — pendiente de confirmación en la reunión BDC.',
            confirmedByLeader: false,
            createdAt: now,
            updatedAt: now,
          }));
          commitments = [...others, ...proposedToCreate];
        }
      }

      let leaderReviews = prev.leaderReviews;
      let updatedLr: LeaderReview | undefined;
      const createdNotifs: AppNotification[] = [];
      let createdAudit: AuditLog | undefined;

      if (submit) {
        const existingLrIdx = prev.leaderReviews.findIndex(
          (lr) => lr.cycleId === cycleId && lr.collaboratorId === userId
        );
        if (existingLrIdx >= 0) {
          const cur = prev.leaderReviews[existingLrIdx];
          updatedLr = {
            ...cur,
            mentorId: mentorId ?? cur.mentorId,
            bdcStatus: cur.bdcStatus === 'abierto' ? 'autoevaluacion_enviada' : cur.bdcStatus,
            updatedAt: now,
          };
          leaderReviews = prev.leaderReviews.map((lr, i) => (i === existingLrIdx ? updatedLr! : lr));
        } else {
          updatedLr = {
            id: `lr_${cycleId}_${userId}`,
            cycleId,
            collaboratorId: userId,
            mentorId,
            dimensionRatings: {},
            generalFeedback: '',
            meetingNotes: '',
            improvementPlan: [],
            bdcStatus: 'autoevaluacion_enviada',
            updatedAt: now,
          };
          leaderReviews = [...prev.leaderReviews, updatedLr];
        }

        createdNotifs.push({
          id: `not_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          userId: mentorId,
          type: 'review_ready',
          title: `${user?.name ?? 'Un colaborador'} envió su autoevaluación`,
          message: `Disponible para preparar la reunión BDC de ${cycle?.periodLabel ?? 'el ciclo actual'}.`,
          emailSubject: `[Wohrx BDC] Autoevaluación lista: ${user?.name ?? ''}`,
          emailPreview: `Hola, ${user?.name ?? ''} completó su BDC mensual v${tpl.version} de ${cycle?.periodLabel ?? ''}.`,
          read: false,
          createdAt: now,
          relatedCycleId: cycleId,
          relatedUserId: userId,
        });

        const persistentAlerts = detectPersistentLowRatings(
          userId,
          prev.reviewCycles,
          selfAssessments
        );
        if (persistentAlerts.length > 0) {
          const mentorUser = prev.users.find((u) => u.id === mentorId);
          const hrUsers = prev.users.filter((u) => hasHrPermissions(u));
          for (const hr of hrUsers) {
            createdNotifs.push({
              id: `not_low_${hr.id}_${Date.now()}_${Math.random().toString(36).slice(2, 4)}`,
              userId: hr.id,
              type: 'low_rating_alert',
              title: `Aviso discreto RR. HH.: seguimiento en ${user?.area ?? 'Sin área'}`,
              message: `Se sugiere coordinar instancia de acompañamiento con el líder directo (${mentorUser?.name ?? 'Líder'}) sin detalle de respuestas individuales.`,
              emailSubject: `[Wohrx BDC · RR. HH.] Aviso discreto de acompañamiento`,
              emailPreview: `Aviso confidencial para RRHH y Operaciones: coordinar apoyo con ${mentorUser?.name ?? 'el líder directo'}.`,
              read: false,
              createdAt: now,
              relatedCycleId: cycleId,
              relatedUserId: userId,
            });
          }
        }

        createdAudit = makeAuditLog(
          prev.users,
          currentUserId ?? userId,
          'self_assessment',
          saId,
          'submit',
          `${user?.name ?? userId} envió su autoevaluación (v${tpl.version}) de ${cycle?.periodLabel ?? cycleId}.`,
          prevStatus,
          'enviada'
        );
      }

      setDb({
        ...prev,
        selfAssessments,
        commitments,
        leaderReviews,
        notifications: [...createdNotifs, ...prev.notifications],
        auditLogs: createdAudit ? [createdAudit, ...prev.auditLogs].slice(0, 200) : prev.auditLogs,
      });

      runPersist(() =>
        fsSaveSelfAssessment({
          assessment: updatedSa,
          mentorId,
          submit: Boolean(submit),
          leaderReview: updatedLr,
          proposedCommitments: proposedToCreate,
          removedProposedIds,
          notifications: createdNotifs,
          auditLog: createdAudit,
        })
      );
    },
    [currentUserId, runPersist]
  );

  const saveWellbeingResponse: BdcContextValue['saveWellbeingResponse'] = useCallback(
    ({ cycleId, userId, scores, textAnswers, completed }) => {
      const prev = dbRef.current;
      const user = prev.users.find((u) => u.id === userId);
      if (!isEvaluatedCollaborator(user)) return;

      const mentorId = prev.mentorAssignments.find(
        (m) => m.collaboratorId === userId && m.active
      )?.mentorId;
      if (!mentorId) return;

      const now = new Date().toISOString();
      const idx = prev.wellbeingResponses.findIndex(
        (w) => w.cycleId === cycleId && w.userId === userId
      );
      const item: WellbeingResponse = {
        id: idx >= 0 ? prev.wellbeingResponses[idx].id : `wb_${cycleId}_${userId}`,
        cycleId,
        userId,
        mentorId,
        scores,
        textAnswers,
        completed,
        updatedAt: now,
      };
      const wellbeingResponses =
        idx >= 0
          ? prev.wellbeingResponses.map((w, i) => (i === idx ? item : w))
          : [...prev.wellbeingResponses, item];

      const matchingSa = prev.selfAssessments.find(
        (sa) => sa.cycleId === cycleId && sa.userId === userId
      );

      const selfAssessments = prev.selfAssessments.map((sa) =>
        sa.cycleId === cycleId && sa.userId === userId
          ? { ...sa, wellbeingCompleted: completed, updatedAt: now }
          : sa
      );

      setDb({ ...prev, wellbeingResponses, selfAssessments });

      runPersist(() =>
        fsSaveWellbeingResponse({
          wellbeing: item,
          selfAssessmentId: matchingSa?.id,
        })
      );
    },
    [runPersist]
  );

  const saveLeaderReview: BdcContextValue['saveLeaderReview'] = useCallback(
    ({
      cycleId,
      collaboratorId,
      generalFeedback,
      meetingDate,
      meetingNotes,
      improvementPlan,
      nextStatus,
      confirmedCommitments,
    }) => {
      const prev = dbRef.current;
      const directMentorId = prev.mentorAssignments.find(
        (m) => m.collaboratorId === collaboratorId && m.active
      )?.mentorId;
      const actor = prev.users.find((u) => u.id === currentUserId);
      if (!actor || actor.isSystemAccount || directMentorId !== actor.id) return;

      const now = new Date().toISOString();
      const mentorId = actor.id;
      const existingIdx = prev.leaderReviews.findIndex(
        (lr) => lr.cycleId === cycleId && lr.collaboratorId === collaboratorId
      );
      const prevReview = existingIdx >= 0 ? prev.leaderReviews[existingIdx] : undefined;
      const prevStatus = prevReview ? prevReview.bdcStatus : 'abierto';
      const reviewId = prevReview ? prevReview.id : `lr_${cycleId}_${collaboratorId}`;

      const updatedReview: LeaderReview = {
        id: reviewId,
        cycleId,
        collaboratorId,
        mentorId,
        dimensionRatings: prevReview?.dimensionRatings ?? {},
        generalFeedback,
        meetingDate: meetingDate ?? prevReview?.meetingDate,
        meetingNotes,
        improvementPlan,
        bdcStatus: nextStatus,
        updatedAt: now,
        reviewedAt: prevReview?.reviewedAt ?? now,
        closedAt: nextStatus === 'cerrado' ? now : undefined,
      };

      const leaderReviews =
        existingIdx >= 0
          ? prev.leaderReviews.map((lr, i) => (i === existingIdx ? updatedReview : lr))
          : [...prev.leaderReviews, updatedReview];

      let commitments = prev.commitments;
      let commitmentsToSave: Commitment[] = [];
      let commitmentIdsToDelete: string[] = [];

      if (confirmedCommitments && confirmedCommitments.length > 0) {
        const replaced = prev.commitments.filter(
          (c) =>
            c.cycleId === cycleId &&
            c.collaboratorId === collaboratorId &&
            (c.sourceReviewId === reviewId || c.progressStatus === 'propuesto_colaborador')
        );
        const withoutCurrent = prev.commitments.filter((c) => !replaced.some((r) => r.id === c.id));

        const isConfirming =
          nextStatus === 'reunion_realizada' ||
          nextStatus === 'cerrado' ||
          nextStatus === 'revisado_lider';

        commitmentsToSave = confirmedCommitments
          .filter((c) => c.description.trim().length > 0)
          .slice(0, 3)
          .map((c, idx) => {
            const old = prev.commitments.find((o) => o.id === c.id);
            const nextProgressStatus: CommitmentStatus =
              c.progressStatus && c.progressStatus !== 'propuesto_colaborador'
                ? c.progressStatus
                : old && old.progressStatus !== 'propuesto_colaborador'
                  ? old.progressStatus
                  : isConfirming
                    ? 'pendiente'
                    : 'propuesto_colaborador';

            return {
              id: c.id ?? `cmp_${cycleId}_${collaboratorId}_${idx + 1}_${Date.now()}`,
              cycleId,
              sourceReviewId: reviewId,
              sourceSelfAssessmentId: old?.sourceSelfAssessmentId,
              collaboratorId,
              mentorId,
              description: c.description.trim(),
              expectedResult: c.expectedResult?.trim() || old?.expectedResult,
              ownerRole: c.ownerRole,
              dueDate: c.dueDate,
              progressStatus: nextProgressStatus,
              progressNote:
                old?.progressNote && !old.progressNote.includes('pendiente de confirmación')
                  ? old.progressNote
                  : isConfirming
                    ? 'Confirmado junto al líder en la reunión BDC.'
                    : '',
              confirmedByLeader: isConfirming,
              createdAt: old?.createdAt ?? now,
              updatedAt: now,
            };
          });

        const keptIds = new Set(commitmentsToSave.map((c) => c.id));
        commitmentIdsToDelete = replaced.filter((r) => !keptIds.has(r.id)).map((r) => r.id);
        commitments = [...withoutCurrent, ...commitmentsToSave];
      }

      const collab = prev.users.find((u) => u.id === collaboratorId);
      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);

      let createdNotif: AppNotification | undefined;
      if (nextStatus === 'cerrado' || nextStatus === 'reunion_realizada') {
        createdNotif = {
          id: `not_close_${Date.now()}`,
          userId: collaboratorId,
          type: 'bdc_closed',
          title: `Reunión BDC registrada (${cycle?.shortLabel ?? ''})`,
          message: 'Ya podés consultar los acuerdos de la reunión y los compromisos confirmados.',
          emailSubject: `[Wohrx BDC] Acuerdos y compromisos de tu BDC (${cycle?.periodLabel ?? ''})`,
          emailPreview: `Hola ${collab?.name ?? ''}, se registraron los acuerdos y compromisos confirmados de tu conversación BDC de ${cycle?.periodLabel ?? ''}.`,
          read: false,
          createdAt: now,
          relatedCycleId: cycleId,
          relatedUserId: collaboratorId,
        };
      }

      const auditLog = makeAuditLog(
        prev.users,
        mentorId,
        'leader_review',
        reviewId,
        `status_${nextStatus}`,
        `${actor.name} registró acuerdos BDC (${nextStatus}) para ${collab?.name ?? collaboratorId} en ${cycle?.periodLabel ?? cycleId}.`,
        prevStatus,
        nextStatus
      );

      setDb({
        ...prev,
        leaderReviews,
        commitments,
        notifications: createdNotif ? [createdNotif, ...prev.notifications] : prev.notifications,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsSaveLeaderReview({
          review: updatedReview,
          commitmentsToSave,
          commitmentIdsToDelete,
          notification: createdNotif,
          auditLog,
        })
      );
    },
    [currentUserId, runPersist]
  );

  const upsertObjective: BdcContextValue['upsertObjective'] = useCallback(
    ({ id, userId, title, expectedResult, dueDate, status, agreedByLeader, leaderNote }) => {
      const prev = dbRef.current;
      const now = new Date().toISOString();
      const existingIdx = id ? prev.objectives.findIndex((o) => o.id === id) : -1;
      const objId = existingIdx >= 0 ? prev.objectives[existingIdx].id : `obj_${Date.now()}`;
      const prevObj = existingIdx >= 0 ? prev.objectives[existingIdx] : undefined;

      const mentorId =
        prev.mentorAssignments.find((m) => m.collaboratorId === userId && m.active)?.mentorId ??
        currentUserId ??
        'u_alvaro';

      const nextObj: Objective = {
        id: objId,
        userId,
        title: title.trim(),
        expectedResult: expectedResult.trim(),
        dueDate,
        status,
        proposedBy: prevObj?.proposedBy ?? currentUserId ?? userId,
        agreedByLeader: agreedByLeader ?? prevObj?.agreedByLeader ?? false,
        leaderNote: leaderNote ?? prevObj?.leaderNote,
        createdAt: prevObj?.createdAt ?? now,
        updatedAt: now,
      };

      const objectives =
        existingIdx >= 0
          ? prev.objectives.map((o, i) => (i === existingIdx ? nextObj : o))
          : [nextObj, ...prev.objectives];

      const target = prev.users.find((u) => u.id === userId);
      const actor = prev.users.find((u) => u.id === currentUserId);
      const auditLog = makeAuditLog(
        prev.users,
        currentUserId ?? userId,
        'objective',
        objId,
        existingIdx >= 0 ? 'update' : 'create',
        `${getAuditActorName(actor, currentUserId ?? userId)} actualizó objetivo "${nextObj.title}" (${status}) de ${target?.name ?? ''}.`,
        prevObj ? prevObj.status : 'Nuevo',
        status
      );

      setDb({
        ...prev,
        objectives,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() => fsUpsertObjective(nextObj, mentorId, auditLog));
    },
    [currentUserId, runPersist]
  );

  const updateCommitmentProgress: BdcContextValue['updateCommitmentProgress'] = useCallback(
    ({ commitmentId, progressStatus, progressNote }) => {
      const prev = dbRef.current;
      const now = new Date().toISOString();
      const targetCmp = prev.commitments.find((c) => c.id === commitmentId);
      const commitments = prev.commitments.map((c) =>
        c.id === commitmentId ? { ...c, progressStatus, progressNote, updatedAt: now } : c
      );

      const statusChanged = targetCmp ? targetCmp.progressStatus !== progressStatus : true;
      let auditLog: AuditLog | undefined;
      if (statusChanged) {
        const actor = prev.users.find((u) => u.id === currentUserId);
        auditLog = makeAuditLog(
          prev.users,
          currentUserId ?? targetCmp?.collaboratorId ?? 'u_alvaro',
          'commitment',
          commitmentId,
          'progress_update',
          `${getAuditActorName(actor, currentUserId ?? '')} actualizó compromiso "${targetCmp?.description.slice(0, 40) ?? ''}" a ${progressStatus}.`,
          targetCmp?.progressStatus,
          progressStatus
        );
      }

      setDb({
        ...prev,
        commitments,
        auditLogs: auditLog ? [auditLog, ...prev.auditLogs].slice(0, 200) : prev.auditLogs,
      });

      runPersist(() =>
        fsUpdateCommitmentProgress(commitmentId, progressStatus, progressNote, now, auditLog)
      );
    },
    [currentUserId, runPersist]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
      runPersist(() => fsMarkNotificationRead(id));
    },
    [runPersist]
  );

  const markAllNotificationsRead = useCallback(
    (userId: string) => {
      const unreadIds = dbRef.current.notifications
        .filter((n) => n.userId === userId && !n.read)
        .map((n) => n.id);
      if (unreadIds.length === 0) return;

      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.userId === userId ? { ...n, read: true } : n
        ),
      }));
      runPersist(() => fsMarkAllNotificationsRead(unreadIds));
    },
    [runPersist]
  );

  const sendReminderNotification = useCallback(
    (targetUserId: string, cycleId: string) => {
      const prev = dbRef.current;
      const target = prev.users.find((u) => u.id === targetUserId);
      if (!isEvaluatedCollaborator(target)) return;
      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
      const now = new Date().toISOString();
      const notif: AppNotification = {
        id: `not_rem_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        userId: targetUserId,
        type: 'reminder',
        title: `Recordatorio BDC ${cycle?.periodLabel ?? ''}`,
        message: `Tenés pendiente completar tu autoevaluación de ${cycle?.periodLabel ?? ''}. Fecha límite: ${cycle?.dueDate ?? ''}.`,
        emailSubject: `[Wohrx BDC] Recordatorio amigable: BDC ${cycle?.periodLabel ?? ''}`,
        emailPreview: `Hola ${target?.name.split(' ')[0] ?? ''}, te recordamos completar tu autoevaluación mensual del Wohrx Global Internship Program antes del ${cycle?.dueDate ?? ''}.`,
        read: false,
        createdAt: now,
        relatedCycleId: cycleId,
      };
      setDb({
        ...prev,
        notifications: [notif, ...prev.notifications],
      });
      runPersist(() => fsCreateNotification(notif));
    },
    [runPersist]
  );

  const createUser: BdcContextValue['createUser'] = useCallback(
    ({ name, legajo, email, title, area, roles, projects, mentorId }) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? 'u_admin';
      const actor = prev.users.find((u) => u.id === actorId);

      const cleanLegajo = legajo !== undefined ? normalizeLegajo(legajo) : '';
      if (cleanLegajo && !isPrimaryAdmin(actor)) {
        return {
          ok: false,
          error: 'Solo el Administrador principal puede asignar números de legajo.',
        };
      }

      const validation = validateNewUserCreation({
        actor,
        name,
        legajo: cleanLegajo || undefined,
        email,
        area,
        roles,
        mentorId,
        existingUsers: prev.users,
      });
      if (!validation.ok) return validation;

      const now = new Date().toISOString();
      const newId = `u_${Date.now().toString(36)}`;
      const parts = name.trim().split(/\s+/);
      const initials = (
        (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')
      ).toUpperCase();
      const uniqueRoles = Array.from(new Set(roles)) as RoleId[];

      const cleanEmail = email?.trim().toLowerCase() ?? '';
      const safeEmail =
        !cleanEmail || cleanEmail.endsWith('@wohrx.com') ? '-' : cleanEmail;

      const newUser: User = {
        id: newId,
        name: name.trim(),
        ...(cleanLegajo ? { legajo: cleanLegajo } : {}),
        email: safeEmail,
        title: title.trim() || 'Integrante de equipo',
        area,
        roles: uniqueRoles,
        projects,
        active: true,
        avatarInitials: initials || 'WX',
      };

      const newAssignment = {
        id: `ma_${Date.now()}`,
        collaboratorId: newId,
        mentorId,
        assignedAt: now.slice(0, 10),
        active: true,
      };

      const openCycles = prev.reviewCycles.filter((c) => c.status === 'abierto');
      const generatedReviews: LeaderReview[] = openCycles.map((cyc) => ({
        id: `lr_${cyc.id}_${newId}`,
        cycleId: cyc.id,
        collaboratorId: newId,
        mentorId,
        dimensionRatings: {},
        generalFeedback: '',
        meetingNotes: '',
        improvementPlan: [],
        bdcStatus: 'abierto',
        updatedAt: now,
      }));

      const mentor = prev.users.find((u) => u.id === mentorId);
      const nextUsers = [...prev.users, newUser];
      const actorName = getAuditActorName(nextUsers.find((u) => u.id === actorId), actorId);
      const grantedAdmin = uniqueRoles.includes('admin');
      const auditAction = grantedAdmin ? 'grant_admin' : 'create_user';
      const auditSummary = grantedAdmin
        ? `${actorName} creó a ${newUser.name} en ${area} y le asignó permisos de Admin delegado (${formatUserFunctions(newUser)}).`
        : `${actorName} creó a ${newUser.name} en ${area} (${formatUserFunctions(newUser)}), líder asignado: ${mentor?.name ?? mentorId}.`;

      const auditLog = makeAuditLog(
        nextUsers,
        actorId,
        'user',
        newId,
        auditAction,
        auditSummary,
        'Sin cuenta',
        `${newUser.name} · ${formatUserFunctions(newUser)} · Líder: ${mentor?.name ?? mentorId}`
      );

      setDb({
        ...prev,
        users: nextUsers,
        mentorAssignments: [...prev.mentorAssignments, newAssignment],
        leaderReviews: [...prev.leaderReviews, ...generatedReviews],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsCreateUser({
          user: newUser,
          mentorAssignment: newAssignment,
          generatedReviews,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const updateUserAccess: BdcContextValue['updateUserAccess'] = useCallback(
    ({ userId, name, legajo, title, email, roles, area, projects, mentorId, active }) => {
      const prev = dbRef.current;
      const target = prev.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Usuario no encontrado.' };

      const actor = prev.users.find((u) => u.id === currentUserId);
      const nextName = name !== undefined ? name.trim() : target.name;
      if (!nextName) {
        return { ok: false, error: 'El nombre del colaborador no puede estar vacío.' };
      }
      if (nextName.length > 120) {
        return { ok: false, error: 'El nombre no puede superar los 120 caracteres.' };
      }

      let nextLegajo = target.legajo;
      if (legajo !== undefined) {
        const cleanedLegajo = normalizeLegajo(legajo);
        const prevLegajo = normalizeLegajo(target.legajo ?? '');
        if (cleanedLegajo !== prevLegajo) {
          if (!isPrimaryAdmin(actor)) {
            return {
              ok: false,
              error: 'Solo el Administrador principal puede crear o editar números de legajo.',
            };
          }
          if (cleanedLegajo) {
            const legValidation = validateUserLegajoUniqueness({
              legajo: cleanedLegajo,
              existingUsers: prev.users,
              ignoreUserId: userId,
            });
            if (!legValidation.ok) return legValidation;
            nextLegajo = cleanedLegajo;
          } else {
            nextLegajo = undefined;
          }
        }
      }

      const nextTitle = title !== undefined ? title.trim() : target.title;
      if (nextTitle.length > 120) {
        return { ok: false, error: 'El cargo o puesto no puede superar los 120 caracteres.' };
      }

      const rawEmail = email !== undefined ? email.trim().toLowerCase() : target.email;
      const normalizedEmail =
        !rawEmail || rawEmail.endsWith('@wohrx.com') ? '-' : rawEmail;
      if (normalizedEmail.length > 200) {
        return { ok: false, error: 'El correo no puede superar los 200 caracteres.' };
      }
      if (
        normalizedEmail !== '-' &&
        normalizedEmail !== target.email.toLowerCase() &&
        prev.users.some(
          (u) => u.active && u.id !== userId && u.email.toLowerCase() === normalizedEmail
        )
      ) {
        return {
          ok: false,
          error: `El correo ${normalizedEmail} ya está asignado a otra cuenta activa de Wohrx BDC.`,
        };
      }

      const cleanedProjects = projects.map((p) => p.trim()).filter(Boolean);
      if (cleanedProjects.length > 15) {
        return { ok: false, error: 'Podés asignar como máximo 15 proyectos por colaborador.' };
      }

      const validation = validateRoleChange({
        actor,
        targetUser: target,
        nextRoles: roles,
        mentorAssignments: prev.mentorAssignments,
        nextMentorId: mentorId,
        allUsers: prev.users,
      });
      if (!validation.ok) return validation;

      if (!active && target.roles.includes('leader')) {
        const directReports = prev.mentorAssignments.filter(
          (m) => m.active && m.mentorId === target.id
        );
        if (directReports.length > 0) {
          return {
            ok: false,
            error: `Bloqueado: no se puede desactivar a ${target.name} porque tiene ${directReports.length} colaborador(es) asignado(s). Reasignálos antes.`,
          };
        }
      }

      const uniqueRoles = Array.from(new Set(roles)) as RoleId[];
      const nextArea = target.allowLeaderOnly ? null : area;
      const nameParts = nextName.split(/\s+/);
      const nextInitials =
        name !== undefined
          ? (
              (nameParts[0]?.[0] ?? '') + (nameParts[1]?.[0] ?? nameParts[0]?.[1] ?? '')
            )
              .toUpperCase()
              .slice(0, 4) || target.avatarInitials
          : target.avatarInitials;

      const updatedTarget: User = {
        ...target,
        name: nextName,
        ...(nextLegajo ? { legajo: nextLegajo } : {}),
        title: nextTitle || 'Integrante de equipo',
        email: normalizedEmail,
        roles: uniqueRoles,
        area: nextArea,
        projects: cleanedProjects,
        avatarInitials: nextInitials,
        active,
      };
      if (!nextLegajo) {
        delete updatedTarget.legajo;
      }

      // Si se especificó un cambio de líder directo, validarlo y prepararlo en la misma operación
      let nextMentorAssignments = prev.mentorAssignments;
      let nextLeaderReviews = prev.leaderReviews;
      let deactivatedAssignmentIds: string[] | undefined;
      let createdAssignment: MentorAssignment | undefined;
      let updatedReviews: LeaderReview[] | undefined;

      const currentAssignment = prev.mentorAssignments.find(
        (m) => m.collaboratorId === userId && m.active
      );
      const shouldUpdateMentor =
        mentorId !== undefined &&
        !target.allowLeaderOnly &&
        uniqueRoles.includes('collaborator') &&
        currentAssignment?.mentorId !== mentorId;

      if (shouldUpdateMentor) {
        const mentorUser = prev.users.find((u) => u.id === mentorId);
        const mentorCheck = validateMentorAssignment({
          collaborator: updatedTarget,
          mentor: mentorUser,
        });
        if (!mentorCheck.ok) return mentorCheck;

        const now = new Date().toISOString();
        deactivatedAssignmentIds = prev.mentorAssignments
          .filter((m) => m.collaboratorId === userId && m.active)
          .map((m) => m.id);
        const deactivated = prev.mentorAssignments.map((m) =>
          m.collaboratorId === userId ? { ...m, active: false } : m
        );
        createdAssignment = {
          id: `ma_${Date.now()}`,
          collaboratorId: userId,
          mentorId,
          assignedAt: now.slice(0, 10),
          active: true,
        };
        nextMentorAssignments = [...deactivated, createdAssignment];

        const openSet = new Set(
          prev.reviewCycles.filter((c) => c.status === 'abierto').map((c) => c.id)
        );
        const reviewChanges: LeaderReview[] = [];
        nextLeaderReviews = prev.leaderReviews.map((lr) => {
          if (lr.collaboratorId === userId && openSet.has(lr.cycleId)) {
            const next = { ...lr, mentorId, updatedAt: now };
            reviewChanges.push(next);
            return next;
          }
          return lr;
        });
        updatedReviews = reviewChanges;
      }

      const users = prev.users.map((u) => (u.id === userId ? updatedTarget : u));
      const actorId = currentUserId ?? 'u_admin';
      const actorName = getAuditActorName(users.find((u) => u.id === actorId), actorId);

      const hadAdmin = target.roles.includes('admin');
      const hasAdminNow = updatedTarget.roles.includes('admin');
      const adminGranted = !hadAdmin && hasAdminNow;
      const adminRevoked = hadAdmin && !hasAdminNow;
      const rolesChanged =
        target.roles.length !== updatedTarget.roles.length ||
        target.roles.some((r) => !updatedTarget.roles.includes(r));

      let auditAction = 'update';
      let auditSummary = `${actorName} actualizó los datos de ${updatedTarget.name}.`;
      let prevSummary = `${target.name} · ${target.title} · ${formatUserFunctions(target)} · ${target.area ?? 'Sin área'}`;
      let nextSummary = `${updatedTarget.name} · ${updatedTarget.title} · ${formatUserFunctions(updatedTarget)} · ${updatedTarget.area ?? 'Sin área'}`;

      if (adminGranted) {
        auditAction = 'grant_admin';
        auditSummary = `${actorName} asignó permisos de Admin delegado a ${updatedTarget.name}.`;
        prevSummary = `${target.name} · ${formatUserFunctions(target)}`;
        nextSummary = `${updatedTarget.name} · ${formatUserFunctions(updatedTarget)}`;
      } else if (adminRevoked) {
        auditAction = 'revoke_admin';
        auditSummary = `${actorName} quitó los permisos de Admin delegado a ${updatedTarget.name}.`;
        prevSummary = `${target.name} · ${formatUserFunctions(target)}`;
        nextSummary = `${updatedTarget.name} · ${formatUserFunctions(updatedTarget)}`;
      } else if (rolesChanged) {
        auditAction = 'update_roles_permissions';
        auditSummary = `${actorName} modificó las funciones y permisos de ${updatedTarget.name}.`;
        prevSummary = `${target.name} · ${formatUserFunctions(target)}`;
        nextSummary = `${updatedTarget.name} · ${formatUserFunctions(updatedTarget)}`;
      }

      const existingCred = (prev.userCredentials ?? []).find((c) => c.userId === userId);
      let updatedCredential: UserCredential | undefined;
      let nextUserCredentials = prev.userCredentials ?? [];
      if (existingCred && updatedTarget.legajo) {
        const nextCredLegajo = normalizeLegajoKey(updatedTarget.legajo);
        if (existingCred.legajo !== nextCredLegajo) {
          updatedCredential = {
            ...existingCred,
            legajo: nextCredLegajo,
            updatedAt: new Date().toISOString(),
            updatedBy: actorId,
          };
          nextUserCredentials = nextUserCredentials.map((c) =>
            c.userId === userId ? updatedCredential! : c
          );
        }
      }

      const auditLog = makeAuditLog(
        users,
        actorId,
        'user',
        userId,
        auditAction,
        auditSummary,
        prevSummary,
        nextSummary
      );

      setDb({
        ...prev,
        users,
        userCredentials: nextUserCredentials,
        mentorAssignments: nextMentorAssignments,
        leaderReviews: nextLeaderReviews,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsUpdateUserAccess({
          user: updatedTarget,
          updatedCredential,
          deactivatedAssignmentIds,
          nextAssignment: createdAssignment,
          updatedReviews,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const generateUserPassword: BdcContextValue['generateUserPassword'] = useCallback(
    async (userId) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? '';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!isPrimaryAdmin(actor)) {
        return {
          ok: false,
          error: 'Solo el Administrador principal puede generar o regenerar contraseñas.',
        };
      }

      const target = prev.users.find((u) => u.id === userId && u.active);
      if (!target) {
        return { ok: false, error: 'Integrante no encontrado o inactivo.' };
      }
      const existingCred = (prev.userCredentials ?? []).find((c) => c.userId === target.id);
      const accessIdentifier =
        target.legajo ||
        existingCred?.legajo ||
        (target.allowLeaderOnly ? normalizeLegajoKey(target.name) : '');
      if (!accessIdentifier) {
        return {
          ok: false,
          error: `${target.name} todavía no tiene número de legajo asignado. Asignale un legajo antes de generar su contraseña.`,
        };
      }

      const plainPassword = generateRandomPassword(10);
      const credential = await createPasswordCredentialRecord({
        userId: target.id,
        legajo: accessIdentifier,
        plainPassword,
        updatedBy: actor!.id,
      });

      const hadPrevious = Boolean(existingCred);
      const nextCredentials = hadPrevious
        ? (prev.userCredentials ?? []).map((c) => (c.userId === target.id ? credential : c))
        : [...(prev.userCredentials ?? []), credential];

      const auditLog = makeAuditLog(
        prev.users,
        actor!.id,
        'user',
        target.id,
        hadPrevious ? 'regenerate_password' : 'generate_password',
        `${getAuditActorName(actor, actor!.id)} ${
          hadPrevious ? 'regeneró' : 'generó'
        } la contraseña individual de acceso para ${target.name} (${
          target.legajo ? `legajo ${target.legajo}` : `usuario ${accessIdentifier}`
        }).`,
        hadPrevious ? 'Credencial anterior reemplazada' : 'Sin contraseña',
        `Credencial PBKDF2-SHA256 actualizada (${accessIdentifier})`
      );

      setDb({
        ...prev,
        userCredentials: nextCredentials,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() => fsSaveUserCredential({ credential, auditLog }));

      return {
        ok: true,
        password: plainPassword,
        userName: target.name,
        legajo: accessIdentifier,
      };
    },
    [currentUserId, runPersist]
  );

  const bulkImportLegajos: BdcContextValue['bulkImportLegajos'] = useCallback(
    (assignments) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? '';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!isPrimaryAdmin(actor)) {
        return {
          ok: false,
          error: 'Solo el Administrador principal puede importar o asignar legajos.',
        };
      }
      if (assignments.length === 0) {
        return { ok: false, error: 'No hay legajos seleccionados para guardar.' };
      }

      const assignedByUserId = new Map<string, string>();
      const usedKeys = new Map<string, string>();

      for (const item of assignments) {
        const cleanLegajo = normalizeLegajo(item.legajo);
        const fmt = validateLegajoFormat(cleanLegajo);
        if (!fmt.ok) return fmt;

        const targetUser = prev.users.find((u) => u.id === item.userId && u.active);
        if (!targetUser) {
          return { ok: false, error: 'Uno de los integrantes seleccionados no está activo.' };
        }
        if (targetUser.isSystemAccount) {
          return {
            ok: false,
            error: 'La cuenta Administrador principal conserva su legajo fijo "administrador".',
          };
        }
        if (assignedByUserId.has(item.userId)) {
          return {
            ok: false,
            error: `${targetUser.name} aparece asignado más de una vez en el listado a guardar.`,
          };
        }
        const key = normalizeLegajoKey(cleanLegajo);
        const dupUserId = usedKeys.get(key);
        if (dupUserId) {
          return {
            ok: false,
            error: `El legajo ${cleanLegajo} está duplicado dentro del listado a importar.`,
          };
        }
        assignedByUserId.set(item.userId, cleanLegajo);
        usedKeys.set(key, item.userId);
      }

      // Verificar colisiones con usuarios activos que NO están siendo sobrescritos en este lote
      for (const u of prev.users) {
        if (!u.active || assignedByUserId.has(u.id) || !u.legajo) continue;
        const key = normalizeLegajoKey(u.legajo);
        if (usedKeys.has(key)) {
          const conflictingTargetId = usedKeys.get(key)!;
          const targetName =
            prev.users.find((x) => x.id === conflictingTargetId)?.name ?? conflictingTargetId;
          return {
            ok: false,
            error: `Conflicto: el legajo ${u.legajo} ya pertenece a ${u.name} (no podés asignarlo a ${targetName}).`,
          };
        }
      }

      const now = new Date().toISOString();
      const updatedUsers: User[] = [];
      const nextUsers = prev.users.map((u) => {
        const nextLeg = assignedByUserId.get(u.id);
        if (!nextLeg || normalizeLegajo(u.legajo ?? '') === nextLeg) return u;
        const updated: User = { ...u, legajo: nextLeg };
        updatedUsers.push(updated);
        return updated;
      });

      if (updatedUsers.length === 0) {
        return {
          ok: false,
          error: 'Todos los integrantes seleccionados ya tienen exactamente esos mismos legajos asignados.',
        };
      }

      const updatedCredentials: UserCredential[] = [];
      const updatedUserIds = new Set(updatedUsers.map((u) => u.id));
      const nextCredentials = (prev.userCredentials ?? []).map((cred) => {
        if (!updatedUserIds.has(cred.userId)) return cred;
        const nextLeg = assignedByUserId.get(cred.userId)!;
        const synced: UserCredential = {
          ...cred,
          legajo: normalizeLegajoKey(nextLeg),
          updatedAt: now,
          updatedBy: actor!.id,
        };
        updatedCredentials.push(synced);
        return synced;
      });

      const previewSummary = updatedUsers
        .slice(0, 6)
        .map((u) => `${u.name}: ${u.legajo}`)
        .join(', ');
      const extraCount = updatedUsers.length > 6 ? ` (+${updatedUsers.length - 6} más)` : '';

      const auditLog = makeAuditLog(
        nextUsers,
        actor!.id,
        'user',
        'bulk_legajos',
        'bulk_import_legajos',
        `${getAuditActorName(actor, actor!.id)} actualizó ${updatedUsers.length} legajo(s) desde la carga de legajos.`,
        undefined,
        `${previewSummary}${extraCount}`.slice(0, 480)
      );

      setDb({
        ...prev,
        users: nextUsers,
        userCredentials: nextCredentials,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsBulkUpdateLegajos({
          updatedUsers,
          updatedCredentials,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const deleteUser: BdcContextValue['deleteUser'] = useCallback(
    (userId) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? 'u_admin';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!canDeleteCollaborators(actor)) {
        return {
          ok: false,
          error: 'Solo el Administrador principal puede borrar colaboradores.',
        };
      }

      const target = prev.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Colaborador no encontrado.' };
      if (target.isSystemAccount) {
        return {
          ok: false,
          error: 'No se puede eliminar la cuenta de sistema Administrador principal.',
        };
      }
      if (!target.active) {
        return { ok: false, error: `${target.name} ya fue eliminado anteriormente.` };
      }

      const activeReports = prev.mentorAssignments.filter(
        (m) =>
          m.active &&
          m.mentorId === target.id &&
          m.collaboratorId !== target.id &&
          prev.users.some((u) => u.id === m.collaboratorId && u.active)
      );
      if (activeReports.length > 0) {
        const names = activeReports
          .map((m) => prev.users.find((u) => u.id === m.collaboratorId)?.name)
          .filter(Boolean)
          .join(', ');
        return {
          ok: false,
          error: `No se puede borrar a ${target.name} porque lidera actualmente a ${activeReports.length} persona(s) (${names}). Reasigná su equipo antes.`,
        };
      }

      const deactivatedUser: User = { ...target, active: false };
      const deactivatedAssignmentIds = prev.mentorAssignments
        .filter((m) => m.active && m.collaboratorId === userId)
        .map((m) => m.id);
      const nextAssignments = prev.mentorAssignments.map((m) =>
        m.collaboratorId === userId ? { ...m, active: false } : m
      );
      const nextUsers = prev.users.map((u) => (u.id === userId ? deactivatedUser : u));

      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'user',
        userId,
        'delete_user',
        `${getAuditActorName(actor, actorId)} eliminó a ${target.name} (${target.title || 'Sin cargo'}).`,
        `${target.name} · ${target.area ?? 'Sin área'}`,
        'Eliminado'
      );

      setDb({
        ...prev,
        users: nextUsers,
        mentorAssignments: nextAssignments,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsDeactivateUser({
          user: deactivatedUser,
          deactivatedAssignmentIds,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const assignMentor: BdcContextValue['assignMentor'] = useCallback(
    (collaboratorId, mentorId) => {
      const prev = dbRef.current;
      const collaborator = prev.users.find((u) => u.id === collaboratorId);
      const mentor = prev.users.find((u) => u.id === mentorId);
      const validation = validateMentorAssignment({ collaborator, mentor });
      if (!validation.ok) return validation;

      const prevAssignment = prev.mentorAssignments.find(
        (m) => m.collaboratorId === collaboratorId && m.active
      );
      if (prevAssignment?.mentorId === mentorId) return { ok: true };

      const now = new Date().toISOString();
      const prevMentor = prev.users.find((u) => u.id === prevAssignment?.mentorId);
      const deactivatedIds = prev.mentorAssignments
        .filter((m) => m.collaboratorId === collaboratorId && m.active)
        .map((m) => m.id);
      const deactivated = prev.mentorAssignments.map((m) =>
        m.collaboratorId === collaboratorId ? { ...m, active: false } : m
      );
      const nextAssignment = {
        id: `ma_${Date.now()}`,
        collaboratorId,
        mentorId,
        assignedAt: now.slice(0, 10),
        active: true,
      };

      const openSet = new Set(
        prev.reviewCycles.filter((c) => c.status === 'abierto').map((c) => c.id)
      );
      const updatedReviews: LeaderReview[] = [];
      const leaderReviews = prev.leaderReviews.map((lr) => {
        if (lr.collaboratorId === collaboratorId && openSet.has(lr.cycleId)) {
          const next = { ...lr, mentorId, updatedAt: now };
          updatedReviews.push(next);
          return next;
        }
        return lr;
      });

      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'mentor_assignment',
        nextAssignment.id,
        'reassign_mentor',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} cambió el líder de ${collaborator?.name ?? collaboratorId} de ${prevMentor?.name ?? 'Sin líder'} a ${mentor?.name ?? mentorId}.`,
        prevMentor?.name ?? 'Sin líder',
        mentor?.name ?? mentorId
      );

      setDb({
        ...prev,
        mentorAssignments: [...deactivated, nextAssignment],
        leaderReviews,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsAssignMentor({
          deactivatedIds,
          nextAssignment,
          updatedReviews,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const createFormTemplateVersion: BdcContextValue['createFormTemplateVersion'] = useCallback(
    ({ title, sections, questions, changeSummary }) => {
      const prev = dbRef.current;
      const currentAutoTemplates = prev.formTemplates.filter((t) => t.type === 'autoevaluacion');
      const maxNum = currentAutoTemplates.reduce((acc, t) => Math.max(acc, t.versionNumber), 0);
      const nextNum = maxNum + 1;
      const minorVersion = nextNum - 1;
      const nextVersionLabel = `1.${minorVersion}`;
      const now = new Date().toISOString();
      const actorId = currentUserId ?? 'u_admin';

      const sanitizedQuestions: TemplateQuestion[] = questions.map((q) => ({
        ...q,
        countsForPerformance:
          q.dimension === 'Bienestar' ||
          q.dimension === 'Satisfacción' ||
          q.dimension === 'Narrativa' ||
          q.dimension === 'Plan' ||
          q.type !== 'escala'
            ? false
            : q.countsForPerformance,
      }));

      const newTpl: FormTemplate = {
        id: `tpl_bdc_v${nextVersionLabel.replace('.', '_')}_${Date.now().toString(36).slice(-3)}`,
        type: 'autoevaluacion',
        version: nextVersionLabel,
        versionNumber: nextNum,
        title: title.trim() || `BDC mensual v${nextVersionLabel}`,
        active: true,
        effectiveFrom: now.slice(0, 10),
        createdAt: now,
        createdBy: actorId,
        sections,
        questions: sanitizedQuestions,
      };

      const prevActive = prev.formTemplates.find((t) => t.active && t.type === 'autoevaluacion');
      const deactivatedTemplateIds = prev.formTemplates
        .filter((t) => t.type === 'autoevaluacion' && t.active)
        .map((t) => t.id);
      const updatedTemplates = prev.formTemplates.map((t) =>
        t.type === 'autoevaluacion' ? { ...t, active: false } : t
      );
      const activeCount = sanitizedQuestions.filter((q) => q.active).length;

      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'form_template',
        newTpl.id,
        'create_version',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} publicó la plantilla v${nextVersionLabel} (${activeCount} preguntas activas) sin alterar períodos históricos.${changeSummary ? ` ${changeSummary}` : ''}`,
        prevActive ? `v${prevActive.version}` : 'v1.0',
        `v${nextVersionLabel} (${newTpl.title})`
      );

      setDb({
        ...prev,
        formTemplates: [...updatedTemplates, newTpl],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsPublishFormTemplateVersion({
          deactivatedTemplateIds,
          newTemplate: newTpl,
          auditLog,
        })
      );

      return newTpl;
    },
    [currentUserId, runPersist]
  );

  const updateScale: BdcContextValue['updateScale'] = useCallback(
    (scale) => {
      const prev = dbRef.current;
      const exists = prev.scales.some((s) => s.id === scale.id);
      const prevScale = prev.scales.find((s) => s.id === scale.id);
      const scales = exists
        ? prev.scales.map((s) => (s.id === scale.id ? scale : s))
        : [...prev.scales, scale];
      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'scale',
        scale.id,
        exists ? 'update_scale' : 'create_scale',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} ${exists ? 'actualizó' : 'creó'} la escala ${scale.id} (${scale.name}).`,
        prevScale ? prevScale.name : 'Nueva escala',
        `${scale.id} · ${scale.name}`
      );
      setDb({
        ...prev,
        scales,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });
      runPersist(() => fsUpdateScale(scale, auditLog));
    },
    [currentUserId, runPersist]
  );

  const createReviewCycle: BdcContextValue['createReviewCycle'] = useCallback(
    ({ periodLabel, shortLabel, month, year, quarter, dueDate, formTemplateId }) => {
      const prev = dbRef.current;
      const tpl =
        prev.formTemplates.find((t) => t.id === formTemplateId) ??
        prev.formTemplates.find((t) => t.active) ??
        prev.formTemplates[0];
      const newCycle: ReviewCycle = {
        id: `cyc_${year}_${String(month).padStart(2, '0')}_${Date.now().toString(36).slice(-3)}`,
        periodLabel: periodLabel.trim(),
        shortLabel: shortLabel.trim(),
        month,
        year,
        quarter: quarter.trim(),
        status: 'abierto',
        dueDate,
        formTemplateId: tpl.id,
        formVersion: tpl.version,
      };

      const now = new Date().toISOString();
      const collaborators = prev.users.filter((u) => isEvaluatedCollaborator(u));
      const generatedReviews: LeaderReview[] = [];

      for (const col of collaborators) {
        const mentorId = prev.mentorAssignments.find(
          (m) => m.collaboratorId === col.id && m.active
        )?.mentorId;
        if (!mentorId) continue;
        generatedReviews.push({
          id: `lr_${newCycle.id}_${col.id}`,
          cycleId: newCycle.id,
          collaboratorId: col.id,
          mentorId,
          dimensionRatings: {},
          generalFeedback: '',
          meetingNotes: '',
          improvementPlan: [],
          bdcStatus: 'abierto',
          updatedAt: now,
        });
      }

      const newNotifications: AppNotification[] = collaborators.map((u) => ({
        id: `not_cyc_${u.id}_${Date.now()}`,
        userId: u.id,
        type: 'reminder',
        title: `Nuevo período BDC abierto: ${newCycle.periodLabel}`,
        message: `Ya podés completar tu autoevaluación (v${tpl.version}) antes del ${dueDate}.`,
        emailSubject: `[Wohrx BDC] Se habilitó el período ${newCycle.periodLabel}`,
        emailPreview: `Hola ${u.name.split(' ')[0]}, ya está abierto el ciclo ${newCycle.periodLabel} del Wohrx Global Internship Program.`,
        read: false,
        createdAt: now,
        relatedCycleId: newCycle.id,
      }));

      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'review_cycle',
        newCycle.id,
        'create_cycle',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} abrió el período ${newCycle.periodLabel} congelando la plantilla v${tpl.version} y generó ${generatedReviews.length} evaluaciones.`,
        'Sin ciclo',
        `${newCycle.periodLabel} · v${tpl.version} · ${generatedReviews.length} evaluaciones`
      );

      setDb({
        ...prev,
        reviewCycles: [...prev.reviewCycles, newCycle],
        leaderReviews: [...prev.leaderReviews, ...generatedReviews],
        notifications: [...newNotifications, ...prev.notifications],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsCreateReviewCycle({
          cycle: newCycle,
          generatedReviews,
          notifications: newNotifications,
          auditLog,
        })
      );
    },
    [currentUserId, runPersist]
  );

  const generateEvaluationsForCycle: BdcContextValue['generateEvaluationsForCycle'] = useCallback(
    (cycleId: string) => {
      const prev = dbRef.current;
      const collaborators = prev.users.filter((u) => isEvaluatedCollaborator(u));
      const existingSet = new Set(
        prev.leaderReviews.filter((lr) => lr.cycleId === cycleId).map((lr) => lr.collaboratorId)
      );
      const now = new Date().toISOString();
      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);

      const toCreate: LeaderReview[] = [];
      for (const col of collaborators) {
        if (existingSet.has(col.id)) continue;
        const mentorId = prev.mentorAssignments.find(
          (m) => m.collaboratorId === col.id && m.active
        )?.mentorId;
        if (!mentorId) continue;
        toCreate.push({
          id: `lr_${cycleId}_${col.id}`,
          cycleId,
          collaboratorId: col.id,
          mentorId,
          dimensionRatings: {},
          generalFeedback: '',
          meetingNotes: '',
          improvementPlan: [],
          bdcStatus: 'abierto',
          updatedAt: now,
        });
      }

      if (toCreate.length === 0) return 0;

      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'review_cycle',
        cycleId,
        'generate_evaluations',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} generó ${toCreate.length} evaluación(es) pendiente(s) para ${cycle?.periodLabel ?? cycleId}.`,
        `${existingSet.size} evaluaciones`,
        `${existingSet.size + toCreate.length} evaluaciones`
      );

      setDb({
        ...prev,
        leaderReviews: [...prev.leaderReviews, ...toCreate],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsGenerateCycleEvaluations({
          generatedReviews: toCreate,
          auditLog,
        })
      );

      return toCreate.length;
    },
    [currentUserId, runPersist]
  );

  const toggleCycleStatus = useCallback(
    (cycleId: string) => {
      const prev = dbRef.current;
      const target = prev.reviewCycles.find((c) => c.id === cycleId);
      if (!target) return;
      const nextStatus: 'abierto' | 'cerrado' =
        target.status === 'abierto' ? 'cerrado' : 'abierto';
      const reviewCycles = prev.reviewCycles.map((c) =>
        c.id === cycleId ? { ...c, status: nextStatus } : c
      );
      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'review_cycle',
        cycleId,
        `cycle_${nextStatus}`,
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} cambió el ciclo ${target.periodLabel} de ${target.status} a ${nextStatus}.`,
        target.status,
        nextStatus
      );
      setDb({
        ...prev,
        reviewCycles,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });
      runPersist(() =>
        fsUpdateReviewCycle({ cycleId, updates: { status: nextStatus }, auditLog })
      );
    },
    [currentUserId, runPersist]
  );

  const updateCycleDueDate = useCallback(
    (cycleId: string, dueDate: string) => {
      if (!dueDate) return;
      const prev = dbRef.current;
      const target = prev.reviewCycles.find((c) => c.id === cycleId);
      if (!target || target.dueDate === dueDate) return;
      const reviewCycles = prev.reviewCycles.map((c) =>
        c.id === cycleId ? { ...c, dueDate } : c
      );
      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'review_cycle',
        cycleId,
        'update_due_date',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} ajustó la fecha límite de ${target.periodLabel} de ${target.dueDate} a ${dueDate}.`,
        target.dueDate,
        dueDate
      );
      setDb({
        ...prev,
        reviewCycles,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });
      runPersist(() =>
        fsUpdateReviewCycle({ cycleId, updates: { dueDate }, auditLog })
      );
    },
    [currentUserId, runPersist]
  );

  const generateHrReportForAdmin: BdcContextValue['generateHrReportForAdmin'] = useCallback(
    (partialPayload) => {
      const prev = dbRef.current;
      const author = prev.users.find((u) => u.id === currentUserId);
      if (!author || !hasHrPermissions(author)) {
        return {
          ok: false,
          error: 'Solo integrantes de RRHH y Operaciones pueden generar reportes para Administración.',
        };
      }

      const now = new Date().toISOString();
      const adminUser = prev.users.find((u) => u.isSystemAccount) ?? { id: 'u_admin' };
      const scopeLabel =
        partialPayload.scope === 'quarterly' ? 'Consolidado trimestral' : 'Reporte mensual';

      const fullPayload: HrReportPayload = {
        ...partialPayload,
        generatedBy: author.name,
        generatedAt: now,
      };

      const reportId = `hrrep_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const reportNotification: AppNotification = {
        id: reportId,
        userId: adminUser.id,
        type: 'hr_report',
        title: `${scopeLabel} · ${partialPayload.periodLabel}`,
        message:
          partialPayload.executiveNote.trim() ||
          `${author.name} generó el reporte agregado de ${partialPayload.periodLabel} (${partialPayload.overallParticipation}% participación).`,
        emailSubject: `${author.name} · ${scopeLabel}`,
        emailPreview: JSON.stringify(fullPayload),
        read: false,
        createdAt: now,
        relatedCycleId: partialPayload.cycleId,
        relatedUserId: author.id,
      };

      const auditLog = makeAuditLog(
        prev.users,
        author.id,
        'hr_report',
        reportId,
        'generate_hr_report',
        `${author.name} generó y envió a Administración el ${scopeLabel.toLowerCase()} de ${partialPayload.periodLabel}.`,
        undefined,
        `${partialPayload.overallParticipation}% participación · ${partialPayload.bdcWithCommitmentsRate}% BDC c/ acuerdos`
      );

      setDb({
        ...prev,
        notifications: [reportNotification, ...prev.notifications],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() => fsCreateHrReport({ reportNotification, auditLog }));
      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const updateCycleConfig: BdcContextValue['updateCycleConfig'] = useCallback(
    ({ cycleId, periodLabel, shortLabel, quarter, dueDate }) => {
      const prev = dbRef.current;
      const target = prev.reviewCycles.find((c) => c.id === cycleId);
      if (!target) return { ok: false, error: 'Ciclo no encontrado.' };

      const cleanLabel = periodLabel.trim();
      const cleanShort = shortLabel.trim();
      const cleanQuarter = quarter.trim();
      if (!cleanLabel || !cleanShort || !dueDate) {
        return {
          ok: false,
          error: 'Completá nombre del período, etiqueta corta y fecha límite.',
        };
      }

      const nextCycle: ReviewCycle = {
        ...target,
        periodLabel: cleanLabel,
        shortLabel: cleanShort,
        quarter: cleanQuarter || target.quarter,
        dueDate,
      };
      const reviewCycles = prev.reviewCycles.map((c) => (c.id === cycleId ? nextCycle : c));
      const actorId = currentUserId ?? 'u_admin';
      const auditLog = makeAuditLog(
        prev.users,
        actorId,
        'review_cycle',
        cycleId,
        'update_cycle_config',
        `${getAuditActorName(prev.users.find((u) => u.id === actorId), actorId)} actualizó configuración del ciclo ${cleanLabel} (límite ${dueDate}).`.slice(0, 950),
        `${target.periodLabel} (${target.shortLabel}) · ${target.quarter} · ${target.dueDate}`,
        `${cleanLabel} (${cleanShort}) · ${nextCycle.quarter} · ${dueDate}`
      );

      setDb({
        ...prev,
        reviewCycles,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsUpdateReviewCycle({
          cycleId,
          updates: {
            periodLabel: cleanLabel,
            shortLabel: cleanShort,
            quarter: nextCycle.quarter,
            dueDate,
          },
          auditLog,
        })
      );
      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const reopenEvaluationByHr: BdcContextValue['reopenEvaluationByHr'] = useCallback(
    ({ cycleId, collaboratorId, target, reason }) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? '';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!actor || !hasHrPermissions(actor)) {
        return {
          ok: false,
          error: 'Solo integrantes de RRHH y Operaciones pueden reabrir evaluaciones.',
        };
      }
      const cleanReason = reason.trim();
      if (cleanReason.length < 5) {
        return {
          ok: false,
          error: 'Ingresá un motivo detallado (al menos 5 caracteres) para dejar constancia en auditoría.',
        };
      }

      const collab = prev.users.find((u) => u.id === collaboratorId);
      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
      if (!collab || !cycle) {
        return { ok: false, error: 'Colaborador o ciclo no encontrado.' };
      }

      const now = new Date().toISOString();
      const mentorId =
        prev.mentorAssignments.find((m) => m.collaboratorId === collaboratorId && m.active)
          ?.mentorId ?? 'u_alvaro';

      const existingSaIdx = prev.selfAssessments.findIndex(
        (s) => s.cycleId === cycleId && s.userId === collaboratorId
      );
      const existingSa = existingSaIdx >= 0 ? prev.selfAssessments[existingSaIdx] : undefined;

      const existingLrIdx = prev.leaderReviews.findIndex(
        (r) => r.cycleId === cycleId && r.collaboratorId === collaboratorId
      );
      const existingLr = existingLrIdx >= 0 ? prev.leaderReviews[existingLrIdx] : undefined;

      let nextSa: SelfAssessment | undefined;
      let nextLr: LeaderReview | undefined;
      const notifications: AppNotification[] = [];

      const reopenSa = target === 'self_assessment' || target === 'both';
      const reopenLr = target === 'leader_review' || target === 'both';

      if (reopenSa && existingSa) {
        nextSa = {
          ...existingSa,
          status: 'borrador',
          updatedAt: now,
        };
      }

      const prevLrStatus = existingLr?.bdcStatus ?? (existingSa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
      const nextLrStatus: BdcStatus = reopenSa
        ? 'abierto'
        : existingSa?.status === 'enviada'
          ? 'autoevaluacion_enviada'
          : 'abierto';

      if (existingLr) {
        nextLr = {
          ...existingLr,
          bdcStatus: nextLrStatus,
          closedAt: undefined,
          updatedAt: now,
        };
      } else if (reopenLr || reopenSa) {
        nextLr = {
          id: `lr_${cycleId}_${collaboratorId}`,
          cycleId,
          collaboratorId,
          mentorId,
          dimensionRatings: {},
          generalFeedback: '',
          meetingNotes: '',
          improvementPlan: [],
          bdcStatus: nextLrStatus,
          updatedAt: now,
        };
      }

      if (reopenSa) {
        notifications.push({
          id: `not_hr_reopen_sa_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          userId: collaboratorId,
          type: 'reminder',
          title: `RR. HH. reabrió tu autoevaluación (${cycle.shortLabel})`,
          message: `Motivo: ${cleanReason}. Podés volver a editar y reenviar tu autoevaluación.`,
          emailSubject: `[Wohrx BDC] Autoevaluación reabierta: ${cycle.periodLabel}`,
          emailPreview: `Hola ${collab.name.split(' ')[0]}, RR. HH. reabrió tu autoevaluación de ${cycle.periodLabel}. Motivo: ${cleanReason}.`,
          read: false,
          createdAt: now,
          relatedCycleId: cycleId,
          relatedUserId: actor.id,
        });
      }

      if (reopenLr) {
        notifications.push({
          id: `not_hr_reopen_lr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          userId: mentorId,
          type: 'review_ready',
          title: `RR. HH. reabrió la evaluación de ${collab.name} (${cycle.shortLabel})`,
          message: `Motivo: ${cleanReason}. La instancia quedó habilitada nuevamente para revisión del supervisor.`,
          emailSubject: `[Wohrx BDC] Evaluación reabierta: ${collab.name}`,
          emailPreview: `RR. HH. reabrió la revisión de ${collab.name} en ${cycle.periodLabel}. Motivo: ${cleanReason}.`,
          read: false,
          createdAt: now,
          relatedCycleId: cycleId,
          relatedUserId: collaboratorId,
        });
      }

      const targetLabel =
        target === 'both'
          ? 'Autoevaluación + Revisión del supervisor'
          : target === 'self_assessment'
            ? 'Autoevaluación'
            : 'Revisión del supervisor';

      const prevDesc = `Auto: ${existingSa?.status ?? 'abierto'} · BDC: ${prevLrStatus}`;
      const nextDesc = `Auto: ${nextSa?.status ?? existingSa?.status ?? 'abierto'} · BDC: ${nextLrStatus}`;
      const summary = `${actor.name} reabrió (${targetLabel}) de ${collab.name} en ${cycle.periodLabel}. Motivo: ${cleanReason}`.slice(
        0,
        950
      );

      const auditLog = makeAuditLog(
        prev.users,
        actor.id,
        reopenSa ? 'self_assessment' : 'leader_review',
        reopenSa && existingSa ? existingSa.id : (nextLr?.id ?? `lr_${cycleId}_${collaboratorId}`),
        'hr_reopen_evaluation',
        summary,
        prevDesc.slice(0, 400),
        nextDesc.slice(0, 400)
      );

      const selfAssessments = nextSa
        ? prev.selfAssessments.map((s, i) => (i === existingSaIdx ? nextSa! : s))
        : prev.selfAssessments;
      const leaderReviews = nextLr
        ? existingLrIdx >= 0
          ? prev.leaderReviews.map((r, i) => (i === existingLrIdx ? nextLr! : r))
          : [...prev.leaderReviews, nextLr]
        : prev.leaderReviews;

      setDb({
        ...prev,
        selfAssessments,
        leaderReviews,
        notifications: [...notifications, ...prev.notifications],
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsHrUpdateEvaluation({
          assessment: nextSa,
          mentorId,
          leaderReview: nextLr,
          notifications,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const correctEvaluationByHr: BdcContextValue['correctEvaluationByHr'] = useCallback(
    ({
      cycleId,
      collaboratorId,
      scaleAnswers,
      textAnswers,
      exampleAnswers,
      generalFeedback,
      meetingNotes,
      meetingDate,
      improvementPlan,
      reason,
    }) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? '';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!actor || !hasHrPermissions(actor)) {
        return {
          ok: false,
          error: 'Solo integrantes de RRHH y Operaciones pueden corregir evaluaciones.',
        };
      }
      const cleanReason = reason.trim();
      if (cleanReason.length < 5) {
        return {
          ok: false,
          error: 'El motivo de la corrección es obligatorio (mínimo 5 caracteres) para registrar el historial.',
        };
      }

      const collab = prev.users.find((u) => u.id === collaboratorId);
      const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
      if (!collab || !cycle) {
        return { ok: false, error: 'Colaborador o ciclo no encontrado.' };
      }

      const tpl =
        prev.formTemplates.find((t) => t.id === cycle.formTemplateId) ??
        prev.formTemplates.find((t) => t.active) ??
        prev.formTemplates[0];
      const mentorId =
        prev.mentorAssignments.find((m) => m.collaboratorId === collaboratorId && m.active)
          ?.mentorId ?? 'u_alvaro';
      const now = new Date().toISOString();

      const existingSaIdx = prev.selfAssessments.findIndex(
        (s) => s.cycleId === cycleId && s.userId === collaboratorId
      );
      const existingSa = existingSaIdx >= 0 ? prev.selfAssessments[existingSaIdx] : undefined;
      const existingLrIdx = prev.leaderReviews.findIndex(
        (r) => r.cycleId === cycleId && r.collaboratorId === collaboratorId
      );
      const existingLr = existingLrIdx >= 0 ? prev.leaderReviews[existingLrIdx] : undefined;

      const prevChunks: string[] = [];
      const nextChunks: string[] = [];
      let nextSa: SelfAssessment | undefined;
      let nextLr: LeaderReview | undefined;
      let editedSelf = false;
      let editedLeader = false;

      if (existingSa && (scaleAnswers || textAnswers || exampleAnswers)) {
        const mergedScales = scaleAnswers ?? existingSa.scaleAnswers;
        const mergedTexts = textAnswers ?? existingSa.textAnswers;
        const mergedExamples = exampleAnswers ?? existingSa.exampleAnswers;

        for (const q of tpl.questions) {
          if (q.dimension === 'Bienestar') continue;
          if (scaleAnswers && existingSa.scaleAnswers[q.id] !== mergedScales[q.id]) {
            editedSelf = true;
            prevChunks.push(`${q.id}: ${existingSa.scaleAnswers[q.id] ?? '—'}`);
            nextChunks.push(`${q.id}: ${mergedScales[q.id] ?? '—'}`);
          }
          if (
            textAnswers &&
            (existingSa.textAnswers[q.id] ?? '').trim() !== (mergedTexts[q.id] ?? '').trim()
          ) {
            editedSelf = true;
            prevChunks.push(
              `${q.id}: "${(existingSa.textAnswers[q.id] ?? '').slice(0, 45) || 'vacío'}"`
            );
            nextChunks.push(
              `${q.id}: "${(mergedTexts[q.id] ?? '').slice(0, 45) || 'vacío'}"`
            );
          }
          if (
            exampleAnswers &&
            (existingSa.exampleAnswers[q.id] ?? '').trim() !== (mergedExamples[q.id] ?? '').trim()
          ) {
            editedSelf = true;
            prevChunks.push(`${q.id}(ej): "${(existingSa.exampleAnswers[q.id] ?? '').slice(0, 35) || 'vacío'}"`);
            nextChunks.push(`${q.id}(ej): "${(mergedExamples[q.id] ?? '').slice(0, 35) || 'vacío'}"`);
          }
        }

        if (editedSelf) {
          nextSa = {
            ...existingSa,
            scaleAnswers: mergedScales,
            textAnswers: mergedTexts,
            exampleAnswers: mergedExamples,
            dimensionAverages: computeDimensionAverages(mergedScales, tpl),
            updatedAt: now,
          };
        }
      }

      if (
        generalFeedback !== undefined ||
        meetingNotes !== undefined ||
        meetingDate !== undefined ||
        improvementPlan !== undefined
      ) {
        const baseLr: LeaderReview = existingLr ?? {
          id: `lr_${cycleId}_${collaboratorId}`,
          cycleId,
          collaboratorId,
          mentorId,
          dimensionRatings: {},
          generalFeedback: '',
          meetingNotes: '',
          improvementPlan: [],
          bdcStatus: existingSa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto',
          updatedAt: now,
        };

        if (
          generalFeedback !== undefined &&
          generalFeedback.trim() !== baseLr.generalFeedback.trim()
        ) {
          editedLeader = true;
          prevChunks.push(`Devolución: "${baseLr.generalFeedback.slice(0, 50) || 'vacía'}"`);
          nextChunks.push(`Devolución: "${generalFeedback.trim().slice(0, 50) || 'vacía'}"`);
        }
        if (meetingNotes !== undefined && meetingNotes.trim() !== baseLr.meetingNotes.trim()) {
          editedLeader = true;
          prevChunks.push(`Acuerdos: "${baseLr.meetingNotes.slice(0, 50) || 'vacío'}"`);
          nextChunks.push(`Acuerdos: "${meetingNotes.trim().slice(0, 50) || 'vacío'}"`);
        }
        if (meetingDate !== undefined && meetingDate !== (baseLr.meetingDate ?? '')) {
          editedLeader = true;
          prevChunks.push(`Fecha reunión: ${baseLr.meetingDate || 'sin fecha'}`);
          nextChunks.push(`Fecha reunión: ${meetingDate || 'sin fecha'}`);
        }
        if (
          improvementPlan !== undefined &&
          JSON.stringify(improvementPlan) !== JSON.stringify(baseLr.improvementPlan)
        ) {
          editedLeader = true;
          prevChunks.push(`Plan mejora: ${baseLr.improvementPlan.length} ítem(s)`);
          nextChunks.push(`Plan mejora: ${improvementPlan.length} ítem(s)`);
        }

        if (editedLeader) {
          nextLr = {
            ...baseLr,
            generalFeedback: generalFeedback !== undefined ? generalFeedback : baseLr.generalFeedback,
            meetingNotes: meetingNotes !== undefined ? meetingNotes : baseLr.meetingNotes,
            meetingDate: meetingDate !== undefined ? meetingDate || undefined : baseLr.meetingDate,
            improvementPlan: improvementPlan !== undefined ? improvementPlan : baseLr.improvementPlan,
            updatedAt: now,
          };
        }
      }

      if (!editedSelf && !editedLeader) {
        return {
          ok: false,
          error: 'No detectamos cambios en las respuestas o comentarios para registrar.',
        };
      }

      const entityType: AuditLog['entityType'] = editedSelf ? 'self_assessment' : 'leader_review';
      const entityId =
        editedSelf && nextSa
          ? nextSa.id
          : nextLr?.id ?? `lr_${cycleId}_${collaboratorId}`;
      const action = editedSelf ? 'hr_correct_self_assessment' : 'hr_correct_leader_review';

      const prevValueStr = prevChunks.join(' | ').slice(0, 450);
      const nextValueStr = nextChunks.join(' | ').slice(0, 450);
      const summary = `${actor.name} corrigió ${
        editedSelf && editedLeader
          ? 'autoevaluación y revisión del supervisor'
          : editedSelf
            ? 'respuestas de autoevaluación'
            : 'evaluación del supervisor'
      } de ${collab.name} (${cycle.periodLabel}). Motivo: ${cleanReason}`.slice(0, 950);

      const auditLog = makeAuditLog(
        prev.users,
        actor.id,
        entityType,
        entityId,
        action,
        summary,
        prevValueStr,
        nextValueStr
      );

      const selfAssessments = nextSa
        ? prev.selfAssessments.map((s, i) => (i === existingSaIdx ? nextSa! : s))
        : prev.selfAssessments;
      const leaderReviews = nextLr
        ? existingLrIdx >= 0
          ? prev.leaderReviews.map((r, i) => (i === existingLrIdx ? nextLr! : r))
          : [...prev.leaderReviews, nextLr]
        : prev.leaderReviews;

      setDb({
        ...prev,
        selfAssessments,
        leaderReviews,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsHrUpdateEvaluation({
          assessment: nextSa,
          mentorId,
          leaderReview: nextLr,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const toggleLeaderRoleByHr: BdcContextValue['toggleLeaderRoleByHr'] = useCallback(
    (userId) => {
      const prev = dbRef.current;
      const actorId = currentUserId ?? '';
      const actor = prev.users.find((u) => u.id === actorId);
      if (!actor || (!hasHrPermissions(actor) && !actor.roles.includes('admin'))) {
        return {
          ok: false,
          error: 'No tenés permisos para habilitar o deshabilitar supervisores.',
        };
      }
      const target = prev.users.find((u) => u.id === userId);
      if (!target || target.isSystemAccount || !target.active) {
        return { ok: false, error: 'Integrante no disponible.' };
      }
      if (target.allowLeaderOnly) {
        return {
          ok: false,
          error: `${target.name} es un perfil exclusivo de Líder y debe conservar ese rol.`,
        };
      }

      const currentlyLeader = target.roles.includes('leader');
      const nextRoles: RoleId[] = currentlyLeader
        ? target.roles.filter((r) => r !== 'leader')
        : [...target.roles, 'leader'];

      const validation = validateRoleChange({
        actor:
          target.roles.includes('admin') && !actor.isSystemAccount
            ? prev.users.find((u) => u.isSystemAccount)
            : actor,
        targetUser: target,
        nextRoles,
        mentorAssignments: prev.mentorAssignments,
        allUsers: prev.users,
      });
      if (!validation.ok) return validation;

      const updatedTarget: User = {
        ...target,
        roles: Array.from(new Set(nextRoles)) as RoleId[],
      };
      const users = prev.users.map((u) => (u.id === userId ? updatedTarget : u));

      const auditLog = makeAuditLog(
        users,
        actor.id,
        'user',
        userId,
        'hr_toggle_leader',
        `${actor.name} ${currentlyLeader ? 'deshabilitó como supervisor (Líder) a' : 'habilitó como supervisor (Líder) a'} ${target.name}.`.slice(
          0,
          950
        ),
        formatUserFunctions(target),
        formatUserFunctions(updatedTarget)
      );

      setDb({
        ...prev,
        users,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() =>
        fsUpdateUserAccess({
          user: updatedTarget,
          auditLog,
        })
      );

      return { ok: true };
    },
    [currentUserId, runPersist]
  );

  const value: BdcContextValue = {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    workspaceStatus,
    workspaceError,
    syncError,
    clearSyncError,
    syncing,
    initializeWorkspace,
    refreshWorkspace,
    loginWithCredentials,
    switchAccountAsPrimaryAdmin,
    logout,
    getMentorOf,
    getAssignedCollaborators,
    getCycleTemplate,
    saveSelfAssessmentDraft,
    saveWellbeingResponse,
    saveLeaderReview,
    upsertObjective,
    updateCommitmentProgress,
    markNotificationRead,
    markAllNotificationsRead,
    sendReminderNotification,
    generateHrReportForAdmin,
    createUser,
    updateUserAccess,
    generateUserPassword,
    bulkImportLegajos,
    deleteUser,
    assignMentor,
    createFormTemplateVersion,
    updateScale,
    createReviewCycle,
    generateEvaluationsForCycle,
    toggleCycleStatus,
    updateCycleDueDate,
    updateCycleConfig,
    reopenEvaluationByHr,
    correctEvaluationByHr,
    toggleLeaderRoleByHr,
  };

  return <BdcContext.Provider value={value}>{children}</BdcContext.Provider>;
};

export function useBdc(): BdcContextValue {
  const ctx = useContext(BdcContext);
  if (!ctx) {
    throw new Error('useBdc debe utilizarse dentro de BdcProvider');
  }
  return ctx;
}
