import { AreaName, MentorAssignment, RoleId, User, ValidationResult } from '../types/bdc';
import { normalizeLegajo, normalizeLegajoKey, validateLegajoFormat } from './legajos';
import { isPrimaryAdmin } from './permissions';

export function willExceedTwoRoles(roles: RoleId[]): boolean {
  return Array.from(new Set(roles)).length > 2;
}

/**
 * Validaciones del modelo de funciones, líderes y permisos de Wohrx BDC:
 * 1. Más de 2 funciones por persona requiere confirmación explícita del administrador en la interfaz.
 * 2. Solo el Administrador principal (cuenta de sistema) puede asignar o quitar permisos de Admin delegado.
 * 3. Todo Colaborador tiene exactamente un líder asignado, y ese líder debe tener la función Líder.
 * 4. Nadie puede ser su propio líder. La cuenta de sistema Administrador principal no puede ser líder de nadie.
 * 5. No se puede quitar la función Líder a alguien que tenga colaboradores asignados sin reasignarlos antes.
 * 6. Mario es el único usuario que puede ser Líder sin ser Colaborador.
 * 7. La cuenta Administrador principal no puede modificar sus propias funciones ni permisos.
 */
export function validateRoleChange(params: {
  actor: User | null | undefined;
  targetUser: User;
  nextRoles: RoleId[];
  mentorAssignments: MentorAssignment[];
  nextMentorId?: string;
  allUsers: User[];
}): ValidationResult {
  const { actor, targetUser, nextRoles, mentorAssignments, nextMentorId, allUsers } = params;
  const uniqueRoles = Array.from(new Set(nextRoles));
  const actorIsPrimaryAdmin = isPrimaryAdmin(actor);

  // Regla 7: La cuenta de sistema Administrador principal no puede ser editada en roles/permisos
  if (targetUser.isSystemAccount || (actor?.isSystemAccount && actor.id === targetUser.id)) {
    return {
      ok: false,
      error: 'La cuenta Administrador principal no puede modificar sus propias funciones ni permisos.',
    };
  }

  const hadAdmin = targetUser.roles.includes('admin');
  const wantsAdmin = uniqueRoles.includes('admin');
  const adminChanged = hadAdmin !== wantsAdmin;
  const rolesChanged =
    uniqueRoles.length !== targetUser.roles.length ||
    uniqueRoles.some((r) => !targetUser.roles.includes(r));

  // Regla 2: Solo el Administrador principal asigna/quita permisos de administrador o cambia roles de un admin delegado
  if (adminChanged && !actorIsPrimaryAdmin) {
    return {
      ok: false,
      error: 'Solo el Administrador principal puede asignar o quitar permisos de administrador.',
    };
  }

  if (hadAdmin && rolesChanged && !actorIsPrimaryAdmin) {
    return {
      ok: false,
      error: 'Solo el Administrador principal puede modificar las funciones de un administrador delegado.',
    };
  }

  if (uniqueRoles.length === 0) {
    return {
      ok: false,
      error: `${targetUser.name} debe conservar al menos una función asignada.`,
    };
  }

  // Regla 6: Mario es el único usuario que puede ser Líder sin ser Colaborador (puede combinar Líder + Admin delegado)
  if (
    uniqueRoles.includes('leader') &&
    !uniqueRoles.includes('collaborator') &&
    !targetUser.allowLeaderOnly
  ) {
    return {
      ok: false,
      error: `Bloqueado: solo Mario puede tener la función Líder sin ser Colaborador (${targetUser.name} debe conservar la función Colaborador).`,
    };
  }

  // Un usuario común no puede quedar únicamente con Admin delegado sin ser Colaborador
  if (
    !targetUser.allowLeaderOnly &&
    uniqueRoles.includes('admin') &&
    !uniqueRoles.includes('collaborator')
  ) {
    return {
      ok: false,
      error: `${targetUser.name} debe conservar la función Colaborador además de Admin delegado.`,
    };
  }

  // Mario tampoco puede volverse colaborador ni perder la función Líder
  if (targetUser.allowLeaderOnly && uniqueRoles.includes('collaborator')) {
    return {
      ok: false,
      error: 'Mario está configurado como Líder sin autoevaluación y no puede asignarse como Colaborador.',
    };
  }
  if (targetUser.allowLeaderOnly && !uniqueRoles.includes('leader')) {
    return {
      ok: false,
      error: 'Mario debe conservar la función Líder.',
    };
  }

  // Regla 5: No se puede quitar la función Líder si tiene colaboradores activos asignados
  const hadLeader = targetUser.roles.includes('leader');
  const keepsLeader = uniqueRoles.includes('leader');
  if (hadLeader && !keepsLeader) {
    const directReports = mentorAssignments.filter(
      (m) =>
        m.active &&
        m.mentorId === targetUser.id &&
        allUsers.some((u) => u.id === m.collaboratorId && u.active)
    );
    if (directReports.length > 0) {
      const names = directReports
        .map((m) => allUsers.find((u) => u.id === m.collaboratorId)?.name)
        .filter(Boolean)
        .join(', ');
      return {
        ok: false,
        error: `Bloqueado: no se puede quitar la función Líder a ${targetUser.name} porque lidera a ${directReports.length} persona(s) (${names}). Reasigná sus colaboradores antes.`,
      };
    }
  }

  // Regla 3: Si es Colaborador, debe tener un líder válido asignado
  if (uniqueRoles.includes('collaborator')) {
    const activeAssignment = mentorAssignments.find(
      (m) => m.active && m.collaboratorId === targetUser.id
    );
    const effectiveMentorId = nextMentorId ?? activeAssignment?.mentorId;
    if (!effectiveMentorId) {
      return {
        ok: false,
        error: `Bloqueado: todo Colaborador debe tener exactamente un líder asignado.`,
      };
    }
  }

  return { ok: true };
}

export function validateMentorAssignment(params: {
  collaborator: User | undefined;
  mentor: User | undefined;
}): ValidationResult {
  const { collaborator, mentor } = params;

  if (!collaborator) {
    return { ok: false, error: 'No se encontró el colaborador seleccionado.' };
  }

  if (collaborator.isSystemAccount) {
    return {
      ok: false,
      error: 'La cuenta Administrador principal no puede tener líder asignado ni participar en evaluaciones.',
    };
  }

  if (!collaborator.roles.includes('collaborator')) {
    return {
      ok: false,
      error: `${collaborator.name} no tiene función Colaborador y no requiere líder asignado.`,
    };
  }

  if (!mentor) {
    return {
      ok: false,
      error: `Bloqueado: todo Colaborador (${collaborator.name}) debe tener exactamente un líder asignado.`,
    };
  }

  // Regla 4: Nadie puede ser su propio líder
  if (collaborator.id === mentor.id) {
    return {
      ok: false,
      error: `Bloqueado: ${collaborator.name} no puede ser su propio líder.`,
    };
  }

  // Regla 4: La cuenta de sistema Administrador principal nunca puede ser asignada como líder
  if (mentor.isSystemAccount) {
    return {
      ok: false,
      error: 'Bloqueado: la cuenta Administrador principal no puede ser asignada como líder de nadie.',
    };
  }

  // Regla 3: El líder debe tener la función Líder activa
  if (!mentor.roles.includes('leader') || !mentor.active) {
    return {
      ok: false,
      error: `Bloqueado: ${mentor.name} no tiene la función Líder activa y no puede ser asignado como líder.`,
    };
  }

  return { ok: true };
}

export function validateUserLegajoUniqueness(params: {
  legajo: string;
  existingUsers: User[];
  ignoreUserId?: string;
}): ValidationResult {
  const { legajo, existingUsers, ignoreUserId } = params;
  const format = validateLegajoFormat(legajo);
  if (!format.ok) return format;

  const targetKey = normalizeLegajoKey(legajo);
  const conflict = existingUsers.find(
    (u) =>
      u.active &&
      u.id !== ignoreUserId &&
      u.legajo &&
      normalizeLegajoKey(u.legajo) === targetKey
  );
  if (conflict) {
    return {
      ok: false,
      error: `El legajo "${normalizeLegajo(legajo)}" ya está asignado a ${conflict.name}.`,
    };
  }
  return { ok: true };
}

export function validateNewUserCreation(params: {
  actor?: User | null;
  name: string;
  legajo?: string;
  email?: string;
  area: AreaName | null;
  roles: RoleId[];
  mentorId?: string;
  existingUsers: User[];
}): ValidationResult {
  const { actor, name, legajo, email, area, roles, mentorId, existingUsers } = params;
  const uniqueRoles = Array.from(new Set(roles));

  if (!name.trim()) {
    return { ok: false, error: 'Completá el nombre del integrante.' };
  }

  if (legajo !== undefined && legajo.trim().length > 0) {
    const legCheck = validateUserLegajoUniqueness({ legajo, existingUsers });
    if (!legCheck.ok) return legCheck;
  }

  const normalizedEmail = email?.trim().toLowerCase() ?? '';
  if (
    normalizedEmail &&
    normalizedEmail !== '-' &&
    existingUsers.some(
      (u) => u.active && u.email.toLowerCase() === normalizedEmail
    )
  ) {
    return { ok: false, error: 'Ya existe una cuenta registrada con ese correo electrónico.' };
  }

  if (uniqueRoles.length === 0) {
    return { ok: false, error: 'Seleccioná al menos la función Colaborador.' };
  }

  // Regla 2: Solo el Administrador principal puede asignar Admin delegado al crear una cuenta
  if (uniqueRoles.includes('admin') && !isPrimaryAdmin(actor)) {
    return {
      ok: false,
      error: 'Solo el Administrador principal puede asignar permisos de administrador.',
    };
  }

  // Regla 6: Solo Mario puede ser Líder sin ser Colaborador
  if (!uniqueRoles.includes('collaborator')) {
    return {
      ok: false,
      error: 'Toda nueva persona debe tener la función Colaborador.',
    };
  }

  if (!area) {
    return { ok: false, error: 'Asigná un área de pertenencia para el nuevo colaborador.' };
  }

  // Regla 3 y 4: Todo colaborador debe tener exactamente un líder válido (no cuenta de sistema)
  const mentor = existingUsers.find((u) => u.id === mentorId);
  if (!mentor) {
    return {
      ok: false,
      error: 'Bloqueado: todo Colaborador debe tener exactamente un líder asignado.',
    };
  }

  if (mentor.isSystemAccount) {
    return {
      ok: false,
      error: 'Bloqueado: la cuenta Administrador principal no puede ser asignada como líder de nadie.',
    };
  }

  if (!mentor.roles.includes('leader') || !mentor.active) {
    return {
      ok: false,
      error: `Bloqueado: ${mentor.name} no tiene la función Líder activa.`,
    };
  }

  return { ok: true };
}
