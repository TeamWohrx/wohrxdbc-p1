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
  UserCredential,
  WellbeingResponse,
  WohrxDatabaseState,
} from '../types/bdc';
import { createPasswordCredentialRecord } from '../utils/authCrypto';
import { DEFAULT_USER_LEGAJOS, normalizeLegajoKey } from '../utils/legajos';
import { INITIAL_WOHRX_DB, ROLES_SEED, USERS_SEED } from './seedData';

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

  const defaultCredInputs = seed.users
    .filter((u) => u.active && (Boolean(u.legajo) || u.id === 'u_mario'))
    .map((u) => ({
      userId: u.id,
      legajo: u.legajo ?? 'mario',
      plainPassword: '123456',
      updatedBy: 'system',
    }));

  const defaultCreds = await Promise.all(
    defaultCredInputs.map((input) => createPasswordCredentialRecord(input))
  );
  for (const cred of defaultCreds) {
    ops.push({
      path: `user_credentials/${cred.id}`,
      data: stripUndefined({ ...cred }),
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
          'Administrador inicializó el prototipo compartido Wohrx BDC en limpio (18 cuentas + BDC mensual v1.0).',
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
    userCredentials,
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
    safeGetDocs<UserCredential>(
      query(collection(db, 'user_credentials'), limit(250)),
      'user_credentials'
    ),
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
    userCredentials,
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

/**
 * Garantiza que:
 * 1) Exista la cuenta administrador y los legajos iniciales por defecto (sin asignar legajo a Mario).
 * 2) Las cuentas iniciales (administrador, Mario y los 16 integrantes con legajo) reciban su hash PBKDF2
 *    correspondiente a "123456" únicamente si todavía no tienen credencial en Firestore.
 *    Nunca sobrescribe contraseñas existentes ni guarda texto plano.
 */
export async function ensureDefaultCredentialsAndLegajos(
  state: WohrxDatabaseState
): Promise<WohrxDatabaseState> {
  const now = new Date().toISOString();
  let nextUsers = [...state.users];
  let nextCredentials = [...(state.userCredentials ?? [])];
  let nextMentorAssignments = [...state.mentorAssignments];
  const ops: Array<{ path: string; data: Record<string, unknown> }> = [];

  // Dar de baja en Firestore a u_jennifer y su asignación directa si todavía estuvieran activos
  const jenniferUser = nextUsers.find((u) => u.id === 'u_jennifer');
  if (jenniferUser?.active) {
    const deactivatedJennifer: User = { ...jenniferUser, active: false };
    nextUsers = nextUsers.map((u) => (u.id === 'u_jennifer' ? deactivatedJennifer : u));
    ops.push({
      path: 'users/u_jennifer',
      data: stripUndefined({ ...deactivatedJennifer, updatedAt: now }),
    });
  }
  nextMentorAssignments = nextMentorAssignments.map((ma) => {
    if (ma.collaboratorId === 'u_jennifer' && ma.active) {
      const deactivatedMa: MentorAssignment = { ...ma, active: false };
      ops.push({
        path: `mentor_assignments/${ma.id}`,
        data: stripUndefined({ ...deactivatedMa }),
      });
      return deactivatedMa;
    }
    return ma;
  });

  // Asegurar que exista la cuenta de sistema administrador si faltara en Firestore
  const adminSeed = USERS_SEED.find((u) => u.id === 'u_admin');
  if (adminSeed) {
    const existingAdminIdx = nextUsers.findIndex((u) => u.id === 'u_admin');
    if (existingAdminIdx < 0) {
      nextUsers.push(adminSeed);
      ops.push({
        path: `users/${adminSeed.id}`,
        data: stripUndefined({ ...adminSeed, updatedAt: now }),
      });
    } else if (!nextUsers[existingAdminIdx].legajo) {
      const updated = { ...nextUsers[existingAdminIdx], legajo: adminSeed.legajo };
      nextUsers[existingAdminIdx] = updated;
      ops.push({
        path: `users/${updated.id}`,
        data: stripUndefined({ ...updated, updatedAt: now }),
      });
    }
  }

  // Limpiar correos ficticios "@wohrx.com" o vacíos reemplazándolos por "-" (compatible con reglas de Firestore)
  const queuedUserWriteIds = new Set(
    ops
      .filter((op) => op.path.startsWith('users/'))
      .map((op) => op.path.slice('users/'.length))
  );

  nextUsers = nextUsers.map((u) => {
    const cleanEmail = (u.email ?? '').trim();
    const hasLegacyWohrxEmail = cleanEmail.toLowerCase().endsWith('@wohrx.com');
    if (cleanEmail && !hasLegacyWohrxEmail) return u;
    const sanitizedUser: User = { ...u, email: '-' };
    if (!queuedUserWriteIds.has(u.id)) {
      queuedUserWriteIds.add(u.id);
      ops.push({
        path: `users/${sanitizedUser.id}`,
        data: stripUndefined({ ...sanitizedUser, updatedAt: now }),
      });
    } else {
      const idx = ops.findIndex((op) => op.path === `users/${sanitizedUser.id}`);
      if (idx >= 0) {
        ops[idx] = {
          path: `users/${sanitizedUser.id}`,
          data: stripUndefined({ ...sanitizedUser, updatedAt: now }),
        };
      }
    }
    return sanitizedUser;
  });

  // Asegurar legajos por defecto para usuarios activos sin legajo (Mario permanece sin legajo)
  const usedLegajoKeys = new Set(
    nextUsers
      .filter((u) => u.active && u.legajo)
      .map((u) => normalizeLegajoKey(u.legajo!))
  );

  nextUsers = nextUsers.map((u) => {
    if (!u.active || u.legajo) return u;
    const defaultLegajo = DEFAULT_USER_LEGAJOS[u.id];
    if (!defaultLegajo) return u;
    const key = normalizeLegajoKey(defaultLegajo);
    if (usedLegajoKeys.has(key)) return u;
    usedLegajoKeys.add(key);
    const updatedUser: User = { ...u, legajo: defaultLegajo };
    const userPath = `users/${updatedUser.id}`;
    const existingOpIdx = ops.findIndex((op) => op.path === userPath);
    if (existingOpIdx >= 0) {
      ops[existingOpIdx] = {
        path: userPath,
        data: stripUndefined({ ...updatedUser, updatedAt: now }),
      };
    } else {
      ops.push({
        path: userPath,
        data: stripUndefined({ ...updatedUser, updatedAt: now }),
      });
    }
    return updatedUser;
  });

  // Crear credenciales iniciales ("123456" en hash PBKDF2-SHA256) solo si aún no existen
  const existingCredUserIds = new Set(nextCredentials.map((c) => c.userId));
  const pendingCredTargets: Array<{ userId: string; legajo: string }> = [];

  for (const u of nextUsers) {
    if (!u.active || existingCredUserIds.has(u.id)) continue;
    if (u.id === 'u_admin') {
      pendingCredTargets.push({ userId: u.id, legajo: u.legajo ?? 'administrador' });
    } else if (u.id === 'u_mario') {
      pendingCredTargets.push({ userId: u.id, legajo: u.legajo ?? 'mario' });
    } else if (DEFAULT_USER_LEGAJOS[u.id] && u.legajo) {
      pendingCredTargets.push({ userId: u.id, legajo: u.legajo });
    }
  }

  if (pendingCredTargets.length > 0) {
    const createdCreds = await Promise.all(
      pendingCredTargets.map((target) =>
        createPasswordCredentialRecord({
          userId: target.userId,
          legajo: target.legajo,
          plainPassword: '123456',
          updatedBy: 'system',
        })
      )
    );
    for (const cred of createdCreds) {
      nextCredentials.push(cred);
      ops.push({
        path: `user_credentials/${cred.id}`,
        data: stripUndefined({ ...cred }),
      });
    }
  }

  // Sincronizar legajo en user_credentials si cambió en el documento User
  nextCredentials = nextCredentials.map((cred) => {
    const user = nextUsers.find((u) => u.id === cred.userId);
    if (user?.legajo && normalizeLegajoKey(user.legajo) !== cred.legajo) {
      const synced = {
        ...cred,
        legajo: normalizeLegajoKey(user.legajo),
        updatedAt: now,
      };
      ops.push({
        path: `user_credentials/${synced.id}`,
        data: stripUndefined({ ...synced }),
      });
      return synced;
    }
    return cred;
  });

  if (ops.length > 0) {
    await commitChunkedWrites(ops);
  }

  return {
    ...state,
    users: [...nextUsers].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    userCredentials: nextCredentials,
    mentorAssignments: nextMentorAssignments,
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
  updatedCredential?: UserCredential;
  deactivatedAssignmentIds?: string[];
  nextAssignment?: MentorAssignment;
  updatedReviews?: LeaderReview[];
  auditLog: AuditLog;
}): Promise<void> {
  const {
    user,
    updatedCredential,
    deactivatedAssignmentIds,
    nextAssignment,
    updatedReviews,
    auditLog,
  } = params;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', user.id), stripUndefined({ ...user, updatedAt: now }));
  if (updatedCredential) {
    batch.set(
      doc(db, 'user_credentials', updatedCredential.id),
      stripUndefined({ ...updatedCredential })
    );
  }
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

export async function fsSaveUserCredential(params: {
  credential: UserCredential;
  auditLog: AuditLog;
}): Promise<void> {
  const { credential, auditLog } = params;
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'user_credentials', credential.id),
    stripUndefined({ ...credential })
  );
  batch.set(doc(db, 'audit_logs', auditLog.id), stripUndefined({ ...auditLog }));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_credentials/${credential.id}`);
  }
}

export async function fsBulkUpdateLegajos(params: {
  updatedUsers: User[];
  updatedCredentials: UserCredential[];
  auditLog: AuditLog;
}): Promise<void> {
  const { updatedUsers, updatedCredentials, auditLog } = params;
  const now = new Date().toISOString();
  const ops: Array<{ path: string; data: Record<string, unknown> }> = [];

  for (const u of updatedUsers) {
    ops.push({
      path: `users/${u.id}`,
      data: stripUndefined({ ...u, updatedAt: now }),
    });
  }
  for (const cred of updatedCredentials) {
    ops.push({
      path: `user_credentials/${cred.id}`,
      data: stripUndefined({ ...cred }),
    });
  }
  ops.push({
    path: `audit_logs/${auditLog.id}`,
    data: stripUndefined({ ...auditLog }),
  });

  await commitChunkedWrites(ops);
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
