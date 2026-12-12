import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  bootstrapFirestoreDatabase,
  checkSystemBootstrapped,
  fsAssignMentor,
  fsCreateNotification,
  fsCreateReviewCycle,
  fsCreateUser,
  fsGenerateCycleEvaluations,
  fsMarkAllNotificationsRead,
  fsMarkNotificationRead,
  fsPublishFormTemplateVersion,
  fsSaveLeaderReview,
  fsSaveSelfAssessment,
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
  ImprovementPlanItem,
  LeaderReview,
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
  ValidationResult,
  WellbeingResponse,
  WohrxDatabaseState,
} from '../types/bdc';
import { computeDimensionAverages, detectPersistentLowRatings } from '../utils/calculations';
import {
  formatUserFunctions,
  getAuditActorName,
  hasHrPermissions,
  isEvaluatedCollaborator,
} from '../utils/permissions';
import { FORM_TEMPLATE_V1, SCALES_CATALOG_SEED } from '../utils/templateCatalog';
import {
  validateMentorAssignment,
  validateNewUserCreation,
  validateRoleChange,
} from '../utils/validations';

export type WorkspaceStatus = 'loading' | 'needs_bootstrap' | 'ready' | 'error';

const EMPTY_DB: WohrxDatabaseState = {
  roles: ROLES_SEED,
  users: [],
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
  loginAsUser: (userId: string) => void;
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

  // Notificaciones
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (userId: string) => void;
  sendReminderNotification: (targetUserId: string, cycleId: string) => void;

  // Administración y gestión de ciclos, plantillas y escalas
  createUser: (params: {
    name: string;
    email: string;
    title: string;
    area: AreaName;
    roles: RoleId[];
    projects: string[];
    mentorId: string;
  }) => ValidationResult;
  updateUserAccess: (params: {
    userId: string;
    email?: string;
    roles: RoleId[];
    area: AreaName | null;
    projects: string[];
    active: boolean;
  }) => ValidationResult;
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
    return 'Permisos insuficientes en Firestore. Pegá el contenido de firestore.rules en Firebase Console (wohrxdbc-p1 → Firestore Database → Reglas → Publicar).';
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

      const data = await loadSharedDatabaseState();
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

  const loginAsUser = useCallback((userId: string) => {
    setCurrentUserId(userId);
    saveSessionUserId(userId);
  }, []);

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
      const actor = prev.users.find((u) => u.id === currentUserId);
      const auditLog = makeAuditLog(
        prev.users,
        currentUserId ?? targetCmp?.collaboratorId ?? 'u_alvaro',
        'commitment',
        commitmentId,
        'progress_update',
        `${getAuditActorName(actor, currentUserId ?? '')} actualizó compromiso "${targetCmp?.description.slice(0, 40) ?? ''}" a ${progressStatus}.`,
        targetCmp?.progressStatus,
        progressStatus
      );

      setDb({
        ...prev,
        commitments,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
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
    ({ name, email, title, area, roles, projects, mentorId }) => {
      const prev = dbRef.current;
      const validation = validateNewUserCreation({
        name,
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

      const newUser: User = {
        id: newId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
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
      const actorId = currentUserId ?? 'u_admin';
      const nextUsers = [...prev.users, newUser];
      const auditLog = makeAuditLog(
        nextUsers,
        actorId,
        'user',
        newId,
        'create_user',
        `${getAuditActorName(nextUsers.find((u) => u.id === actorId), actorId)} creó a ${newUser.name} en ${area} (${formatUserFunctions(newUser)}), líder asignado: ${mentor?.name ?? mentorId}.`,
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
    ({ userId, email, roles, area, projects, active }) => {
      const prev = dbRef.current;
      const target = prev.users.find((u) => u.id === userId);
      if (!target) return { ok: false, error: 'Usuario no encontrado.' };

      const actor = prev.users.find((u) => u.id === currentUserId);
      const validation = validateRoleChange({
        actor,
        targetUser: target,
        nextRoles: roles,
        mentorAssignments: prev.mentorAssignments,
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

      const normalizedEmail = email !== undefined ? email.trim().toLowerCase() : target.email;
      if (
        normalizedEmail &&
        normalizedEmail !== target.email.toLowerCase() &&
        prev.users.some(
          (u) => u.id !== userId && u.email.toLowerCase() === normalizedEmail
        )
      ) {
        return {
          ok: false,
          error: `El correo ${normalizedEmail} ya está asignado a otra cuenta de Wohrx BDC.`,
        };
      }

      const uniqueRoles = Array.from(new Set(roles)) as RoleId[];
      const nextArea = target.allowLeaderOnly ? null : area;

      const updatedTarget: User = {
        ...target,
        email: normalizedEmail,
        roles: uniqueRoles,
        area: nextArea,
        projects,
        active,
      };

      const users = prev.users.map((u) => (u.id === userId ? updatedTarget : u));
      const actorId = currentUserId ?? 'u_admin';
      const prevSummary = `${formatUserFunctions(target)} · ${target.area ?? 'Sin área'} · ${target.active ? 'Activo' : 'Inactivo'}`;
      const nextSummary = `${formatUserFunctions(updatedTarget)} · ${updatedTarget.area ?? 'Sin área'} · ${updatedTarget.active ? 'Activo' : 'Inactivo'}`;

      const auditLog = makeAuditLog(
        users,
        actorId,
        'user',
        userId,
        'update_roles_permissions',
        `${getAuditActorName(users.find((u) => u.id === actorId), actorId)} actualizó funciones/permisos de ${target.name}.`,
        prevSummary,
        nextSummary
      );

      setDb({
        ...prev,
        users,
        auditLogs: [auditLog, ...prev.auditLogs].slice(0, 200),
      });

      runPersist(() => fsUpdateUserAccess({ user: updatedTarget, auditLog }));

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
    loginAsUser,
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
    createUser,
    updateUserAccess,
    assignMentor,
    createFormTemplateVersion,
    updateScale,
    createReviewCycle,
    generateEvaluationsForCycle,
    toggleCycleStatus,
    updateCycleDueDate,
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
