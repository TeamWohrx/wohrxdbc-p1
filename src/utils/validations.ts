import { AreaName, MentorAssignment, RoleId, User, ValidationResult } from '../types/bdc';

/**
 * Validaciones del modelo de funciones, líderes y permisos de Wohrx BDC:
 * 1. Máximo 2 funciones por persona. No hay excepciones.
 * 2. La función Administrador no puede combinarse con ninguna otra y solo puede pertenecer a cuentas de sistema.
 * 3. Todo Colaborador tiene exactamente un líder asignado, y ese líder debe tener la función Líder.
 * 4. Nadie puede ser su propio líder. La cuenta Administrador no puede ser asignada como líder de nadie.
 * 5. No se puede quitar la función Líder a alguien que tenga colaboradores asignados sin reasignarlos antes.
 * 6. Mario es el único usuario que puede ser Líder sin ser Colaborador.
 * 7. La cuenta Administrador no puede modificar sus propias funciones ni permisos.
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

  // Regla 7: La cuenta Administrador no puede modificar sus propias funciones ni permisos
  if (targetUser.isSystemAccount || (actor?.isSystemAccount && actor.id === targetUser.id)) {
    return {
      ok: false,
      error: 'La cuenta Administrador no puede modificar sus propias funciones ni permisos.',
    };
  }

  // Regla 1: Máximo 2 funciones por persona (sin excepciones)
  if (uniqueRoles.length > 2) {
    const adminExtra =
      uniqueRoles.includes('admin') && !targetUser.isSystemAccount
        ? ' Además, la función Administrador es exclusiva de cuentas de sistema.'
        : '';
    return {
      ok: false,
      error: `Bloqueado: máximo 2 funciones por persona. No se pueden asignar ${uniqueRoles.length} funciones a ${targetUser.name}.${adminExtra}`,
    };
  }

  if (uniqueRoles.length === 0) {
    return {
      ok: false,
      error: `${targetUser.name} debe conservar al menos una función asignada.`,
    };
  }

  // Regla 2: Administrador solo en cuentas de sistema y nunca combinable
  if (uniqueRoles.includes('admin')) {
    if (!targetUser.isSystemAccount) {
      return {
        ok: false,
        error: `Bloqueado: la función Administrador es exclusiva de cuentas de sistema y no puede asignarse a ${targetUser.name}.`,
      };
    }
    if (uniqueRoles.length > 1) {
      return {
        ok: false,
        error: 'Bloqueado: la función Administrador no puede combinarse con Colaborador ni Líder.',
      };
    }
  }

  // Regla 6: Mario es el único usuario que puede ser Líder sin ser Colaborador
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

  // Mario tampoco puede perder su perfil exclusivo o volverse colaborador sin líder
  if (targetUser.allowLeaderOnly && uniqueRoles.includes('collaborator')) {
    return {
      ok: false,
      error: 'Mario está configurado como Líder sin autoevaluación y no puede asignarse como Colaborador.',
    };
  }

  // Regla 5: No se puede quitar la función Líder si tiene colaboradores asignados
  const hadLeader = targetUser.roles.includes('leader');
  const keepsLeader = uniqueRoles.includes('leader');
  if (hadLeader && !keepsLeader) {
    const directReports = mentorAssignments.filter(
      (m) => m.active && m.mentorId === targetUser.id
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
      error: 'La cuenta Administrador no puede tener líder asignado ni participar en evaluaciones.',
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

  // Regla 4: La cuenta Administrador nunca puede ser asignada como líder de nadie
  if (mentor.isSystemAccount || mentor.roles.includes('admin')) {
    return {
      ok: false,
      error: 'Bloqueado: la cuenta Administrador no puede ser asignada como líder de nadie.',
    };
  }

  // Regla 3: El líder debe tener la función Líder
  if (!mentor.roles.includes('leader') || !mentor.active) {
    return {
      ok: false,
      error: `Bloqueado: ${mentor.name} no tiene la función Líder activa y no puede ser asignado como líder.`,
    };
  }

  return { ok: true };
}

export function validateNewUserCreation(params: {
  name: string;
  email: string;
  area: AreaName | null;
  roles: RoleId[];
  mentorId?: string;
  existingUsers: User[];
}): ValidationResult {
  const { name, email, area, roles, mentorId, existingUsers } = params;
  const uniqueRoles = Array.from(new Set(roles));

  if (!name.trim() || !email.trim()) {
    return { ok: false, error: 'Completá nombre y correo electrónico.' };
  }

  if (existingUsers.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
    return { ok: false, error: 'Ya existe una cuenta registrada con ese correo electrónico.' };
  }

  // Regla 1: Máximo 2 funciones
  if (uniqueRoles.length > 2) {
    return {
      ok: false,
      error: 'Bloqueado: máximo 2 funciones por persona. No hay excepciones.',
    };
  }

  if (uniqueRoles.length === 0) {
    return { ok: false, error: 'Seleccioná al menos la función Colaborador.' };
  }

  // Regla 2: Administrador solo cuentas de sistema
  if (uniqueRoles.includes('admin')) {
    return {
      ok: false,
      error: 'Bloqueado: la función Administrador es exclusiva de cuentas de sistema y no puede asignarse a nuevas personas.',
    };
  }

  // Regla 6: Solo Mario puede ser Líder sin ser Colaborador
  if (uniqueRoles.includes('leader') && !uniqueRoles.includes('collaborator')) {
    return {
      ok: false,
      error: 'Bloqueado: solo Mario puede ser Líder sin ser Colaborador. Toda nueva persona debe tener la función Colaborador.',
    };
  }

  if (!area) {
    return { ok: false, error: 'Asigná un área de pertenencia para el nuevo colaborador.' };
  }

  // Regla 3 y 4: Todo colaborador debe tener exactamente un líder válido (no Administrador)
  const mentor = existingUsers.find((u) => u.id === mentorId);
  if (!mentor) {
    return {
      ok: false,
      error: 'Bloqueado: todo Colaborador debe tener exactamente un líder asignado.',
    };
  }

  if (mentor.isSystemAccount || mentor.roles.includes('admin')) {
    return {
      ok: false,
      error: 'Bloqueado: la cuenta Administrador no puede ser asignada como líder de nadie.',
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
