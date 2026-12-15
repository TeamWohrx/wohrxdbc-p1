import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppNotification,
  AuditLog,
  Commitment,
  FormTemplate,
  LeaderReview,
  MentorAssignment,
  Objective,
  ReviewCycle,
  ScaleDefinition,
  SelfAssessment,
  User,
  WellbeingResponse,
  WohrxDatabaseState,
} from '../types/bdc';
import { INITIAL_WOHRX_DB, ROLES_SEED } from './seedData';

function cleanValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map((item) => cleanValue(item)).filter((item) => item !== undefined);
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = cleanValue(v);
      }
    }
    return out;
  }
  return val;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return cleanValue(obj) as Record<string, unknown>;
}

export async function checkSystemBootstrapped(): Promise<boolean> {
  const path = 'system/bootstrap';
  try {
    const snap = await getDoc(doc(db, 'system', 'bootstrap'));
    return snap.exists() && snap.data()?.initialized === true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function commitChunkedWrites(
  operations: Array<{ path: string; data: Record<string, unknown> }>
): Promise<void> {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const slice = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of slice) {
      batch.set(doc(db, op.path), op.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slice[0]?.path ?? 'batch');
    }
  }
}

/**
 * Inicialización explícita y única en wohrxdbc-p1 (solo por acción del usuario).
 */
export async function bootstrapFirestoreDatabase(
  mode: 'demo' | 'clean'
): Promise<void> {
  const alreadyBootstrapped = await checkSystemBootstrapped();
  if (alreadyBootstrapped) return;

  const now = new Date().toISOString();
  const seed = INITIAL_WOHRX_DB;
  const ops: Array<{ path: string; data: Record<string, unknown> }> = [];

  for (const u of seed.users) {
    ops.push({
      path: `users/${u.id}`,
      data: stripUndefined({
        ...u,
        updatedAt: now,
      }),
    });
  }

  for (const ma of seed.mentorAssignments) {
    ops.push({
      path: `mentor_assignments/${ma.id}`,
      data: stripUndefined({ ...ma }),
    });
  }

  for (const sc of seed.scales) {
    ops.push({
      path: `scales/${sc.id}`,
      data: stripUndefined({ ...sc }),
    });
  }

  for (const tpl of seed.formTemplates) {
    ops.push({
      path: `form_templates/${tpl.id}`,
      data: stripUndefined({ ...tpl }),
    });
  }

  const activeMentorByCollab = new Map<string, string>();
  for (const ma of seed.mentorAssignments) {
    if (ma.active) activeMentorByCollab.set(ma.collaboratorId, ma.mentorId);
  }

  if (mode === 'clean') {
    const activeCycle =
      seed.reviewCycles.find((c) => c.status === 'abierto') ?? seed.reviewCycles[0];
    ops.push({
      path: `review_cycles/${activeCycle.id}`,
      data: stripUndefined({ ...activeCycle }),
    });

    for (const u of seed.users) {
      if (u.isSystemAccount || !u.roles.includes('collaborator')) continue;
      const mentorId = activeMentorByCollab.get(u.id);
      if (!mentorId) continue;

      const lrId = `lr_${activeCycle.id}_${u.id}`;
      ops.push({
        path: `leader_reviews/${lrId}`,
        data: {
          id: lrId,
          cycleId: activeCycle.id,
          collaboratorId: u.id,
          mentorId,
          dimensionRatings: {},
          generalFeedback: '',
          meetingNotes: '',
          improvementPlan: [],
          bdcStatus: 'abierto',
          updatedAt: now,
        },
      });
    }

    ops.push({
      path: `audit_logs/aud_bootstrap`,
      data: {
        id: 'aud_bootstrap',
        actorId: 'u_admin',
        actorName: 'Administrador',
        entityType: 'form_template',
        entityId: 'tpl_bdc_v1_0',
        action: 'bootstrap_clean',
        summary:
          'Administrador inicializó el prototipo compartido Wohrx BDC en limpio (19 cuentas + BDC mensual v1.0).',
        timestamp: now,
      },
    });
  } else {
    for (const cyc of seed.reviewCycles) {
      ops.push({
        path: `review_cycles/${cyc.id}`,
        data: stripUndefined({ ...cyc }),
      });
    }

    for (const sa of seed.selfAssessments) {
      const mentorId = activeMentorByCollab.get(sa.userId) ?? 'u_alvaro';
      ops.push({
        path: `self_assessments/${sa.id}`,
        data: stripUndefined({ ...sa, mentorId }),
      });
    }

    for (const wb of seed.wellbeingResponses) {
      ops.push({
        path: `wellbeing_responses/${wb.id}`,
        data: stripUndefined({ ...wb }),
      });
    }

    for (const lr of seed.leaderReviews) {
      ops.push({
        path: `leader_reviews/${lr.id}`,
        data: stripUndefined({ ...lr }),
      });
    }

    for (const cmp of seed.commitments) {
      ops.push({
        path: `commitments/${cmp.id}`,
        data: stripUndefined({ ...cmp }),
      });
    }

    for (const obj of seed.objectives) {
      const mentorId = activeMentorByCollab.get(obj.userId) ?? 'u_alvaro';
      ops.push({
        path: `objectives/${obj.id}`,
        data: stripUndefined({ ...obj, mentorId }),
      });
    }

    for (const notif of seed.notifications) {
      ops.push({
        path: `notifications/${notif.id}`,
        data: stripUndefined({ ...notif }),
      });
    }

    for (const aud of seed.auditLogs) {
      ops.push({
        path: `audit_logs/${aud.id}`,
        data: stripUndefined({ ...aud }),
      });
    }
  }

  await commitChunkedWrites(ops);

  try {
    await setDoc(doc(db, 'system', 'bootstrap'), {
      initialized: true,
      version: '1.0',
      initializedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'system/bootstrap');
  }
}

async function safeGetDocs<T>(
  q: ReturnType<typeof query>,
  path: string
): Promise<T[]> {
  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadSharedDatabaseState(): Promise<WohrxDatabaseState> {
  const [
    users,
    mentorAssignments,
    scales,
    formTemplates,
    reviewCycles,
    selfAssessments,
    wellbeingResponses,
    leaderReviews,
    objectives,
    commitments,
    notifications,
    auditLogs,
  ] = await Promise.all([
    safeGetDocs<User>(query(collection(db, 'users'), limit(100)), 'users'),
    safeGetDocs<MentorAssignment>(
      query(collection(db, 'mentor_assignments'), limit(250)),
      'mentor_assignments'
    ),
    safeGetDocs<ScaleDefinition>(
      query(collection(db, 'scales'), limit(50)),
      'scales'
    ),
    safeGetDocs<FormTemplate>(
      query(collection(db, 'form_templates'), limit(50)),
      'form_templates'
    ),
    safeGetDocs<ReviewCycle>(
      query(collection(db, 'review_cycles'), limit(60)),
      'review_cycles'
    ),
    safeGetDocs<SelfAssessment>(
      query(collection(db, 'self_assessments'), limit(500)),
      'self_assessments'
    ),
    safeGetDocs<WellbeingResponse>(
      query(collection(db, 'wellbeing_responses'), limit(500)),
      'wellbeing_responses'
    ),
    safeGetDocs<LeaderReview>(
      query(collection(db, 'leader_reviews'), limit(500)),
      'leader_reviews'
    ),
    safeGetDocs<Objective>(
      query(collection(db, 'objectives'), limit(300)),
      'objectives'
    ),
    safeGetDocs<Commitment>(
      query(collection(db, 'commitments'), limit(500)),
      'commitments'
    ),
    safeGetDocs<AppNotification>(
      query(collection(db, 'notifications'), limit(300)),
      'notifications'
    ),
    safeGetDocs<AuditLog>(
      query(collection(db, 'audit_logs'), limit(200)),
      'audit_logs'
    ),
  ]);

  return {
    roles: ROLES_SEED,
    users: [...users].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    mentorAssignments,
    scales,
    formTemplates: [...formTemplates].sort((a, b) => a.versionNumber - b.versionNumber),
    reviewCycles: [...reviewCycles].sort((a, b) =>
      a.year !== b.year ? a.year - b.year : a.month - b.month
    ),
    selfAssessments,
    wellbeingResponses,
    leaderReviews,
    objectives,
    commitments,
    notifications: [...notifications].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    auditLogs: [...auditLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

// ============================================================================
// TARGETED FIRESTORE WRITES
// ============================================================================

export async function fsSaveSelfAssessment(params: {
  assessment: SelfAssessment;
  mentorId: string;
  submit: boolean;
  leaderReview?: LeaderReview;
  proposedCommitments?: Commitment[];
  removedProposedIds?: string[];
  notifications?: AppNotification[];
  auditLog?: AuditLog;
}): Promise<void> {
  const {
    assessment,
    mentorId,
    submit,
    leaderReview,
    proposedCommitments,
    removedProposedIds,
    notifications,
    auditLog,
  } = params;

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'self_assessments', assessment.id),
    stripUndefined({ ...assessment, mentorId })
  );

  if (submit) {
    if (leaderReview) {
      batch.set(
        doc(db, 'leader_reviews', leaderReview.id),
        stripUndefined({ ...leaderReview })
      );
    }
    if (removedProposedIds) {
      for (const oldId of removedProposedIds) {
        batch.delete(doc(db, 'commitments', oldId));
      }
    }
    if (proposedCommitments) {
      for (const cmp of proposedCommitments) {
        batch.set(doc(db, 'commitments', cmp.id), stripUndefined({ ...cmp }));
      }
    }
    if (notifications) {
      for (const n of notifications) {
        batch.set(doc(db, 'notifications', n.id), stripUndefined({ ...n }));
      }
    }
    if (auditLog) {
      batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `self_assessments/${assessment.id}`);
  }
}

export async function fsSaveWellbeingResponse(params: {
  wellbeing: WellbeingResponse;
  selfAssessmentId?: string;
}): Promise<void> {
  const { wellbeing, selfAssessmentId } = params;
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'wellbeing_responses', wellbeing.id),
    stripUndefined({ ...wellbeing })
  );
  if (selfAssessmentId) {
    batch.update(doc(db, 'self_assessments', selfAssessmentId), {
      wellbeingCompleted: wellbeing.completed,
      updatedAt: wellbeing.updatedAt,
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wellbeing_responses/${wellbeing.id}`);
  }
}

export async function fsSaveLeaderReview(params: {
  review: LeaderReview;
  commitmentsToSave: Commitment[];
  commitmentIdsToDelete: string[];
  notification?: AppNotification;
  auditLog: AuditLog;
}): Promise<void> {
  const { review, commitmentsToSave, commitmentIdsToDelete, notification, auditLog } = params;
  const batch = writeBatch(db);
  batch.set(doc(db, 'leader_reviews', review.id), stripUndefined({ ...review }));

  for (const id of commitmentIdsToDelete) {
    batch.delete(doc(db, 'commitments', id));
  }
  for (const cmp of commitmentsToSave) {
    batch.set(doc(db, 'commitments', cmp.id), stripUndefined({ ...cmp }));
  }
  if (notification) {
    batch.set(doc(db, 'notifications', notification.id), stripUndefined({ ...notification }));
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leader_reviews/${review.id}`);
  }
}

export async function fsUpsertObjective(
  objective: Objective,
  mentorId: string,
  auditLog: AuditLog
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'objectives', objective.id),
    stripUndefined({ ...objective, mentorId })
  );
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `objectives/${objective.id}`);
  }
}

export async function fsUpdateCommitmentProgress(
  commitmentId: string,
  progressStatus: Commitment['progressStatus'],
  progressNote: string,
  updatedAt: string,
  auditLog?: AuditLog
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'commitments', commitmentId), {
    progressStatus,
    progressNote,
    updatedAt,
  });
  if (auditLog) {
    batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `commitments/${commitmentId}`);
  }
}

export async function fsMarkNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function fsMarkAllNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.update(doc(db, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function fsCreateNotification(notif: AppNotification): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), stripUndefined({ ...notif }));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notif.id}`);
  }
}

export async function fsCreateHrReport(params: {
  reportNotification: AppNotification;
  auditLog: AuditLog;
}): Promise<void> {
  const { reportNotification, auditLog } = params;
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'notifications', reportNotification.id),
    stripUndefined({ ...reportNotification })
  );
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${reportNotification.id}`);
  }
}

export async function fsCreateUser(params: {
  user: User;
  mentorAssignment: MentorAssignment;
  generatedReviews: LeaderReview[];
  auditLog: AuditLog;
}): Promise<void> {
  const { user, mentorAssignment, generatedReviews, auditLog } = params;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', user.id), stripUndefined({ ...user, updatedAt: now }));
  batch.set(
    doc(db, 'mentor_assignments', mentorAssignment.id),
    stripUndefined({ ...mentorAssignment })
  );
  for (const lr of generatedReviews) {
    batch.set(doc(db, 'leader_reviews', lr.id), stripUndefined({ ...lr }));
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${user.id}`);
  }
}

export async function fsUpdateUserAccess(params: {
  user: User;
  deactivatedAssignmentIds?: string[];
  nextAssignment?: MentorAssignment;
  updatedReviews?: LeaderReview[];
  auditLog: AuditLog;
}): Promise<void> {
  const { user, deactivatedAssignmentIds, nextAssignment, updatedReviews, auditLog } = params;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', user.id), stripUndefined({ ...user, updatedAt: now }));
  if (deactivatedAssignmentIds) {
    for (const id of deactivatedAssignmentIds) {
      batch.update(doc(db, 'mentor_assignments', id), { active: false });
    }
  }
  if (nextAssignment) {
    batch.set(
      doc(db, 'mentor_assignments', nextAssignment.id),
      stripUndefined({ ...nextAssignment })
    );
  }
  if (updatedReviews) {
    for (const lr of updatedReviews) {
      batch.set(doc(db, 'leader_reviews', lr.id), stripUndefined({ ...lr }));
    }
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.id}`);
  }
}

export async function fsDeactivateUser(params: {
  user: User;
  deactivatedAssignmentIds: string[];
  auditLog: AuditLog;
}): Promise<void> {
  const { user, deactivatedAssignmentIds, auditLog } = params;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', user.id), stripUndefined({ ...user, active: false, updatedAt: now }));
  for (const id of deactivatedAssignmentIds) {
    batch.update(doc(db, 'mentor_assignments', id), { active: false });
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.id}`);
  }
}

export async function fsAssignMentor(params: {
  deactivatedIds: string[];
  nextAssignment: MentorAssignment;
  updatedReviews: LeaderReview[];
  auditLog: AuditLog;
}): Promise<void> {
  const { deactivatedIds, nextAssignment, updatedReviews, auditLog } = params;
  const batch = writeBatch(db);

  for (const id of deactivatedIds) {
    batch.update(doc(db, 'mentor_assignments', id), { active: false });
  }
  batch.set(
    doc(db, 'mentor_assignments', nextAssignment.id),
    stripUndefined({ ...nextAssignment })
  );
  for (const lr of updatedReviews) {
    batch.set(doc(db, 'leader_reviews', lr.id), stripUndefined({ ...lr }));
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `mentor_assignments/${nextAssignment.id}`
    );
  }
}

export async function fsPublishFormTemplateVersion(params: {
  deactivatedTemplateIds: string[];
  newTemplate: FormTemplate;
  auditLog: AuditLog;
}): Promise<void> {
  const { deactivatedTemplateIds, newTemplate, auditLog } = params;
  const batch = writeBatch(db);
  for (const id of deactivatedTemplateIds) {
    batch.update(doc(db, 'form_templates', id), { active: false });
  }
  batch.set(
    doc(db, 'form_templates', newTemplate.id),
    stripUndefined({ ...newTemplate })
  );
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `form_templates/${newTemplate.id}`);
  }
}

export async function fsUpdateScale(
  scale: ScaleDefinition,
  auditLog: AuditLog
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'scales', scale.id), stripUndefined({ ...scale }));
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `scales/${scale.id}`);
  }
}

export async function fsCreateReviewCycle(params: {
  cycle: ReviewCycle;
  generatedReviews: LeaderReview[];
  notifications: AppNotification[];
  auditLog: AuditLog;
}): Promise<void> {
  const { cycle, generatedReviews, notifications, auditLog } = params;
  const batch = writeBatch(db);
  batch.set(doc(db, 'review_cycles', cycle.id), stripUndefined({ ...cycle }));
  for (const lr of generatedReviews) {
    batch.set(doc(db, 'leader_reviews', lr.id), stripUndefined({ ...lr }));
  }
  for (const n of notifications) {
    batch.set(doc(db, 'notifications', n.id), stripUndefined({ ...n }));
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `review_cycles/${cycle.id}`);
  }
}

export async function fsGenerateCycleEvaluations(params: {
  generatedReviews: LeaderReview[];
  auditLog: AuditLog;
}): Promise<void> {
  const { generatedReviews, auditLog } = params;
  const batch = writeBatch(db);
  for (const lr of generatedReviews) {
    batch.set(doc(db, 'leader_reviews', lr.id), stripUndefined({ ...lr }));
  }
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'leader_reviews');
  }
}

export async function fsUpdateReviewCycle(params: {
  cycleId: string;
  updates: Partial<
    Pick<ReviewCycle, 'status' | 'dueDate' | 'periodLabel' | 'shortLabel' | 'quarter'>
  >;
  auditLog: AuditLog;
}): Promise<void> {
  const { cycleId, updates, auditLog } = params;
  const batch = writeBatch(db);
  batch.update(doc(db, 'review_cycles', cycleId), stripUndefined(updates));
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `review_cycles/${cycleId}`);
  }
}

export async function fsHrUpdateEvaluation(params: {
  assessment?: SelfAssessment;
  mentorId?: string;
  leaderReview?: LeaderReview;
  notifications?: AppNotification[];
  auditLog: AuditLog;
}): Promise<void> {
  const { assessment, mentorId, leaderReview, notifications, auditLog } = params;
  const batch = writeBatch(db);

  if (assessment) {
    batch.set(
      doc(db, 'self_assessments', assessment.id),
      stripUndefined({
        ...assessment,
        mentorId: mentorId ?? leaderReview?.mentorId ?? 'u_alvaro',
      })
    );
  }

  if (leaderReview) {
    batch.set(
      doc(db, 'leader_reviews', leaderReview.id),
      stripUndefined({ ...leaderReview })
    );
  }

  if (notifications) {
    for (const notif of notifications) {
      batch.set(doc(db, 'notifications', notif.id), stripUndefined({ ...notif }));
    }
  }

  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      assessment
        ? `self_assessments/${assessment.id}`
        : leaderReview
          ? `leader_reviews/${leaderReview.id}`
          : `audit_logs/${auditLog.id}`
    );
  }
}
