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
  return Boolean(user && !user.isSystemAccount);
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
 * Acceso al contenido individual de una evaluación de desempeño:
 * - La cuenta Administrador NUNCA accede al contenido confidencial (solo ve estados).
 * - RR. HH. NO lee el contenido individual, salvo si además es líder directo de esa persona.
 * - El Líder ve ÚNICAMENTE a sus colaboradores DIRECTOS (sin herencia jerárquica).
 * - El Colaborador ve únicamente su propia información.
 */
export function canViewPerformanceEvaluation(
  viewer: User,
  targetUserId: string,
  assignedDirectCollaboratorIds: string[]
): boolean {
  if (isSystemAccount(viewer)) return false;
  if (viewer.id === targetUserId && hasRole(viewer, 'collaborator')) return true;
  if (hasRole(viewer, 'leader') && assignedDirectCollaboratorIds.includes(targetUserId)) {
    return true;
  }
  return false;
}

/**
 * Aislamiento de Bienestar y Satisfacción:
 * - SOLO la persona y su líder DIRECTO pueden ver las respuestas de bienestar.
 * - Nunca Administrador, nunca RR. HH. (salvo si es líder directo de esa persona).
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
 * Reportes generales y gestión operativa RR. HH.:
 * - Exclusivo para miembros de "RRHH y Operaciones".
 * - Mario (solo Líder) y Administrador (cuenta de sistema) NO tienen dashboard general de contenido.
 */
export function canAccessGeneralReports(viewer: User): boolean {
  return hasHrPermissions(viewer);
}

export function canAccessAdmin(viewer: User): boolean {
  return Boolean(viewer && viewer.isSystemAccount && hasRole(viewer, 'admin'));
}

export const ROLE_LABELS: Record<RoleId, string> = {
  collaborator: 'Colaborador',
  leader: 'Líder',
  admin: 'Administrador',
};

export function formatUserFunctions(user: User): string {
  const base = user.roles.map((r) => ROLE_LABELS[r]).join(' + ');
  if (hasHrPermissions(user)) {
    return `${base} · Permiso RR. HH.`;
  }
  return base;
}

export function getAuditActorName(actor: User | undefined, fallbackId: string): string {
  if (!actor) return fallbackId === 'u_admin' ? 'Administrador' : fallbackId;
  if (actor.isSystemAccount) return 'Administrador';
  return actor.name;
}
