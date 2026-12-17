import { AreaName, RoleId, User } from '../types/bdc';

export const HR_AREA: AreaName = 'RRHH y Operaciones';

export function hasRole(user: User | null | undefined, role: RoleId): boolean {
  if (!user) return false;
  return user.roles.includes(role);
}

export function isSystemAccount(user: User | null | undefined): boolean {
  return Boolean(user?.isSystemAccount);
}

/**
 * RR. HH. no es una función asignable: es un permiso automático para
 * todos los integrantes del área "RRHH y Operaciones". No cuenta para el límite de 2 funciones.
 */
export function hasHrPermissions(user: User | null | undefined): boolean {
  if (!user || user.isSystemAccount || !user.active) return false;
  return user.area === HR_AREA;
}

/**
 * Personas visibles en listados, organigramas, selectores y reportes (excluye la cuenta de sistema Administrador).
 */
export function isVisiblePerson(user: User | null | undefined): boolean {
  return Boolean(user && user.active && !user.isSystemAccount);
}

/**
 * Colaboradores que participan de autoevaluaciones BDC (excluye Administrador y Mario).
 */
export function isEvaluatedCollaborator(user: User | null | undefined): boolean {
  return Boolean(user && user.active && !user.isSystemAccount && hasRole(user, 'collaborator'));
}

/**
 * Usuarios elegibles para ser asignados como líderes (nunca la cuenta Administrador).
 */
export function canBeLeader(user: User | null | undefined): boolean {
  return Boolean(user && user.active && !user.isSystemAccount && hasRole(user, 'leader'));
}

/**
 * Acceso al contenido de evaluaciones (autoevaluación y devolución del supervisor):
 * - La cuenta de sistema Administrador principal NUNCA accede al contenido confidencial (solo ve estados).
 * - RR. HH. (área RRHH y Operaciones) puede consultar autoevaluaciones y evaluaciones de supervisores de colaboradores en su ámbito, reabrirlas y corregir errores con registro obligatorio.
 * - El Líder ve únicamente a sus colaboradores directos.
 * - El Colaborador ve únicamente su propia información.
 */
export function canViewPerformanceEvaluation(
  viewer: User,
  targetUserId: string,
  assignedDirectCollaboratorIds: string[]
): boolean {
  if (isSystemAccount(viewer)) return false;
  if (hasHrPermissions(viewer)) return true;
  if (viewer.id === targetUserId && hasRole(viewer, 'collaborator')) return true;
  if (hasRole(viewer, 'leader') && assignedDirectCollaboratorIds.includes(targetUserId)) {
    return true;
  }
  return false;
}

/**
 * Aislamiento de Bienestar y Satisfacción:
 * - SOLO la persona y su líder DIRECTO pueden ver las respuestas de bienestar personal.
 * - Nunca Administrador ni RR. HH. (salvo si es líder directo de esa persona).
 */
export function canViewWellbeing(
  viewer: User,
  targetUserId: string,
  directMentorId: string | undefined
): boolean {
  if (isSystemAccount(viewer)) return false;
  if (viewer.id === targetUserId && hasRole(viewer, 'collaborator')) return true;
  if (hasRole(viewer, 'leader') && directMentorId === viewer.id) return true;
  return false;
}

export function canEditLeaderReview(
  viewer: User,
  targetUserId: string,
  directMentorId: string | undefined
): boolean {
  if (isSystemAccount(viewer) || viewer.id === targetUserId) return false;
  return hasRole(viewer, 'leader') && directMentorId === viewer.id;
}

/**
 * Reportes y gestión RR. HH. (área RRHH y Operaciones).
 */
export function canAccessGeneralReports(viewer: User): boolean {
  return hasHrPermissions(viewer);
}

export function canAccessHrWorkspace(viewer: User | null | undefined): boolean {
  return hasHrPermissions(viewer);
}

export function canSwitchEvaluationPeriod(viewer: User | null | undefined): boolean {
  return Boolean(viewer && viewer.active && (hasRole(viewer, 'admin') || hasHrPermissions(viewer)));
}

export function canManageEvaluationsAsHr(viewer: User | null | undefined): boolean {
  return hasHrPermissions(viewer);
}

export function canManageSupervisors(viewer: User | null | undefined): boolean {
  return Boolean(
    viewer && viewer.active && (hasRole(viewer, 'admin') || hasHrPermissions(viewer))
  );
}

export function canManageCyclesAndTemplates(viewer: User | null | undefined): boolean {
  return Boolean(
    viewer && viewer.active && (isPrimaryAdmin(viewer) || hasHrPermissions(viewer))
  );
}

export function isPrimaryAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.active && user.isSystemAccount && hasRole(user, 'admin'));
}

export function isDelegatedAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.active && !user.isSystemAccount && hasRole(user, 'admin'));
}

export function canAccessAdmin(viewer: User | null | undefined): boolean {
  return Boolean(viewer && viewer.active && hasRole(viewer, 'admin'));
}

export function canManageAdminPermissions(viewer: User | null | undefined): boolean {
  return isPrimaryAdmin(viewer);
}

export function canDeleteCollaborators(viewer: User | null | undefined): boolean {
  return isPrimaryAdmin(viewer);
}

export function canManageForms(viewer: User | null | undefined): boolean {
  return isPrimaryAdmin(viewer);
}

export function canViewHrReportsInAdmin(viewer: User | null | undefined): boolean {
  return isPrimaryAdmin(viewer);
}

export function canViewPermissionAudit(viewer: User | null | undefined): boolean {
  return isPrimaryAdmin(viewer);
}

export const ROLE_LABELS: Record<RoleId, string> = {
  collaborator: 'Colaborador',
  leader: 'Líder',
  admin: 'Admin delegado',
};

export function getRoleDisplayLabel(role: RoleId, user?: User | null): string {
  if (role === 'admin' && user?.isSystemAccount) {
    return 'Administrador principal';
  }
  return ROLE_LABELS[role];
}

export function formatUserFunctions(user: User): string {
  const base = user.roles.map((r) => getRoleDisplayLabel(r, user)).join(' + ');
  if (hasHrPermissions(user)) {
    return `${base} · Permiso RR. HH.`;
  }
  return base;
}

export function getAuditActorName(actor: User | undefined, fallbackId: string): string {
  if (!actor) return fallbackId === 'u_admin' ? 'Administrador principal' : fallbackId;
  if (actor.isSystemAccount) return 'Administrador principal';
  return actor.name;
}
