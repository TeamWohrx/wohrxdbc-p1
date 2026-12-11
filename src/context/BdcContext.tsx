import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loadDatabaseState,
  loadSavedSessionUserId,
  resetDatabaseState,
  saveDatabaseState,
  saveSessionUserId,
} from '../data/repository';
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
import {
  validateMentorAssignment,
  validateNewUserCreation,
  validateRoleChange,
} from '../utils/validations';

interface BdcContextValue {
  db: WohrxDatabaseState;
  currentUser: User | null;
  activeCycleId: string;
  setActiveCycleId: (cycleId: string) => void;
  loginAsUser: (userId: string) => void;
  logout: () => void;
  resetDemoData: () => void;

  // Helpers relacionales
  getMentorOf: (userId: string) => User | undefined;
  getAssignedCollaborators: (mentorId: string) => User[];
  getCycleTemplate: (cycleId: string) => FormTemplate;

  // Acciones Colaborador (Autoevaluación BDC mensual + Bienestar aislado)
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

  // Acciones Líder / BDC (sin calificación 1-5 por ahora: acuerdos, confirmación de objetivos/compromisos y plan opcional)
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

export const BdcProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<WohrxDatabaseState>(() => loadDatabaseState());
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    const initial = loadDatabaseState();
    const saved = loadSavedSessionUserId();
    if (saved && initial.users.some((u) => u.id === saved)) {
      return saved;
    }
    return 'u_alvaro';
  });
  const [activeCycleId, setActiveCycleId] = useState<string>(() => {
    const initial = loadDatabaseState();
    const open = initial.reviewCycles.find((c) => c.status === 'abierto');
    return open?.id ?? initial.reviewCycles[initial.reviewCycles.length - 1]?.id ?? 'cyc_2026_12';
  });

  useEffect(() => {
    saveDatabaseState(db);
  }, [db]);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === currentUserId) ?? null,
    [db.users, currentUserId]
  );

  const loginAsUser = useCallback((userId: string) => {
    setCurrentUserId(userId);
    saveSessionUserId(userId);
  }, []);

  const logout = useCallback(() => {
    setCurrentUserId(null);
    saveSessionUserId(null);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = resetDatabaseState();
    setDb(fresh);
    const open = fresh.reviewCycles.find((c) => c.status === 'abierto');
    if (open) setActiveCycleId(open.id);
    if (currentUserId && !fresh.users.some((u) => u.id === currentUserId)) {
      setCurrentUserId('u_alvaro');
      saveSessionUserId('u_alvaro');
    }
  }, [currentUserId]);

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
      return tpl ?? db.formTemplates.find((t) => t.active) ?? db.formTemplates[0];
    },
    [db.formTemplates, db.reviewCycles]
  );

  const appendAudit = (
    prevLogs: AuditLog[],
    users: User[],
    actorId: string,
    entityType: AuditLog['entityType'],
    entityId: string,
    action: string,
    summary: string,
    previousValue?: string,
    newValue?: string
  ): AuditLog[] => {
    const actor = users.find((u) => u.id === actorId);
    const actorName = getAuditActorName(actor, actorId);
    const log: AuditLog = {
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
    return [log, ...prevLogs].slice(0, 200);
  };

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
      setDb((prev) => {
        const user = prev.users.find((u) => u.id === userId);
        if (!isEvaluatedCollaborator(user)) return prev;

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

        const mentorId = prev.mentorAssignments.find(
          (m) => m.collaboratorId === userId && m.active
        )?.mentorId;

        // Sincronizar objetivos propuestos (Sección 8) como compromisos 'propuesto_colaborador'
        // sin sobrescribir compromisos que ya fueron confirmados por el líder.
        let commitments = prev.commitments;
        if (submit && mentorId) {
          const alreadyConfirmedForCycle = prev.commitments.some(
            (c) => c.cycleId === cycleId && c.collaboratorId === userId && c.confirmedByLeader
          );
          if (!alreadyConfirmedForCycle) {
            const others = prev.commitments.filter(
              (c) =>
                !(
                  c.cycleId === cycleId &&
                  c.collaboratorId === userId &&
                  c.progressStatus === 'propuesto_colaborador'
                )
            );
            const proposedCommitments: Commitment[] = cleanedProposed.map((po, idx) => ({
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
            commitments = [...others, ...proposedCommitments];
          }
        }

        let leaderReviews = prev.leaderReviews;
        let notifications = prev.notifications;
        let auditLogs = prev.auditLogs;

        if (submit) {
          const existingLrIdx = prev.leaderReviews.findIndex(
            (lr) => lr.cycleId === cycleId && lr.collaboratorId === userId
          );

          if (existingLrIdx >= 0) {
            const cur = prev.leaderReviews[existingLrIdx];
            const updatedLr: LeaderReview = {
              ...cur,
              mentorId: mentorId ?? cur.mentorId,
              bdcStatus: cur.bdcStatus === 'abierto' ? 'autoevaluacion_enviada' : cur.bdcStatus,
              updatedAt: now,
            };
            leaderReviews = prev.leaderReviews.map((lr, i) => (i === existingLrIdx ? updatedLr : lr));
          } else if (mentorId) {
            leaderReviews = [
              ...prev.leaderReviews,
              {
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
              },
            ];
          }

          if (mentorId) {
            notifications = [
              {
                id: `not_${Date.now()}`,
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
              },
              ...prev.notifications,
            ];
          }

          // Señal discreta persistente a RR. HH. si promedio < 3 en 2+ ciclos consecutivos (sin exponer puntajes)
          const persistentAlerts = detectPersistentLowRatings(
            userId,
            prev.reviewCycles,
            selfAssessments
          );
          if (persistentAlerts.length > 0 && mentorId) {
            const mentorUser = prev.users.find((u) => u.id === mentorId);
            const hrUsers = prev.users.filter((u) => hasHrPermissions(u));
            for (const hr of hrUsers) {
              const exists = notifications.some(
                (n) =>
                  n.userId === hr.id &&
                  n.type === 'low_rating_alert' &&
                  n.relatedUserId === userId &&
                  n.relatedCycleId === cycleId
              );
              if (!exists) {
                notifications = [
                  {
                    id: `not_low_${hr.id}_${Date.now()}`,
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
                  },
                  ...notifications,
                ];
              }
            }
          }

          auditLogs = appendAudit(
            prev.auditLogs,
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

        return {
          ...prev,
          selfAssessments,
          commitments,
          leaderReviews,
          notifications,
          auditLogs,
        };
      });
    },
    [currentUserId]
  );

  const saveWellbeingResponse: BdcContextValue['saveWellbeingResponse'] = useCallback(
    ({ cycleId, userId, scores, textAnswers, completed }) => {
      setDb((prev) => {
        const user = prev.users.find((u) => u.id === userId);
        if (!isEvaluatedCollaborator(user)) return prev;

        const mentorId = prev.mentorAssignments.find(
          (m) => m.collaboratorId === userId && m.active
        )?.mentorId;
        if (!mentorId) return prev;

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

        // Sincronizar solo el indicador booleano de completitud (sin copiar respuestas)
        const selfAssessments = prev.selfAssessments.map((sa) =>
          sa.cycleId === cycleId && sa.userId === userId
            ? { ...sa, wellbeingCompleted: completed, updatedAt: now }
            : sa
        );

        return { ...prev, wellbeingResponses, selfAssessments };
      });
    },
    []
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
      setDb((prev) => {
        const directMentorId = prev.mentorAssignments.find(
          (m) => m.collaboratorId === collaboratorId && m.active
        )?.mentorId;
        const actor = prev.users.find((u) => u.id === currentUserId);
        if (!actor || actor.isSystemAccount || directMentorId !== actor.id) {
          return prev;
        }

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
        if (confirmedCommitments && confirmedCommitments.length > 0) {
          // Reemplaza tanto los propuestos del ciclo como los confirmados previamente de esta review
          const withoutCurrentCycleOwn = prev.commitments.filter(
            (c) =>
              !(
                c.cycleId === cycleId &&
                c.collaboratorId === collaboratorId &&
                (c.sourceReviewId === reviewId || c.progressStatus === 'propuesto_colaborador')
              )
          );

          const isConfirming =
            nextStatus === 'reunion_realizada' ||
            nextStatus === 'cerrado' ||
            nextStatus === 'revisado_lider';

          const created: Commitment[] = confirmedCommitments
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

          commitments = [...withoutCurrentCycleOwn, ...created];
        }

        const collab = prev.users.find((u) => u.id === collaboratorId);
        const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
        let notifications = prev.notifications;

        if (nextStatus === 'cerrado' || nextStatus === 'reunion_realizada') {
          notifications = [
            {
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
            },
            ...notifications,
          ];
        }

        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          mentorId,
          'leader_review',
          reviewId,
          `status_${nextStatus}`,
          `${actor.name} registró acuerdos BDC (${nextStatus}) para ${collab?.name ?? collaboratorId} en ${cycle?.periodLabel ?? cycleId}.`,
          prevStatus,
          nextStatus
        );

        return {
          ...prev,
          leaderReviews,
          commitments,
          notifications,
          auditLogs,
        };
      });
    },
    [currentUserId]
  );

  const upsertObjective: BdcContextValue['upsertObjective'] = useCallback(
    ({ id, userId, title, expectedResult, dueDate, status, agreedByLeader, leaderNote }) => {
      setDb((prev) => {
        const now = new Date().toISOString();
        const existingIdx = id ? prev.objectives.findIndex((o) => o.id === id) : -1;
        const objId = existingIdx >= 0 ? prev.objectives[existingIdx].id : `obj_${Date.now()}`;
        const prevObj = existingIdx >= 0 ? prev.objectives[existingIdx] : undefined;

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

        const actor = prev.users.find((u) => u.id === currentUserId);
        const target = prev.users.find((u) => u.id === userId);
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          currentUserId ?? userId,
          'objective',
          objId,
          existingIdx >= 0 ? 'update' : 'create',
          `${getAuditActorName(actor, currentUserId ?? userId)} actualizó objetivo "${nextObj.title}" (${status}) de ${target?.name ?? ''}.`,
          prevObj ? prevObj.status : 'Nuevo',
          status
        );

        return { ...prev, objectives, auditLogs };
      });
    },
    [currentUserId]
  );

  const updateCommitmentProgress: BdcContextValue['updateCommitmentProgress'] = useCallback(
    ({ commitmentId, progressStatus, progressNote }) => {
      setDb((prev) => {
        const now = new Date().toISOString();
        const targetCmp = prev.commitments.find((c) => c.id === commitmentId);
        const commitments = prev.commitments.map((c) =>
          c.id === commitmentId ? { ...c, progressStatus, progressNote, updatedAt: now } : c
        );
        const actor = prev.users.find((u) => u.id === currentUserId);
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          currentUserId ?? targetCmp?.collaboratorId ?? 'u_alvaro',
          'commitment',
          commitmentId,
          'progress_update',
          `${getAuditActorName(actor, currentUserId ?? '')} actualizó compromiso "${targetCmp?.description.slice(0, 40) ?? ''}" a ${progressStatus}.`,
          targetCmp?.progressStatus,
          progressStatus
        );
        return { ...prev, commitments, auditLogs };
      });
    },
    [currentUserId]
  );

  const markNotificationRead = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback((userId: string) => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === userId ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const sendReminderNotification = useCallback((targetUserId: string, cycleId: string) => {
    setDb((prev) => {
      const target = prev.users.find((u) => u.id === targetUserId);
      if (!isEvaluatedCollaborator(target)) return prev;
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
      return {
        ...prev,
        notifications: [notif, ...prev.notifications],
      };
    });
  }, []);

  const createUser: BdcContextValue['createUser'] = useCallback(
    ({ name, email, title, area, roles, projects, mentorId }) => {
      const validation = validateNewUserCreation({
        name,
        email,
        area,
        roles,
        mentorId,
        existingUsers: db.users,
      });
      if (!validation.ok) {
        return validation;
      }

      setDb((prev) => {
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

        const mentorAssignments = [
          ...prev.mentorAssignments,
          {
            id: `ma_${Date.now()}`,
            collaboratorId: newId,
            mentorId,
            assignedAt: now.slice(0, 10),
            active: true,
          },
        ];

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
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const nextUsers = [...prev.users, newUser];
        const auditLogs = appendAudit(
          prev.auditLogs,
          nextUsers,
          actorId,
          'user',
          newId,
          'create_user',
          `${actorName} creó a ${newUser.name} en ${area} (${formatUserFunctions(newUser)}), líder asignado: ${mentor?.name ?? mentorId}.`,
          'Sin cuenta',
          `${newUser.name} · ${formatUserFunctions(newUser)} · Líder: ${mentor?.name ?? mentorId}`
        );

        return {
          ...prev,
          users: nextUsers,
          mentorAssignments,
          leaderReviews: [...prev.leaderReviews, ...generatedReviews],
          auditLogs,
        };
      });

      return { ok: true };
    },
    [currentUserId, db.users]
  );

  const updateUserAccess: BdcContextValue['updateUserAccess'] = useCallback(
    ({ userId, roles, area, projects, active }) => {
      const target = db.users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Usuario no encontrado.' };
      }

      const actor = db.users.find((u) => u.id === currentUserId);
      const validation = validateRoleChange({
        actor,
        targetUser: target,
        nextRoles: roles,
        mentorAssignments: db.mentorAssignments,
        allUsers: db.users,
      });

      if (!validation.ok) {
        return validation;
      }

      if (!active && target.roles.includes('leader')) {
        const directReports = db.mentorAssignments.filter(
          (m) => m.active && m.mentorId === target.id
        );
        if (directReports.length > 0) {
          return {
            ok: false,
            error: `Bloqueado: no se puede desactivar a ${target.name} porque tiene ${directReports.length} colaborador(es) asignado(s). Reasignálos antes.`,
          };
        }
      }

      setDb((prev) => {
        const prevTarget = prev.users.find((u) => u.id === userId);
        if (!prevTarget) return prev;
        const uniqueRoles = Array.from(new Set(roles)) as RoleId[];
        const nextArea = prevTarget.allowLeaderOnly ? null : area;

        const updatedTarget: User = {
          ...prevTarget,
          roles: uniqueRoles,
          area: nextArea,
          projects,
          active,
        };

        const users = prev.users.map((u) => (u.id === userId ? updatedTarget : u));
        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );

        const prevSummary = `${formatUserFunctions(prevTarget)} · ${prevTarget.area ?? 'Sin área'} · ${prevTarget.active ? 'Activo' : 'Inactivo'}`;
        const nextSummary = `${formatUserFunctions(updatedTarget)} · ${updatedTarget.area ?? 'Sin área'} · ${updatedTarget.active ? 'Activo' : 'Inactivo'}`;

        const auditLogs = appendAudit(
          prev.auditLogs,
          users,
          actorId,
          'user',
          userId,
          'update_roles_permissions',
          `${actorName} actualizó funciones/permisos de ${prevTarget.name}.`,
          prevSummary,
          nextSummary
        );
        return { ...prev, users, auditLogs };
      });

      return { ok: true };
    },
    [currentUserId, db.mentorAssignments, db.users]
  );

  const assignMentor: BdcContextValue['assignMentor'] = useCallback(
    (collaboratorId, mentorId) => {
      const collaborator = db.users.find((u) => u.id === collaboratorId);
      const mentor = db.users.find((u) => u.id === mentorId);
      const validation = validateMentorAssignment({ collaborator, mentor });
      if (!validation.ok) {
        return validation;
      }

      setDb((prev) => {
        const now = new Date().toISOString();
        const prevAssignment = prev.mentorAssignments.find(
          (m) => m.collaboratorId === collaboratorId && m.active
        );
        const prevMentor = prev.users.find((u) => u.id === prevAssignment?.mentorId);
        const nextMentor = prev.users.find((u) => u.id === mentorId);
        const collab = prev.users.find((u) => u.id === collaboratorId);

        if (prevAssignment?.mentorId === mentorId) {
          return prev;
        }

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

        const openCycleIds = new Set(
          prev.reviewCycles.filter((c) => c.status === 'abierto').map((c) => c.id)
        );
        const leaderReviews = prev.leaderReviews.map((lr) =>
          lr.collaboratorId === collaboratorId && openCycleIds.has(lr.cycleId)
            ? { ...lr, mentorId, updatedAt: now }
            : lr
        );

        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );

        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'mentor_assignment',
          nextAssignment.id,
          'reassign_mentor',
          `${actorName} cambió el líder de ${collab?.name ?? collaboratorId} de ${prevMentor?.name ?? 'Sin líder'} a ${nextMentor?.name ?? mentorId}.`,
          prevMentor?.name ?? 'Sin líder',
          nextMentor?.name ?? mentorId
        );

        return {
          ...prev,
          mentorAssignments: [...deactivated, nextAssignment],
          leaderReviews,
          auditLogs,
        };
      });

      return { ok: true };
    },
    [currentUserId, db.users]
  );

  const createFormTemplateVersion: BdcContextValue['createFormTemplateVersion'] = useCallback(
    ({ title, sections, questions, changeSummary }) => {
      const currentAutoTemplates = db.formTemplates.filter((t) => t.type === 'autoevaluacion');
      const maxNum = currentAutoTemplates.reduce((acc, t) => Math.max(acc, t.versionNumber), 0);
      const nextNum = maxNum + 1;
      const minorVersion = nextNum - 1; // 1 -> "1.0", 2 -> "1.1", 3 -> "1.2"
      const nextVersionLabel = `1.${minorVersion}`;
      const now = new Date().toISOString();
      const actorId = currentUserId ?? 'u_admin';

      const sanitizedQuestions: TemplateQuestion[] = questions.map((q) => ({
        ...q,
        // Regla estricta: Bienestar y Satisfacción nunca cuentan para desempeño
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

      setDb((prev) => {
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const prevActive = prev.formTemplates.find((t) => t.active && t.type === 'autoevaluacion');
        const updatedTemplates = prev.formTemplates.map((t) =>
          t.type === 'autoevaluacion' ? { ...t, active: false } : t
        );
        const activeCount = sanitizedQuestions.filter((q) => q.active).length;

        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'form_template',
          newTpl.id,
          'create_version',
          `${actorName} publicó la plantilla v${nextVersionLabel} (${activeCount} preguntas activas) sin alterar períodos históricos.${changeSummary ? ` ${changeSummary}` : ''}`,
          prevActive ? `v${prevActive.version}` : 'v1.0',
          `v${nextVersionLabel} (${newTpl.title})`
        );

        return {
          ...prev,
          formTemplates: [...updatedTemplates, newTpl],
          auditLogs,
        };
      });

      return newTpl;
    },
    [currentUserId, db.formTemplates]
  );

  const updateScale: BdcContextValue['updateScale'] = useCallback(
    (scale) => {
      setDb((prev) => {
        const exists = prev.scales.some((s) => s.id === scale.id);
        const prevScale = prev.scales.find((s) => s.id === scale.id);
        const scales = exists
          ? prev.scales.map((s) => (s.id === scale.id ? scale : s))
          : [...prev.scales, scale];
        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'scale',
          scale.id,
          exists ? 'update_scale' : 'create_scale',
          `${actorName} ${exists ? 'actualizó' : 'creó'} la escala ${scale.id} (${scale.name}).`,
          prevScale ? prevScale.name : 'Nueva escala',
          `${scale.id} · ${scale.name}`
        );
        return { ...prev, scales, auditLogs };
      });
    },
    [currentUserId]
  );

  const createReviewCycle: BdcContextValue['createReviewCycle'] = useCallback(
    ({ periodLabel, shortLabel, month, year, quarter, dueDate, formTemplateId }) => {
      setDb((prev) => {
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
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'review_cycle',
          newCycle.id,
          'create_cycle',
          `${actorName} abrió el período ${newCycle.periodLabel} congelando la plantilla v${tpl.version} y generó ${generatedReviews.length} evaluaciones.`,
          'Sin ciclo',
          `${newCycle.periodLabel} · v${tpl.version} · ${generatedReviews.length} evaluaciones`
        );

        return {
          ...prev,
          reviewCycles: [...prev.reviewCycles, newCycle],
          leaderReviews: [...prev.leaderReviews, ...generatedReviews],
          notifications: [...newNotifications, ...prev.notifications],
          auditLogs,
        };
      });
    },
    [currentUserId]
  );

  const generateEvaluationsForCycle: BdcContextValue['generateEvaluationsForCycle'] = useCallback(
    (cycleId: string) => {
      const collaborators = db.users.filter((u) => isEvaluatedCollaborator(u));
      const existingSet = new Set(
        db.leaderReviews.filter((lr) => lr.cycleId === cycleId).map((lr) => lr.collaboratorId)
      );
      const createdCount = collaborators.filter((c) => !existingSet.has(c.id)).length;
      if (createdCount === 0) return 0;

      setDb((prev) => {
        const now = new Date().toISOString();
        const cycle = prev.reviewCycles.find((c) => c.id === cycleId);
        const existing = new Set(
          prev.leaderReviews.filter((lr) => lr.cycleId === cycleId).map((lr) => lr.collaboratorId)
        );
        const toCreate: LeaderReview[] = [];
        for (const col of prev.users.filter((u) => isEvaluatedCollaborator(u))) {
          if (existing.has(col.id)) continue;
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
        if (toCreate.length === 0) return prev;

        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'review_cycle',
          cycleId,
          'generate_evaluations',
          `${actorName} generó ${toCreate.length} evaluación(es) pendiente(s) para ${cycle?.periodLabel ?? cycleId}.`,
          `${existing.size} evaluaciones`,
          `${existing.size + toCreate.length} evaluaciones`
        );

        return {
          ...prev,
          leaderReviews: [...prev.leaderReviews, ...toCreate],
          auditLogs,
        };
      });

      return createdCount;
    },
    [currentUserId, db.leaderReviews, db.users]
  );

  const toggleCycleStatus = useCallback(
    (cycleId: string) => {
      setDb((prev) => {
        const target = prev.reviewCycles.find((c) => c.id === cycleId);
        if (!target) return prev;
        const nextStatus = target.status === 'abierto' ? 'cerrado' : 'abierto';
        const reviewCycles = prev.reviewCycles.map((c) =>
          c.id === cycleId ? { ...c, status: nextStatus as 'abierto' | 'cerrado' } : c
        );
        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'review_cycle',
          cycleId,
          `cycle_${nextStatus}`,
          `${actorName} cambió el ciclo ${target.periodLabel} de ${target.status} a ${nextStatus}.`,
          target.status,
          nextStatus
        );
        return { ...prev, reviewCycles, auditLogs };
      });
    },
    [currentUserId]
  );

  const updateCycleDueDate = useCallback(
    (cycleId: string, dueDate: string) => {
      if (!dueDate) return;
      setDb((prev) => {
        const target = prev.reviewCycles.find((c) => c.id === cycleId);
        if (!target || target.dueDate === dueDate) return prev;
        const reviewCycles = prev.reviewCycles.map((c) =>
          c.id === cycleId ? { ...c, dueDate } : c
        );
        const actorId = currentUserId ?? 'u_admin';
        const actorName = getAuditActorName(
          prev.users.find((u) => u.id === actorId),
          actorId
        );
        const auditLogs = appendAudit(
          prev.auditLogs,
          prev.users,
          actorId,
          'review_cycle',
          cycleId,
          'update_due_date',
          `${actorName} ajustó la fecha límite de ${target.periodLabel} de ${target.dueDate} a ${dueDate}.`,
          target.dueDate,
          dueDate
        );
        return { ...prev, reviewCycles, auditLogs };
      });
    },
    [currentUserId]
  );

  const value: BdcContextValue = {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    loginAsUser,
    logout,
    resetDemoData,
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
