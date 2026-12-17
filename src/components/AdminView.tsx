import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  FileUp,
  History,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { AreaName, AuditLog, HrReportPayload, RoleId, User } from '../types/bdc';
import {
  buildLegajoImportPreview,
  INITIAL_WOHRX_LEGAJOS_TEXT,
  LegajoImportPreviewItem,
  normalizeLegajo,
  normalizeLegajoKey,
  parseLegajoImportText,
  validateLegajoFormat,
} from '../utils/legajos';
import { CycleManagementPanel } from './CycleManagementPanel';
import { TemplateAdminPanel } from './TemplateAdminPanel';
import {
  ALL_AREAS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  formatShortDate,
  formatTimeOnly,
} from '../utils/calculations';
import { exportGeneralCsv, exportGeneralPdf } from '../utils/exports';
import {
  HR_AREA,
  ROLE_LABELS,
  canAccessAdmin,
  canBeLeader,
  canDeleteCollaborators,
  canManageAdminPermissions,
  canManageForms,
  canViewHrReportsInAdmin,
  canViewPermissionAudit,
  getRoleDisplayLabel,
  hasHrPermissions,
  isDelegatedAdmin,
  isPrimaryAdmin,
  isVisiblePerson,
} from '../utils/permissions';
import { willExceedTwoRoles } from '../utils/validations';

export type AdminTab = 'users' | 'cycles' | 'forms' | 'reports' | 'audit';
type AuditCategory = 'all' | 'permissions' | 'users' | 'config' | 'reports' | 'tracking';

interface AdminViewProps {
  activeTab?: AdminTab;
  onSelectTab?: (tab: AdminTab) => void;
}

const ALL_ROLES: RoleId[] = ['collaborator', 'leader', 'admin'];

const SECTION_HEADERS: Record<AdminTab, { title: string; subtitle: string }> = {
  users: {
    title: 'Usuarios y líderes',
    subtitle: 'Gestión de integrantes, correos, áreas, funciones y asignaciones de líder directo.',
  },
  cycles: {
    title: 'Períodos y estados',
    subtitle: 'Apertura y cierre de ciclos BDC, fechas límite y seguimiento operativo sin contenido confidencial.',
  },
  forms: {
    title: 'Formularios y preguntas',
    subtitle: 'Configuración versionada de secciones, consignas, escalas de puntuación y vista previa.',
  },
  reports: {
    title: 'Reportes de RR. HH.',
    subtitle: 'Reportes agregados enviados por RRHH y Operaciones (respeta privacidad <3 personas y excluye bienestar).',
  },
  audit: {
    title: 'Auditoría del sistema',
    subtitle: 'Historial ordenado de cambios administrativos, reportes de RR. HH. y cierres relevantes.',
  },
};

function parseHrReportPayload(raw: string): HrReportPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<HrReportPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.areaTrends)) {
      return null;
    }
    return parsed as HrReportPayload;
  } catch {
    return null;
  }
}

function isPermissionAuditLog(log: AuditLog): boolean {
  if (
    log.action === 'grant_admin' ||
    log.action === 'revoke_admin' ||
    log.action === 'update_roles_permissions'
  ) {
    return true;
  }
  if (log.action === 'create_user' && (log.newValue ?? '').includes('Admin delegado')) {
    return true;
  }
  return false;
}

function getAuditCategory(
  log: AuditLog
): Exclude<AuditCategory, 'all'> {
  if (isPermissionAuditLog(log)) return 'permissions';
  const { entityType } = log;
  if (entityType === 'user' || entityType === 'mentor_assignment') return 'users';
  if (entityType === 'review_cycle' || entityType === 'form_template' || entityType === 'scale') {
    return 'config';
  }
  if (entityType === 'hr_report') return 'reports';
  return 'tracking';
}

const AUDIT_ENTITY_LABELS: Record<
  AuditLog['entityType'],
  { label: string; badgeClass: string }
> = {
  user: { label: 'Usuarios', badgeClass: 'bg-blue-50 text-[#0b4da2] border-blue-200' },
  mentor_assignment: { label: 'Líder directo', badgeClass: 'bg-blue-50 text-[#0b4da2] border-blue-200' },
  review_cycle: { label: 'Períodos', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  form_template: { label: 'Formularios', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  scale: { label: 'Escalas', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  hr_report: { label: 'Reporte RR. HH.', badgeClass: 'bg-pink-50 text-pink-800 border-pink-200' },
  self_assessment: { label: 'Autoevaluación', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  leader_review: { label: 'Revisión líder', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  objective: { label: 'Objetivos', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  commitment: { label: 'Compromisos', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function formatAuditActionLabel(action: string): string {
  const map: Record<string, string> = {
    create: 'Alta',
    create_user: 'Alta de colaborador',
    update: 'Actualización',
    generate_password: 'Contraseña generada',
    regenerate_password: 'Contraseña regenerada',
    bulk_import_legajos: 'Carga de legajos',
    grant_admin: 'Permiso Admin asignado',
    revoke_admin: 'Permiso Admin quitado',
    update_roles_permissions: 'Cambio de permisos',
    delete_user: 'Baja de colaborador',
    assign_mentor: 'Asignación',
    reassign_mentor: 'Reasignación de líder',
    publish_version: 'Nueva versión',
    create_version: 'Nueva versión de plantilla',
    create_scale: 'Nuevo criterio/escala',
    update_scale: 'Criterio/escala editado',
    create_cycle: 'Apertura de ciclo',
    update_cycle_config: 'Configuración de ciclo',
    generate_evaluations: 'Generación de evaluaciones',
    cycle_abierto: 'Ciclo abierto',
    cycle_cerrado: 'Ciclo cerrado',
    update_due_date: 'Fecha límite',
    generate_hr_report: 'Envío a Administración',
    hr_reopen_evaluation: 'Reapertura RR. HH.',
    hr_correct_self_assessment: 'Corrección autoevaluación (RR. HH.)',
    hr_correct_leader_review: 'Corrección supervisor (RR. HH.)',
    hr_toggle_leader: 'Supervisor habilitado/deshabilitado (RR. HH.)',
    submit: 'Enviada',
    status_autoevaluacion_enviada: 'Autoevaluación lista',
    status_en_revision_lider: 'En revisión',
    status_reunion_realizada: 'Reunión 1:1 realizada',
    status_cerrado: 'BDC cerrado',
    create_objective: 'Nuevo objetivo',
    agree_objective: 'Objetivo acordado',
    update_objective: 'Estado de objetivo',
    update_commitment: 'Cambio en compromiso',
  };
  return map[action] ?? action.replace(/_/g, ' ');
}

export const AdminView: React.FC<AdminViewProps> = ({ activeTab, onSelectTab }) => {
  const {
    db,
    currentUser,
    getMentorOf,
    createUser,
    updateUserAccess,
    generateUserPassword,
    bulkImportLegajos,
    deleteUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useBdc();

  const tab: AdminTab = activeTab ?? 'users';
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Modal de edición integral de colaborador
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editName, setEditName] = useState('');
  const [editLegajo, setEditLegajo] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editArea, setEditArea] = useState<AreaName>('Tecnología y Proyectos Digitales');
  const [editMentorId, setEditMentorId] = useState('');
  const [editRoles, setEditRoles] = useState<RoleId[]>(['collaborator']);
  const [editProjects, setEditProjects] = useState('');
  const [editError, setEditError] = useState('');

  // Confirmación sutil para borrar colaborador
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Buscador y filtros de Usuarios y líderes
  const [userSearch, setUserSearch] = useState('');
  const [userAreaFilter, setUserAreaFilter] = useState<'all' | 'no_area' | AreaName>('all');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | RoleId>('all');

  // Nuevo usuario
  const [showNewUser, setShowNewUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLegajo, setNewLegajo] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newArea, setNewArea] = useState<AreaName>('Tecnología y Proyectos Digitales');
  const [newRoles, setNewRoles] = useState<RoleId[]>(['collaborator']);
  const [newProjects, setNewProjects] = useState('Portal Clientes');
  const [newMentorId, setNewMentorId] = useState('u_alvaro');

  // Contraseña generada (se muestra una sola vez)
  const [generatingPasswordForId, setGeneratingPasswordForId] = useState<string | null>(null);
  const [generatedPasswordModal, setGeneratedPasswordModal] = useState<{
    userName: string;
    legajo: string;
    password: string;
    copied: boolean;
  } | null>(null);

  // Importador masivo de legajos (solo Administrador principal)
  const [showLegajoImporter, setShowLegajoImporter] = useState(false);
  const [legajoImportText, setLegajoImportText] = useState('');
  const [importPreviewItems, setImportPreviewItems] = useState<
    Array<LegajoImportPreviewItem & { resolvedUserId: string; editedLegajo: string }>
  >([]);
  const [importerError, setImporterError] = useState('');

  // Confirmación cuando una persona supera 2 funciones asignadas
  const [pendingRoleConfirm, setPendingRoleConfirm] = useState<{
    mode: 'create' | 'edit';
    userName: string;
    roles: RoleId[];
  } | null>(null);

  // Reportes RR. HH. recibidos
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // Filtros de auditoría (categoría, persona, fechas y texto)
  const [auditCategory, setAuditCategory] = useState<AuditCategory>('all');
  const [auditPersonFilter, setAuditPersonFilter] = useState<string>('all');
  const [auditDateFrom, setAuditDateFrom] = useState<string>('');
  const [auditDateTo, setAuditDateTo] = useState<string>('');
  const [auditSearch, setAuditSearch] = useState('');

  const hrReports = useMemo(() => {
    if (!currentUser) return [];
    return db.notifications
      .filter((n) => n.type === 'hr_report' && n.userId === currentUser.id)
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }, [db.notifications, currentUser]);

  const selectedReportNotif = useMemo(() => {
    if (hrReports.length === 0) return null;
    return hrReports.find((r) => r.id === selectedReportId) ?? hrReports[0];
  }, [hrReports, selectedReportId]);

  const selectedReportPayload = useMemo(() => {
    if (!selectedReportNotif) return null;
    return parseHrReportPayload(selectedReportNotif.emailPreview);
  }, [selectedReportNotif]);

  const canSeePermissionAudit = canViewPermissionAudit(currentUser);

  const visibleAuditLogs = useMemo(() => {
    if (canSeePermissionAudit) return db.auditLogs;
    return db.auditLogs.filter((log) => !isPermissionAuditLog(log));
  }, [db.auditLogs, canSeePermissionAudit]);

  const auditCounts = useMemo(() => {
    let permissions = 0;
    let users = 0;
    let config = 0;
    let reports = 0;
    let tracking = 0;
    for (const log of visibleAuditLogs) {
      const cat = getAuditCategory(log);
      if (cat === 'permissions') permissions += 1;
      else if (cat === 'users') users += 1;
      else if (cat === 'config') config += 1;
      else if (cat === 'reports') reports += 1;
      else tracking += 1;
    }
    return { total: visibleAuditLogs.length, permissions, users, config, reports, tracking };
  }, [visibleAuditLogs]);

  const auditPeopleOptions = useMemo(() => {
    return db.users
      .filter((u) => u.active)
      .map((u) => ({
        id: u.id,
        name: u.isSystemAccount ? 'Administrador principal' : u.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [db.users]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const selectedPerson =
      auditPersonFilter === 'all'
        ? undefined
        : auditPeopleOptions.find((p) => p.id === auditPersonFilter);
    const selectedPersonLower = selectedPerson?.name.toLowerCase() ?? '';

    return visibleAuditLogs.filter((log) => {
      if (auditCategory !== 'all' && getAuditCategory(log) !== auditCategory) {
        return false;
      }
      if (auditPersonFilter !== 'all') {
        const matchesPerson =
          log.actorId === auditPersonFilter ||
          log.entityId === auditPersonFilter ||
          (selectedPersonLower !== '' &&
            (log.actorName.toLowerCase().includes(selectedPersonLower) ||
              log.summary.toLowerCase().includes(selectedPersonLower)));
        if (!matchesPerson) return false;
      }
      const logDate = log.timestamp.slice(0, 10);
      if (auditDateFrom && logDate < auditDateFrom) {
        return false;
      }
      if (auditDateTo && logDate > auditDateTo) {
        return false;
      }
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        (log.previousValue ?? '').toLowerCase().includes(q) ||
        (log.newValue ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    visibleAuditLogs,
    auditCategory,
    auditPersonFilter,
    auditPeopleOptions,
    auditDateFrom,
    auditDateTo,
    auditSearch,
  ]);

  if (!currentUser || !canAccessAdmin(currentUser)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
        <div className="flex items-center gap-2 text-[#0f2a5c]">
          <Shield className="w-5 h-5 text-[#0b4da2]" />
          <h2 className="text-base font-semibold">Acceso exclusivo para Administración</h2>
        </div>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Esta sección está reservada para el Administrador principal o usuarios con permisos administrativos delegados.
        </p>
      </div>
    );
  }

  const primaryAdmin = isPrimaryAdmin(currentUser);
  const delegatedAdmin = isDelegatedAdmin(currentUser);
  const canAssignAdmin = canManageAdminPermissions(currentUser);
  const canDelete = canDeleteCollaborators(currentUser);
  const canAccessForms = canManageForms(currentUser);
  const canAccessReports = canViewHrReportsInAdmin(currentUser);

  // Personas visibles (activas — NUNCA aparece la cuenta de sistema Administrador)
  const visiblePeople = db.users.filter(isVisiblePerson);
  // Líderes elegibles (solo personas con función Líder activa — NUNCA Administrador)
  const leadersPool = db.users.filter(canBeLeader);

  const filteredPeople = visiblePeople.filter((u) => {
    if (userAreaFilter === 'no_area') {
      if (u.area !== null) return false;
    } else if (userAreaFilter !== 'all') {
      if (u.area !== userAreaFilter) return false;
    }

    if (userRoleFilter !== 'all' && !u.roles.includes(userRoleFilter)) {
      return false;
    }

    const q = userSearch.trim().toLowerCase();
    if (!q) return true;

    const mentorName = getMentorOf(u.id)?.name.toLowerCase() ?? '';
    return (
      u.name.toLowerCase().includes(q) ||
      (u.legajo ?? '').toLowerCase().includes(q) ||
      u.title.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.area ?? '').toLowerCase().includes(q) ||
      mentorName.includes(q) ||
      u.projects.some((p) => p.toLowerCase().includes(q))
    );
  });

  const hasActiveUserFilters =
    userSearch.trim() !== '' || userAreaFilter !== 'all' || userRoleFilter !== 'all';

  const credentialByUserId = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const cred of db.userCredentials ?? []) {
      map.set(cred.userId, true);
    }
    return map;
  }, [db.userCredentials]);

  const clearFeedback = () => {
    setActionError('');
    setActionSuccess('');
  };

  const handleGeneratePassword = async (u: User) => {
    clearFeedback();
    setGeneratingPasswordForId(u.id);
    try {
      const res = await generateUserPassword(u.id);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      setGeneratedPasswordModal({
        userName: res.userName,
        legajo: res.legajo,
        password: res.password,
        copied: false,
      });
      setActionSuccess(
        `Se generó una nueva contraseña para ${res.userName} (legajo ${res.legajo}).`
      );
    } finally {
      setGeneratingPasswordForId(null);
    }
  };

  const handleCopyGeneratedPassword = async (onlyPassword = false) => {
    if (!generatedPasswordModal) return;
    const text = onlyPassword
      ? generatedPasswordModal.password
      : `Legajo: ${generatedPasswordModal.legajo}\nContraseña: ${generatedPasswordModal.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setGeneratedPasswordModal((prev) => (prev ? { ...prev, copied: true } : prev));
    } catch {
      setActionError('No se pudo copiar al portapapeles. Copiala manualmente desde el cuadro.');
    }
  };

  const handleRunLegajoPreview = (rawInput?: string) => {
    setImporterError('');
    const sourceText = rawInput ?? legajoImportText;
    const parsed = parseLegajoImportText(sourceText);
    if (parsed.length === 0) {
      setImportPreviewItems([]);
      setImporterError('Pegá o cargá al menos una fila con nombre y número de legajo.');
      return;
    }
    const preview = buildLegajoImportPreview(parsed, db.users);
    setImportPreviewItems(
      preview.map((item) => ({
        ...item,
        resolvedUserId: item.matchedUserId ?? '',
        editedLegajo: item.legajo,
      }))
    );
  };

  const handleLegajoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setLegajoImportText(content);
    handleRunLegajoPreview(content);
    e.target.value = '';
  };

  const previewRowAnalysis = useMemo(() => {
    const legajoCounts = new Map<string, number>();
    const userCounts = new Map<string, number>();

    for (const row of importPreviewItems) {
      if (!row.resolvedUserId) continue;
      const key = normalizeLegajoKey(row.editedLegajo);
      if (key) legajoCounts.set(key, (legajoCounts.get(key) ?? 0) + 1);
      userCounts.set(row.resolvedUserId, (userCounts.get(row.resolvedUserId) ?? 0) + 1);
    }

    const assignedUserIds = new Set(
      importPreviewItems.map((r) => r.resolvedUserId).filter(Boolean)
    );

    return importPreviewItems.map((row) => {
      if (!row.resolvedUserId) {
        return {
          error:
            row.status === 'invalid'
              ? row.reason ?? 'Formato de legajo inválido'
              : row.status === 'ambiguous'
                ? 'Seleccioná a qué integrante corresponde'
                : 'Sin asignar (se omitirá si lo dejás así)',
          isBlocking: false,
        };
      }
      const fmt = validateLegajoFormat(row.editedLegajo);
      if (!fmt.ok) {
        return { error: fmt.error, isBlocking: true };
      }
      const key = normalizeLegajoKey(row.editedLegajo);
      if ((legajoCounts.get(key) ?? 0) > 1) {
        return { error: `Legajo "${row.editedLegajo}" repetido en esta carga.`, isBlocking: true };
      }
      if ((userCounts.get(row.resolvedUserId) ?? 0) > 1) {
        return { error: 'Este integrante está asignado en más de una fila.', isBlocking: true };
      }
      const externalOwner = db.users.find(
        (u) =>
          u.active &&
          !assignedUserIds.has(u.id) &&
          u.id !== row.resolvedUserId &&
          u.legajo &&
          normalizeLegajoKey(u.legajo) === key
      );
      if (externalOwner) {
        return {
          error: `El legajo "${row.editedLegajo}" ya pertenece a ${externalOwner.name}.`,
          isBlocking: true,
        };
      }
      return { error: null, isBlocking: false };
    });
  }, [importPreviewItems, db.users]);

  const hasBlockingPreviewError = previewRowAnalysis.some((a) => a.isBlocking);
  const readyAssignmentsCount = importPreviewItems.filter(
    (r, idx) => Boolean(r.resolvedUserId) && !previewRowAnalysis[idx]?.isBlocking
  ).length;

  const handleConfirmBulkLegajos = () => {
    setImporterError('');
    clearFeedback();
    if (hasBlockingPreviewError) {
      setImporterError('Corregí los conflictos marcados en rojo antes de guardar.');
      return;
    }
    const assignments = importPreviewItems
      .filter((r) => Boolean(r.resolvedUserId))
      .map((r) => ({
        userId: r.resolvedUserId,
        legajo: normalizeLegajo(r.editedLegajo),
      }));

    if (assignments.length === 0) {
      setImporterError('Asigná al menos un integrante antes de guardar.');
      return;
    }

    const res = bulkImportLegajos(assignments);
    if (!res.ok) {
      setImporterError(res.error);
      return;
    }
    setActionSuccess(`Se guardaron los legajos de ${assignments.length} integrante(s) en Firestore.`);
    setShowLegajoImporter(false);
    setImportPreviewItems([]);
    setLegajoImportText('');
  };

  const executeCreateUser = () => {
    clearFeedback();
    const result = createUser({
      name: newName,
      legajo: primaryAdmin ? newLegajo : undefined,
      email: newEmail,
      title: newTitle || 'Integrante',
      area: newArea,
      roles: newRoles,
      projects: newProjects
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
      mentorId: newMentorId,
    });
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    setActionSuccess(`Se creó la cuenta de ${newName.trim()} y quedó registrada en auditoría.`);
    setNewName('');
    setNewLegajo('');
    setNewEmail('');
    setNewTitle('');
    setNewRoles(['collaborator']);
    setShowNewUser(false);
    setPendingRoleConfirm(null);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (willExceedTwoRoles(newRoles)) {
      setPendingRoleConfirm({
        mode: 'create',
        userName: newName.trim() || 'el nuevo integrante',
        roles: Array.from(new Set(newRoles)),
      });
      return;
    }
    executeCreateUser();
  };

  const openEditUserModal = (u: User) => {
    clearFeedback();
    setConfirmDeleteUserId(null);
    setEditError('');
    setEditingUser(u);
    setEditName(u.name);
    setEditLegajo(u.legajo ?? '');
    setEditTitle(u.title);
    setEditEmail(u.email);
    setEditArea(u.area ?? ALL_AREAS[0]);
    const currentMentor = getMentorOf(u.id);
    const fallbackLeader = leadersPool.find((l) => l.id !== u.id)?.id ?? '';
    setEditMentorId(currentMentor?.id ?? fallbackLeader);
    setEditRoles(u.roles);
    setEditProjects(u.projects.join(', '));
  };

  const executeSaveEditedUser = () => {
    if (!editingUser) return;
    setEditError('');
    clearFeedback();

    const parsedProjects = editProjects
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const res = updateUserAccess({
      userId: editingUser.id,
      name: editName,
      legajo: primaryAdmin ? editLegajo : undefined,
      title: editTitle,
      email: editEmail,
      roles: editRoles,
      area: editingUser.allowLeaderOnly ? null : editArea,
      projects: parsedProjects,
      mentorId:
        !editingUser.allowLeaderOnly && editRoles.includes('collaborator')
          ? editMentorId
          : undefined,
      active: editingUser.active,
    });

    setPendingRoleConfirm(null);
    if (!res.ok) {
      setEditError(res.error);
      return;
    }

    setActionSuccess(
      `Se actualizaron los datos de ${editName.trim()} y quedó registrado en auditoría.`
    );
    setEditingUser(null);
  };

  const handleSaveEditedUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError('');
    clearFeedback();
    if (willExceedTwoRoles(editRoles)) {
      setPendingRoleConfirm({
        mode: 'edit',
        userName: editName.trim() || editingUser.name,
        roles: Array.from(new Set(editRoles)),
      });
      return;
    }
    executeSaveEditedUser();
  };

  const handleConfirmDeleteUser = (u: User) => {
    clearFeedback();
    const res = deleteUser(u.id);
    setConfirmDeleteUserId(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setActionSuccess(
      `${u.name} fue eliminado de los listados activos y quedó trazado en auditoría.`
    );
  };

  const headerInfo = SECTION_HEADERS[tab];

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-md border ${
                primaryAdmin
                  ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
              }`}
            >
              {primaryAdmin ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-pink-400" />
                  <span>Administrador principal · Permisos completos</span>
                </>
              ) : (
                <>
                  <Shield className="w-3.5 h-3.5" />
                  <span>Administrador delegado · Permisos limitados</span>
                </>
              )}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#0f2a5c] mt-2">{headerInfo.title}</h1>
          <p className="text-xs text-slate-500 mt-1">{headerInfo.subtitle}</p>
        </div>
      </div>

      {/* Mensajes de validación o confirmación */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* TAB 1: USUARIOS, FUNCIONES Y LÍDER DIRECTO */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 tabular-nums">
              {visiblePeople.length} personas activas registradas en Wohrx
            </p>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
              {primaryAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLegajoImporter((s) => !s);
                    setImporterError('');
                    clearFeedback();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0f2a5c] bg-white hover:bg-blue-50 border border-slate-300 rounded-lg whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0b4da2]" />
                  <span>Importar legajos</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowNewUser((s) => !s);
                  clearFeedback();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo usuario</span>
              </button>
            </div>
          </div>

          {primaryAdmin && showLegajoImporter && (
            <section className="bg-white border border-blue-200 rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0f2a5c]">
                    Carga masiva de legajos (vista previa antes de guardar)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pegá el listado (Nombre y Legajo) o subí un CSV/TXT. Emparejamos por nombre ignorando tildes, mayúsculas y orden Nombre/Apellido.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLegajoImportText(INITIAL_WOHRX_LEGAJOS_TEXT);
                      handleRunLegajoPreview(INITIAL_WOHRX_LEGAJOS_TEXT);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-[#0b4da2] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                  >
                    Cargar listado Wohrx (16)
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Subir CSV / TXT</span>
                    <input
                      type="file"
                      accept=".csv,.tsv,.txt"
                      onChange={(e) => void handleLegajoFileUpload(e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <textarea
                rows={5}
                value={legajoImportText}
                onChange={(e) => setLegajoImportText(e.target.value)}
                placeholder={'Ejemplo:\nCamila Correa\tWHX4817\nWunkhaus Martín\tWHX2649'}
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
              />

              {importerError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{importerError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleRunLegajoPreview()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
                >
                  Previsualizar emparejamiento
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLegajoImporter(false);
                    setImportPreviewItems([]);
                    setImporterError('');
                  }}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cerrar
                </button>
              </div>

              {importPreviewItems.length > 0 && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                        {importPreviewItems.filter((r) => r.status === 'matched').length} emparejado(s)
                      </span>
                      {importPreviewItems.some(
                        (r) => r.status === 'unmatched' || r.status === 'ambiguous'
                      ) && (
                        <span className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                          {
                            importPreviewItems.filter(
                              (r) => r.status === 'unmatched' || r.status === 'ambiguous'
                            ).length
                          }{' '}
                          para revisar a mano
                        </span>
                      )}
                      {hasBlockingPreviewError && (
                        <span className="px-2.5 py-1 rounded bg-red-50 text-red-800 border border-red-200 font-medium">
                          Hay conflictos por resolver
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-3 text-left font-medium">Nombre importado</th>
                          <th className="py-2.5 px-3 text-left font-medium">Legajo</th>
                          <th className="py-2.5 px-3 text-left font-medium">Estado</th>
                          <th className="py-2.5 px-3 text-left font-medium">
                            Integrante en Wohrx
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importPreviewItems.map((item, idx) => {
                          const analysis = previewRowAnalysis[idx];
                          const isIssue =
                            analysis?.isBlocking ||
                            item.status === 'unmatched' ||
                            item.status === 'ambiguous';
                          const suggestedUser = item.suggestedUserId
                            ? visiblePeople.find((u) => u.id === item.suggestedUserId)
                            : undefined;

                          return (
                            <tr
                              key={`${item.rowIndex}_${item.importedName}`}
                              className={isIssue ? 'bg-amber-50/40' : 'bg-white'}
                            >
                              <td className="py-2.5 px-3 font-medium text-slate-800">
                                {item.importedName}
                              </td>
                              <td className="py-2.5 px-3">
                                <input
                                  type="text"
                                  value={item.editedLegajo}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setImportPreviewItems((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, editedLegajo: val } : row
                                      )
                                    );
                                  }}
                                  className="w-28 px-2 py-1 font-mono text-xs border border-slate-200 rounded bg-white"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                {analysis?.isBlocking ? (
                                  <span className="inline-flex px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-medium">
                                    Conflicto
                                  </span>
                                ) : item.status === 'matched' && item.resolvedUserId ? (
                                  <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                                    Emparejado
                                  </span>
                                ) : item.status === 'ambiguous' ? (
                                  <span className="inline-flex px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                                    Ambiguo
                                  </span>
                                ) : (
                                  <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                                    No encontrado
                                  </span>
                                )}
                                {analysis?.error && (
                                  <p
                                    className={`mt-1 text-[11px] ${
                                      analysis.isBlocking ? 'text-red-700' : 'text-amber-800'
                                    }`}
                                  >
                                    {analysis.error}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 space-y-1">
                                <select
                                  value={item.resolvedUserId}
                                  onChange={(e) => {
                                    const nextId = e.target.value;
                                    setImportPreviewItems((prev) =>
                                      prev.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, resolvedUserId: nextId } : row
                                      )
                                    );
                                  }}
                                  className="w-full min-w-[210px] px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                                >
                                  <option value="">— Omitir esta fila —</option>
                                  {item.candidateUserIds.length > 1 && (
                                    <optgroup label="Coincidencias ambiguas">
                                      {item.candidateUserIds.map((cid) => {
                                        const candidate = visiblePeople.find((u) => u.id === cid);
                                        if (!candidate) return null;
                                        return (
                                          <option key={`cand_${cid}`} value={candidate.id}>
                                            {candidate.name} ({candidate.area ?? 'Sin área'})
                                          </option>
                                        );
                                      })}
                                    </optgroup>
                                  )}
                                  {visiblePeople.map((person) => (
                                    <option key={person.id} value={person.id}>
                                      {person.name}
                                      {person.legajo ? ` · actual: ${person.legajo}` : ''}
                                    </option>
                                  ))}
                                </select>
                                {!item.resolvedUserId && suggestedUser && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setImportPreviewItems((prev) =>
                                        prev.map((row, rIdx) =>
                                          rIdx === idx
                                            ? { ...row, resolvedUserId: suggestedUser.id }
                                            : row
                                        )
                                      )
                                    }
                                    className="text-[11px] font-medium text-[#0b4da2] hover:underline"
                                  >
                                    Sugerido: asignar a {suggestedUser.name}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      disabled={hasBlockingPreviewError || readyAssignmentsCount === 0}
                      onClick={handleConfirmBulkLegajos}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Confirmar y guardar ({readyAssignmentsCount} legajo/s)
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {showNewUser && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold text-[#0f2a5c]">Alta de integrante en Wohrx</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  placeholder="Nombre y apellido"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {primaryAdmin && (
                  <input
                    type="text"
                    placeholder="Número de legajo (ej. WHXN110)"
                    value={newLegajo}
                    onChange={(e) => setNewLegajo(e.target.value)}
                    className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                )}
                <input
                  type="email"
                  required
                  placeholder="correo@wohrx.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Cargo o puesto (solo título)"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                <select
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value as AreaName)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {ALL_AREAS.map((a) => (
                    <option key={a} value={a}>
                      Área: {a}
                    </option>
                  ))}
                </select>
                <select
                  value={newMentorId}
                  onChange={(e) => setNewMentorId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {leadersPool.map((l) => (
                    <option key={l.id} value={l.id}>
                      Líder directo: {l.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Proyectos (separados por coma)"
                  value={newProjects}
                  onChange={(e) => setNewProjects(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">
                  Funciones (todo nuevo integrante debe ser Colaborador; más de 2 funciones requiere confirmación)
                </p>
                <div className="flex flex-wrap gap-4">
                  {ALL_ROLES.map((r) => {
                    const checked = newRoles.includes(r);
                    const disabled = r === 'admin' && !canAssignAdmin;
                    return (
                      <label
                        key={r}
                        className={`inline-flex items-center gap-1.5 text-xs ${
                          disabled ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() =>
                            setNewRoles((prev) =>
                              checked ? prev.filter((x) => x !== r) : [...prev, r]
                            )
                          }
                        />
                        <span>{ROLE_LABELS[r]}</span>
                        {r === 'admin' && !canAssignAdmin && (
                          <span className="text-[10px] text-slate-400">(Solo Admin principal)</span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {willExceedTwoRoles(newRoles) && (
                  <p className="mt-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Advertencia: seleccionaste {Array.from(new Set(newRoles)).length} funciones. Al crear la cuenta te pediremos confirmación.
                    </span>
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewUser(false)}
                  className="px-3 py-2 text-xs text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
                >
                  Crear usuario
                </button>
              </div>
            </form>
          )}

          {/* Buscador y filtros */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por nombre, legajo, puesto, correo, líder o proyecto..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                />
              </div>

              <select
                value={userAreaFilter}
                onChange={(e) =>
                  setUserAreaFilter(e.target.value as 'all' | 'no_area' | AreaName)
                }
                aria-label="Filtrar por área"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="all">Todas las áreas</option>
                {ALL_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
                <option value="no_area">Sin área (solo Líder)</option>
              </select>

              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as 'all' | RoleId)}
                aria-label="Filtrar por función"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="all">Todas las funciones</option>
                <option value="collaborator">Colaborador</option>
                <option value="leader">Líder</option>
                <option value="admin">Admin delegado</option>
              </select>
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-3 text-xs text-slate-500 shrink-0">
              <span className="tabular-nums">
                {filteredPeople.length} de {visiblePeople.length} personas
              </span>
              {hasActiveUserFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setUserSearch('');
                    setUserAreaFilter('all');
                    setUserRoleFilter('all');
                  }}
                  className="text-xs font-medium text-[#0b4da2] hover:underline"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                  <th className="py-3 px-4 text-left font-medium">Colaborador y puesto</th>
                  <th className="py-3 px-4 text-left font-medium">Área</th>
                  <th className="py-3 px-4 text-left font-medium">Líder directo</th>
                  <th className="py-3 px-4 text-left font-medium">Funciones</th>
                  <th className="py-3 px-4 text-left font-medium">Proyectos</th>
                  <th className="py-3 px-3 text-right font-medium w-28"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPeople.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-xs text-slate-500">
                      No se encontraron colaboradores con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  filteredPeople.map((u) => {
                  const mentor = getMentorOf(u.id);
                  const isLeaderOnly = Boolean(u.allowLeaderOnly);
                  const hasCred = credentialByUserId.get(u.id) ?? false;
                  const directReportsCount = db.mentorAssignments.filter(
                    (m) =>
                      m.active &&
                      m.mentorId === u.id &&
                      db.users.some((person) => person.id === m.collaboratorId && person.active)
                  ).length;
                  const isConfirmingDelete = confirmDeleteUserId === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">{u.name}</p>
                          {u.legajo ? (
                            <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded bg-blue-50 text-[#0f2a5c] border border-blue-200/80">
                              {u.legajo}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-50 text-amber-800 border border-amber-200">
                              Sin legajo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {u.title || 'Sin cargo asignado'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <p className="text-xs text-slate-400 font-mono">
                            {u.email || 'Sin correo'}
                          </p>
                          {primaryAdmin && (
                            <span
                              className={`text-[10px] font-medium ${
                                hasCred ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              · {hasCred ? 'Con contraseña' : 'Sin contraseña'}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {isLeaderOnly ? (
                          <span className="text-xs text-slate-500 italic">
                            Sin área (solo Líder)
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="text-xs text-slate-800">{u.area ?? 'Sin área'}</span>
                            {hasHrPermissions(u) && (
                              <p className="text-[11px] font-medium text-[#0b4da2]">
                                Permiso RR. HH. automático
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {isLeaderOnly ? (
                          <span className="text-slate-500 italic">
                            Ninguno (no se autoevalúa)
                          </span>
                        ) : (
                          <span>{mentor?.name ?? 'Sin asignar'}</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <span
                              key={r}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border ${
                                r === 'admin'
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200 font-semibold'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {r === 'admin' && <ShieldCheck className="w-3 h-3 shrink-0" />}
                              <span>{getRoleDisplayLabel(r, u)}</span>
                            </span>
                          ))}
                        </div>
                        {directReportsCount > 0 && (
                          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                            Lidera a {directReportsCount} persona(s)
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {u.projects.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {u.projects.map((proj) => (
                              <span
                                key={proj}
                                className="px-2 py-0.5 text-[11px] rounded bg-blue-50/70 text-[#0f2a5c] border border-blue-200/70"
                              >
                                {proj}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-md px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteUser(u)}
                              title={`Confirmar borrado de ${u.name}`}
                              className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              title="Cancelar"
                              aria-label="Cancelar borrado"
                              className="p-0.5 text-slate-500 hover:text-slate-900"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-0.5">
                            {primaryAdmin && (
                              <button
                                type="button"
                                disabled={
                                  (!u.legajo && !hasCred && !u.allowLeaderOnly) ||
                                  generatingPasswordForId === u.id
                                }
                                onClick={() => void handleGeneratePassword(u)}
                                title={
                                  !u.legajo && !hasCred && !u.allowLeaderOnly
                                    ? 'Asignale un legajo primero'
                                    : hasCred
                                      ? `Regenerar contraseña de ${u.name}`
                                      : `Generar contraseña para ${u.name}`
                                }
                                aria-label={`Generar contraseña para ${u.name}`}
                                className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50/70 rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditUserModal(u)}
                              title={`Editar a ${u.name}`}
                              aria-label={`Editar colaborador ${u.name}`}
                              className="p-1.5 text-slate-400 hover:text-[#0b4da2] hover:bg-blue-50/70 rounded-md transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  clearFeedback();
                                  setConfirmDeleteUserId(u.id);
                                }}
                                title={`Borrar a ${u.name}`}
                                aria-label={`Borrar colaborador ${u.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50/70 rounded-md transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>

          {/* Modal integral para editar colaborador */}
          {editingUser && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-collaborator-title"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0a1f47]/50"
              onClick={() => setEditingUser(null)}
            >
              <form
                onSubmit={handleSaveEditedUser}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
                  <div>
                    <h2 id="edit-collaborator-title" className="text-base font-bold text-[#0f2a5c]">
                      Editar colaborador
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Actualizá nombre, puesto, correo, área, líder directo, funciones y proyectos.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                    aria-label="Cerrar ventana"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                  {editError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{editError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nombre y apellido
                      </label>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                      />
                    </div>

                    {primaryAdmin && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Número de legajo (usuario de ingreso)
                        </label>
                        <input
                          type="text"
                          value={editLegajo}
                          onChange={(e) => setEditLegajo(e.target.value)}
                          placeholder="Ej. WHX4817"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Cargo o puesto
                      </label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Ej. Product Designer / Tech Lead"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Correo electrónico
                      </label>
                      <input
                        type="email"
                        required
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Área
                      </label>
                      {editingUser.allowLeaderOnly ? (
                        <div className="px-3 py-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg italic">
                          Sin área (perfil exclusivo de Líder)
                        </div>
                      ) : (
                        <select
                          value={editArea}
                          onChange={(e) => setEditArea(e.target.value as AreaName)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {ALL_AREAS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {!editingUser.allowLeaderOnly && editRoles.includes('collaborator') && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Líder directo
                        </label>
                        <select
                          value={editMentorId}
                          onChange={(e) => setEditMentorId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {leadersPool
                            .filter((l) => l.id !== editingUser.id)
                            .map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    <div
                      className={
                        !editingUser.allowLeaderOnly && editRoles.includes('collaborator')
                          ? ''
                          : 'sm:col-span-2'
                      }
                    >
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Proyectos (separados por coma)
                      </label>
                      <input
                        type="text"
                        value={editProjects}
                        onChange={(e) => setEditProjects(e.target.value)}
                        placeholder="Ej. Portal Clientes, Wohrx BDC"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                      />
                    </div>
                  </div>

                  <div className="pt-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-700">
                        Funciones y permisos
                      </p>
                      {!canAssignAdmin && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Lock className="w-3 h-3" />
                          <span>Permisos de administrador: solo Administrador principal</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-4">
                      {ALL_ROLES.map((r) => {
                        const checked = editRoles.includes(r);
                        const targetIsAdmin = editingUser.roles.includes('admin');
                        const disabled =
                          (r === 'admin' && !canAssignAdmin) ||
                          (targetIsAdmin && !canAssignAdmin) ||
                          (editingUser.allowLeaderOnly && r !== 'admin');
                        return (
                          <label
                            key={r}
                            className={`inline-flex items-center gap-1.5 text-xs ${
                              disabled ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                setEditRoles((prev) =>
                                  checked ? prev.filter((x) => x !== r) : [...prev, r]
                                )
                              }
                            />
                            <span className={r === 'admin' ? 'font-medium text-indigo-800' : ''}>
                              {ROLE_LABELS[r]}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {willExceedTwoRoles(editRoles) && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Advertencia: esta persona tendrá {Array.from(new Set(editRoles)).length} funciones asignadas. Al guardar se te pedirá confirmación explícita.
                        </span>
                      </p>
                    )}
                    {delegatedAdmin && editingUser.roles.includes('admin') && (
                      <p className="text-[11px] text-slate-500">
                        Las funciones de un Administrador delegado solo pueden ser modificadas por el Administrador principal.
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
                  >
                    Guardar cambios
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Modal de contraseña generada (se muestra una sola vez) */}
          {primaryAdmin && generatedPasswordModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="generated-password-title"
              className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0a1f47]/60"
            >
              <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                <div className="px-5 py-4 bg-[#0f2a5c] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-pink-400" />
                    <h3 id="generated-password-title" className="text-sm font-bold">
                      Contraseña individual generada
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGeneratedPasswordModal(null)}
                    aria-label="Cerrar"
                    className="p-1 text-blue-200 hover:text-white rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  <p className="text-slate-600 leading-relaxed">
                    Credenciales de acceso para{' '}
                    <span className="font-semibold text-slate-900">
                      {generatedPasswordModal.userName}
                    </span>
                    :
                  </p>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Número de legajo</span>
                      <span className="font-mono font-bold text-[#0f2a5c] text-sm">
                        {generatedPasswordModal.legajo}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <span className="text-slate-500">Contraseña</span>
                      <span className="font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded text-sm tracking-wide select-all">
                        {generatedPasswordModal.password}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Esta contraseña se muestra <strong>una sola vez</strong> y no se guarda en texto plano. Copiala ahora para compartirla; si se pierde, deberás regenerar una nueva.
                    </span>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyGeneratedPassword(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
                  >
                    {generatedPasswordModal.copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>¡Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar legajo y contraseña</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGeneratedPasswordModal(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Ya la copié, cerrar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal de advertencia y confirmación por más de 2 funciones */}
          {pendingRoleConfirm && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0a1f47]/60"
              onClick={() => setPendingRoleConfirm(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white border border-amber-200 rounded-2xl shadow-xl overflow-hidden"
              >
                <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                  <h3 className="text-sm font-bold text-amber-950">
                    Confirmar más de 2 funciones
                  </h3>
                </div>
                <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
                  <p>
                    <span className="font-semibold text-slate-900">
                      {pendingRoleConfirm.userName}
                    </span>{' '}
                    tendrá{' '}
                    <span className="font-semibold text-amber-900">
                      {pendingRoleConfirm.roles.length} funciones asignadas
                    </span>{' '}
                    ({pendingRoleConfirm.roles.map((r) => ROLE_LABELS[r]).join(' + ')}).
                  </p>
                  <p className="text-slate-500">
                    Habitualmente se recomienda un máximo de 2 funciones por persona para mantener claridad de responsabilidades. ¿Confirmás esta asignación?
                  </p>
                </div>
                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingRoleConfirm(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pendingRoleConfirm.mode === 'create'
                        ? executeCreateUser()
                        : executeSaveEditedUser()
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
                  >
                    Confirmar y guardar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PERÍODOS BDC Y SEGUIMIENTO DE ESTADOS (SIN CONTENIDO CONFIDENCIAL) */}
      {tab === 'cycles' && <CycleManagementPanel mode="admin" />}

      {/* TAB 3: PLANTILLA BDC (solo Administrador principal; siempre montada para conservar el borrador) */}
      {canAccessForms ? (
        <div className={tab === 'forms' ? 'block' : 'hidden'}>
          <TemplateAdminPanel />
        </div>
      ) : (
        tab === 'forms' && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
            <div className="flex items-center gap-2 text-[#0f2a5c]">
              <Lock className="w-5 h-5 text-[#0b4da2]" />
              <h2 className="text-base font-semibold">Sección exclusiva del Administrador principal</h2>
            </div>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Los administradores delegados no tienen permiso para editar o publicar versiones del formulario de autoevaluación.
            </p>
          </div>
        )
      )}

      {/* TAB 4: REPORTES GENERADOS POR RR. HH. (solo Administrador principal) */}
      {tab === 'reports' && !canAccessReports && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
          <div className="flex items-center gap-2 text-[#0f2a5c]">
            <Lock className="w-5 h-5 text-[#0b4da2]" />
            <h2 className="text-base font-semibold">Sección exclusiva del Administrador principal</h2>
          </div>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Los reportes consolidados enviados por RR. HH. están restringidos al Administrador principal.
          </p>
        </div>
      )}
      {tab === 'reports' && canAccessReports && (
        <div className="space-y-6">
          {hrReports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-[#0b4da2] mx-auto" />
              <h2 className="text-base font-semibold text-[#0f2a5c]">
                Todavía no hay reportes enviados por RR. HH.
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Los integrantes del área {HR_AREA} pueden generar reportes mensuales o consolidados trimestrales desde «Dashboards y reportes → Panel general RR. HH.» para que queden disponibles acá.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  {hrReports.filter((r) => !r.read).length > 0 ? (
                    <>
                      Tenés{' '}
                      <span className="font-semibold text-[#0f2a5c]">
                        {hrReports.filter((r) => !r.read).length}
                      </span>{' '}
                      reporte(s) de RR. HH. pendiente(s) de revisión.
                    </>
                  ) : (
                    'Todos los reportes de RR. HH. figuran como revisados.'
                  )}
                </p>
                <button
                  type="button"
                  disabled={hrReports.filter((r) => !r.read).length === 0}
                  onClick={() => {
                    if (currentUser) {
                      markAllNotificationsRead(currentUser.id);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0b4da2] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Marcar todo como revisado</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Lista lateral de reportes recibidos */}
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0f2a5c]">
                    Reportes recibidos ({hrReports.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {hrReports.filter((r) => !r.read).length} sin leer
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {hrReports.map((rep) => {
                    const isSelected = selectedReportNotif?.id === rep.id;
                    const parsed = parseHrReportPayload(rep.emailPreview);
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedReportId(rep.id)}
                        className={`w-full px-4 py-3.5 text-left transition-colors space-y-1 ${
                          isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              parsed?.scope === 'quarterly'
                                ? 'bg-indigo-50 text-indigo-800'
                                : 'bg-blue-50 text-[#0b4da2]'
                            }`}
                          >
                            {parsed?.scope === 'quarterly' ? 'Trimestral' : 'Mensual'}
                          </span>
                          {!rep.read ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-pink-50 text-pink-700 border border-pink-200">
                              Nuevo
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Revisado</span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{rep.title}</p>
                        <p className="text-xs text-slate-500">
                          Por {parsed?.generatedBy ?? rep.emailSubject} · {formatShortDate(rep.createdAt)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detalle del reporte seleccionado */}
              {selectedReportNotif && selectedReportPayload ? (
                <div className="lg:col-span-8 space-y-5">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-[#0f2a5c]">
                            {selectedReportNotif.title}
                          </h2>
                          {!selectedReportNotif.read ? (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-pink-50 text-pink-700 border border-pink-200">
                              Pendiente de revisión
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Revisado
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Generado por <span className="font-medium text-slate-700">{selectedReportPayload.generatedBy}</span> ·{' '}
                          {formatShortDate(selectedReportPayload.generatedAt)} ·{' '}
                          {formatTimeOnly(selectedReportPayload.generatedAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!selectedReportNotif.read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(selectedReportNotif.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0b4da2] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Marcar revisado</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            exportGeneralCsv({
                              title: selectedReportNotif.title,
                              periodLabel: selectedReportPayload.periodLabel,
                              areaTrends: selectedReportPayload.areaTrends,
                              satisfactionGroups: selectedReportPayload.satisfactionGroups,
                              overallParticipation: selectedReportPayload.overallParticipation,
                              bdcWithCommitmentsRate: selectedReportPayload.bdcWithCommitmentsRate,
                              objectivesCompletedRate: selectedReportPayload.objectivesCompletedRate,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportGeneralPdf({
                              title: selectedReportNotif.title,
                              periodLabel: selectedReportPayload.periodLabel,
                              areaTrends: selectedReportPayload.areaTrends,
                              satisfactionGroups: selectedReportPayload.satisfactionGroups,
                              overallParticipation: selectedReportPayload.overallParticipation,
                              bdcWithCommitmentsRate: selectedReportPayload.bdcWithCommitmentsRate,
                              objectivesCompletedRate: selectedReportPayload.objectivesCompletedRate,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>

                    {selectedReportPayload.executiveNote.trim() && (
                      <div className="bg-blue-50/50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-[#0f2a5c]">
                        <p className="font-semibold mb-1">Síntesis enviada por RR. HH.</p>
                        <p className="text-slate-700 leading-relaxed">
                          {selectedReportPayload.executiveNote}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">Participación</p>
                        <p className="text-xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-0.5">
                          {selectedReportPayload.overallParticipation}%
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">BDC c/ acuerdos</p>
                        <p className="text-xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-0.5">
                          {selectedReportPayload.bdcWithCommitmentsRate}%
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">Objetivos cumplidos</p>
                        <p className="text-xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-0.5">
                          {selectedReportPayload.objectivesCompletedRate}%
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">Evaluados / avisos</p>
                        <p className="text-xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-0.5">
                          {selectedReportPayload.evaluatedCount}
                          <span className="text-xs font-normal text-slate-500">
                            {' '}
                            · {selectedReportPayload.hrAlertsCount} aviso(s)
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Tabla agregada por área */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0f2a5c]">
                        Indicadores agregados por área
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Las áreas con menos de 3 personas o respuestas quedan protegidas por privacidad. No incluye datos individuales ni bienestar.
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2 text-left font-medium">Área</th>
                            <th className="py-2 text-right font-medium">Personas</th>
                            <th className="py-2 text-right font-medium">Participación</th>
                            <th className="py-2 text-right font-medium">BDC c/ acuerdos</th>
                            {DIMENSION_ORDER.map((d) => (
                              <th
                                key={d}
                                className="py-2 text-right font-medium whitespace-nowrap pl-3"
                              >
                                {DIMENSION_LABELS[d].split(' ')[0]}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {selectedReportPayload.areaTrends.map((row) => (
                            <tr key={row.area} className="hover:bg-slate-50/70">
                              <td className="py-2.5 font-medium text-slate-900">{row.area}</td>
                              <td className="py-2.5 text-right font-mono text-slate-600">
                                {row.memberCount}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-800">
                                {row.participationRate}%
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-800">
                                {row.closedWithCommitmentsRate}%
                              </td>
                              {row.isAnonymityProtected ? (
                                <td
                                  colSpan={DIMENSION_ORDER.length}
                                  className="py-2.5 text-right text-xs text-slate-500 italic"
                                >
                                  Reservado por privacidad (&lt;3 personas/respuestas)
                                </td>
                              ) : (
                                DIMENSION_ORDER.map((dim) => {
                                  const val = row.averagesByDimension[dim];
                                  return (
                                    <td
                                      key={dim}
                                      className="py-2.5 text-right font-mono font-medium text-slate-900 pl-3"
                                    >
                                      {typeof val === 'number' ? val.toFixed(1) : '—'}
                                    </td>
                                  );
                                })
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Satisfacción agregada */}
                  {selectedReportPayload.satisfactionGroups.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                      <h3 className="text-sm font-semibold text-[#0f2a5c]">
                        Satisfacción agregada por grupo (mín. 3 respuestas)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {selectedReportPayload.satisfactionGroups.map((sg) => (
                          <div
                            key={sg.group}
                            className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-xs font-medium text-slate-800">{sg.group}</p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {sg.respondentCount} respuesta(s)
                              </p>
                            </div>
                            {sg.isAnonymityProtected || sg.average === null ? (
                              <span className="text-[11px] italic text-slate-500 shrink-0">
                                Reservado (&lt;3)
                              </span>
                            ) : (
                              <span className="text-lg font-mono font-bold text-[#0f2a5c] tabular-nums shrink-0">
                                {sg.average.toFixed(1)}
                                <span className="text-xs font-normal text-slate-400"> / 5</span>
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                  {selectedReportNotif?.message ?? 'Seleccioná un reporte de la lista para ver su detalle.'}
                </div>
              )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: AUDITORÍA MEJORADA CON FILTROS, CATEGORÍAS Y PERMISOS SOLO ADMIN PRINCIPAL */}
      {tab === 'audit' && (
        <div className="space-y-6">
          {/* Resumen por tipo de evento */}
          <div className={`grid grid-cols-2 ${canSeePermissionAudit ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-4`}>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Eventos registrados</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-1">
                {auditCounts.total}
              </p>
            </div>
            {canSeePermissionAudit && (
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-medium text-indigo-900">Permisos asignados</p>
                  <Lock className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                </div>
                <p className="text-2xl font-bold font-mono tabular-nums text-indigo-950 mt-1">
                  {auditCounts.permissions}
                </p>
              </div>
            )}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Usuarios y líderes</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-1">
                {auditCounts.users}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Períodos y plantillas</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-1">
                {auditCounts.config}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">Reportes RR. HH.</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#0f2a5c] mt-1">
                  {auditCounts.reports}
                </p>
              </div>
              {canAccessReports && onSelectTab && (
                <button
                  type="button"
                  onClick={() => onSelectTab('reports')}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0b4da2] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                >
                  Ver reportes
                </button>
              )}
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[#0b4da2] shrink-0" />
                    <h2 className="text-sm font-semibold text-[#0f2a5c]">
                      Historial de cambios y envíos
                    </h2>
                  </div>
                  {canSeePermissionAudit ? (
                    <p className="text-[11px] text-indigo-800">
                      Incluye el registro de asignación y modificación de permisos (visible solo para el Administrador principal).
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Vista operativa de auditoría. El registro de asignación de permisos es visible solo para el Administrador principal.
                    </p>
                  )}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Buscar por acción o detalle..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b4da2]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-3 bg-slate-50/80 border border-slate-200 rounded-xl p-3 text-xs">
                <div className="min-w-[190px] flex-1">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Filtrar por persona
                  </label>
                  <select
                    value={auditPersonFilter}
                    onChange={(e) => setAuditPersonFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
                  >
                    <option value="all">Todas las personas</option>
                    {auditPeopleOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Desde
                  </label>
                  <input
                    type="date"
                    value={auditDateFrom}
                    onChange={(e) => setAuditDateFrom(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Hasta
                  </label>
                  <input
                    type="date"
                    value={auditDateTo}
                    onChange={(e) => setAuditDateTo(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
                  />
                </div>

                {(auditPersonFilter !== 'all' ||
                  auditDateFrom !== '' ||
                  auditDateTo !== '' ||
                  auditSearch.trim() !== '' ||
                  auditCategory !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuditCategory('all');
                      setAuditPersonFilter('all');
                      setAuditDateFrom('');
                      setAuditDateTo('');
                      setAuditSearch('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-[#0b4da2] hover:underline whitespace-nowrap"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `Todos (${auditCounts.total})` },
                  ...(canSeePermissionAudit
                    ? [{ id: 'permissions', label: `Permisos (${auditCounts.permissions})` }]
                    : []),
                  { id: 'users', label: `Usuarios y líderes (${auditCounts.users})` },
                  { id: 'config', label: `Períodos y formularios (${auditCounts.config})` },
                  { id: 'reports', label: `Reportes RR. HH. (${auditCounts.reports})` },
                  { id: 'tracking', label: `Seguimiento BDC (${auditCounts.tracking})` },
                ].map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAuditCategory(id as AuditCategory)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      auditCategory === id
                        ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay registros de auditoría que coincidan con el filtro seleccionado.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredAuditLogs.map((log) => {
                  const isPermLog = isPermissionAuditLog(log);
                  const entityMeta = isPermLog
                    ? {
                        label: 'Permisos',
                        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                      }
                    : AUDIT_ENTITY_LABELS[log.entityType] ?? {
                        label: log.entityType,
                        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                      };
                  const actionLabel = formatAuditActionLabel(log.action);

                  return (
                    <div
                      key={log.id}
                      className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs ${
                        isPermLog ? 'bg-indigo-50/20 hover:bg-indigo-50/40' : 'hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${entityMeta.badgeClass}`}
                          >
                            {entityMeta.label}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-700">
                            {actionLabel}
                          </span>
                          {isPermLog && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-indigo-100 text-indigo-900">
                              <Lock className="w-3 h-3" />
                              <span>Solo Admin principal</span>
                            </span>
                          )}
                          {log.entityType === 'hr_report' && canAccessReports && onSelectTab && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedReportId(log.entityId);
                                onSelectTab('reports');
                              }}
                              className="text-[11px] font-semibold text-[#0b4da2] hover:underline"
                            >
                              Abrir reporte →
                            </button>
                          )}
                        </div>

                        <p className="text-sm text-slate-900">
                          <span className="font-semibold text-[#0f2a5c]">
                            {isPermLog ? `Asignado/modificado por ${log.actorName}:` : `${log.actorName}:`}
                          </span>{' '}
                          {log.summary}
                        </p>

                        {(log.previousValue || log.newValue) && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            {log.previousValue && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                Anterior: {log.previousValue}
                              </span>
                            )}
                            {log.previousValue && log.newValue && (
                              <span className="text-slate-400">→</span>
                            )}
                            {log.newValue && (
                              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0f2a5c] font-medium">
                                Nuevo: {log.newValue}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                        {formatShortDate(log.timestamp)} · {formatTimeOnly(log.timestamp)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
