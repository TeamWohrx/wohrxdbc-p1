import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { AreaName, BdcStatus, RoleId } from '../types/bdc';
import { TemplateAdminPanel } from './TemplateAdminPanel';
import {
  ALL_AREAS,
  BDC_STATUS_LABELS,
  formatShortDate,
  formatTimeOnly,
  getSortedCycles,
} from '../utils/calculations';
import {
  HR_AREA,
  ROLE_LABELS,
  canAccessAdmin,
  canBeLeader,
  hasHrPermissions,
  isEvaluatedCollaborator,
  isVisiblePerson,
} from '../utils/permissions';

const ALL_ROLES: RoleId[] = ['collaborator', 'leader', 'admin'];

export const AdminView: React.FC = () => {
  const {
    db,
    currentUser,
    getMentorOf,
    createUser,
    updateUserAccess,
    assignMentor,
    createReviewCycle,
    generateEvaluationsForCycle,
    toggleCycleStatus,
    updateCycleDueDate,
  } = useBdc();

  const [tab, setTab] = useState<'users' | 'cycles' | 'forms' | 'audit'>('users');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [editingEmailUserId, setEditingEmailUserId] = useState<string | null>(null);
  const [editingEmailValue, setEditingEmailValue] = useState('');

  // Nuevo usuario
  const [showNewUser, setShowNewUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newArea, setNewArea] = useState<AreaName>('Tecnología y Proyectos Digitales');
  const [newRoles, setNewRoles] = useState<RoleId[]>(['collaborator']);
  const [newProjects, setNewProjects] = useState('Portal Clientes');
  const [newMentorId, setNewMentorId] = useState('u_alvaro');

  // Nuevo ciclo y vista de estados
  const sortedCycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const [statusCycleId, setStatusCycleId] = useState<string>(
    sortedCycles[sortedCycles.length - 1]?.id ?? 'cyc_2026_12'
  );
  const [periodLabel, setPeriodLabel] = useState('Enero 2027');
  const [shortLabel, setShortLabel] = useState('Ene 2027');
  const [cycleMonth, setCycleMonth] = useState(1);
  const [cycleYear, setCycleYear] = useState(2027);
  const [cycleQuarter, setCycleQuarter] = useState('Q1 2027');
  const [cycleDueDate, setCycleDueDate] = useState('2027-01-25');
  const [cycleTemplateId, setCycleTemplateId] = useState(
    db.formTemplates.find((t) => t.active)?.id ?? db.formTemplates[0].id
  );
  const [cycleFeedback, setCycleFeedback] = useState('');

  if (!currentUser || !canAccessAdmin(currentUser)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
        <div className="flex items-center gap-2 text-slate-900">
          <Shield className="w-5 h-5 text-teal-700" />
          <h2 className="text-base font-semibold">Acceso exclusivo para la cuenta Administrador</h2>
        </div>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          La configuración de usuarios, funciones, líderes, períodos y formularios está reservada únicamente a la cuenta de sistema Administrador.
        </p>
      </div>
    );
  }

  // Personas visibles (18 personas reales — NUNCA aparece la cuenta de sistema Administrador)
  const visiblePeople = db.users.filter(isVisiblePerson);
  // Líderes elegibles (solo personas con función Líder activa — NUNCA Administrador)
  const leadersPool = db.users.filter(canBeLeader);
  // Colaboradores evaluados (17 personas — NUNCA Administrador ni Mario)
  const evaluatedCollaborators = db.users.filter(isEvaluatedCollaborator);

  const selectedStatusCycle =
    sortedCycles.find((c) => c.id === statusCycleId) ?? sortedCycles[sortedCycles.length - 1];

  const clearFeedback = () => {
    setActionError('');
    setActionSuccess('');
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const result = createUser({
      name: newName,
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
    setNewEmail('');
    setNewTitle('');
    setNewRoles(['collaborator']);
    setShowNewUser(false);
  };

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    createReviewCycle({
      periodLabel,
      shortLabel,
      month: cycleMonth,
      year: cycleYear,
      quarter: cycleQuarter,
      dueDate: cycleDueDate,
      formTemplateId: cycleTemplateId,
    });
    setCycleFeedback(
      `Período "${periodLabel}" abierto con ${evaluatedCollaborators.length} evaluaciones generadas (excluye cuenta Administrador y a Mario).`
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Cuenta de sistema · Solo configuración y seguimiento de estados (sin acceso a contenido confidencial)
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Administración de Wohrx BDC
          </h1>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'users', label: 'Usuarios y líderes', Icon: Users },
            { id: 'cycles', label: 'Períodos y estados', Icon: Calendar },
            { id: 'forms', label: 'Formularios (v)', Icon: FileSpreadsheet },
            { id: 'audit', label: 'Auditoría', Icon: History },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id as typeof tab);
                clearFeedback();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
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
        <div className="flex items-start gap-2.5 bg-teal-50 border border-teal-200 text-teal-900 rounded-xl px-4 py-3 text-sm">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* TAB 1: USUARIOS, FUNCIONES Y LÍDER DIRECTO */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
            <div className="space-y-1 text-xs text-slate-600">
              <p className="text-sm font-semibold text-slate-900">
                Reglas vigentes ({visiblePeople.length} personas · cuenta Administrador oculta en listados)
              </p>
              <p>
                Máximo 2 funciones por persona (Colaborador / Líder). La función Administrador es exclusiva de esta cuenta de sistema y no se puede asignar a personas ni como líder.
              </p>
              <p>
                Los integrantes de <span className="font-medium text-slate-800">{HR_AREA}</span> reciben permiso RR. HH. de forma automática por área (sin consumir funciones).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowNewUser((s) => !s);
                clearFeedback();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 self-start md:self-center"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo usuario</span>
            </button>
          </div>

          {showNewUser && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">Alta de integrante en Wohrx</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  placeholder="Nombre y apellido"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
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
                  Funciones (máximo 2 por persona · todo nuevo integrante debe ser Colaborador)
                </p>
                <div className="flex flex-wrap gap-4">
                  {ALL_ROLES.map((r) => {
                    const checked = newRoles.includes(r);
                    return (
                      <label key={r} className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewRoles((prev) =>
                              checked ? prev.filter((x) => x !== r) : [...prev, r]
                            )
                          }
                        />
                        <span>{ROLE_LABELS[r]}</span>
                      </label>
                    );
                  })}
                </div>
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
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  Crear usuario
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                  <th className="py-3 px-4 text-left font-medium">Persona</th>
                  <th className="py-3 px-4 text-left font-medium">Área y permiso automático</th>
                  <th className="py-3 px-4 text-left font-medium">Líder directo</th>
                  <th className="py-3 px-4 text-left font-medium">Funciones (máx. 2)</th>
                  <th className="py-3 px-4 text-left font-medium">Proyectos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePeople.map((u) => {
                  const mentor = getMentorOf(u.id);
                  const isLeaderOnly = Boolean(u.allowLeaderOnly);
                  const directReportsCount = db.mentorAssignments.filter(
                    (m) => m.active && m.mentorId === u.id
                  ).length;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.title}</p>
                        {editingEmailUserId === u.id ? (
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <input
                              type="email"
                              value={editingEmailValue}
                              onChange={(e) => setEditingEmailValue(e.target.value)}
                              placeholder="correo@wohrx.com"
                              className="px-2 py-1 text-xs border border-teal-400 rounded-md w-48 focus:outline-none focus:ring-1 focus:ring-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                clearFeedback();
                                const trimmed = editingEmailValue.trim().toLowerCase();
                                if (!trimmed || !trimmed.includes('@')) {
                                  setActionError('Ingresá un correo electrónico válido.');
                                  return;
                                }
                                const res = updateUserAccess({
                                  userId: u.id,
                                  email: trimmed,
                                  roles: u.roles,
                                  area: u.area,
                                  projects: u.projects,
                                  active: u.active,
                                });
                                if (!res.ok) {
                                  setActionError(res.error);
                                } else {
                                  setActionSuccess(
                                    `Correo de ${u.name} actualizado a ${trimmed}.`
                                  );
                                  setEditingEmailUserId(null);
                                }
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded"
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEmailUserId(null)}
                              className="px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-slate-600 font-mono">
                              {u.email || 'Sin correo'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                clearFeedback();
                                setEditingEmailUserId(u.id);
                                setEditingEmailValue(u.email || '');
                              }}
                              className="text-[11px] font-medium text-teal-700 hover:text-teal-900 underline"
                            >
                              Editar correo
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {isLeaderOnly ? (
                          <span className="text-xs text-slate-500 italic">
                            Sin área (solo Líder)
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <select
                              value={u.area ?? ALL_AREAS[0]}
                              onChange={(e) => {
                                clearFeedback();
                                const res = updateUserAccess({
                                  userId: u.id,
                                  roles: u.roles,
                                  area: e.target.value as AreaName,
                                  projects: u.projects,
                                  active: u.active,
                                });
                                if (!res.ok) {
                                  setActionError(res.error);
                                } else {
                                  setActionSuccess(
                                    `Área actualizada para ${u.name}. Cambio registrado en auditoría.`
                                  );
                                }
                              }}
                              className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white max-w-[230px]"
                            >
                              {ALL_AREAS.map((a) => (
                                <option key={a} value={a}>
                                  {a}
                                </option>
                              ))}
                            </select>
                            {hasHrPermissions(u) && (
                              <p className="text-[11px] font-medium text-teal-700">
                                Permiso RR. HH. automático por área
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {isLeaderOnly ? (
                          <span className="text-xs text-slate-500 italic">
                            Ninguno (no se autoevalúa)
                          </span>
                        ) : (
                          <select
                            value={mentor?.id ?? ''}
                            onChange={(e) => {
                              clearFeedback();
                              const res = assignMentor(u.id, e.target.value);
                              if (!res.ok) {
                                setActionError(res.error);
                              } else {
                                const newLeader = db.users.find((x) => x.id === e.target.value);
                                setActionSuccess(
                                  `Líder de ${u.name} actualizado a ${newLeader?.name ?? ''}. Registrado en auditoría.`
                                );
                              }
                            }}
                            className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white max-w-[175px]"
                          >
                            {leadersPool
                              .filter((l) => l.id !== u.id)
                              .map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name}
                                </option>
                              ))}
                          </select>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {ALL_ROLES.map((r) => {
                            const has = u.roles.includes(r);
                            return (
                              <label
                                key={r}
                                className="inline-flex items-center gap-1 text-xs text-slate-700 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={has}
                                  onChange={() => {
                                    clearFeedback();
                                    const next = has
                                      ? u.roles.filter((x) => x !== r)
                                      : [...u.roles, r];
                                    const res = updateUserAccess({
                                      userId: u.id,
                                      roles: next,
                                      area: u.area,
                                      projects: u.projects,
                                      active: u.active,
                                    });
                                    if (!res.ok) {
                                      setActionError(res.error);
                                    } else {
                                      setActionSuccess(
                                        `Funciones de ${u.name} actualizadas y registradas en auditoría.`
                                      );
                                    }
                                  }}
                                />
                                <span>{ROLE_LABELS[r]}</span>
                              </label>
                            );
                          })}
                        </div>
                        {directReportsCount > 0 && (
                          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                            Lidera directamente a {directReportsCount} persona(s)
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-600">
                        {u.projects.length > 0 ? u.projects.join(', ') : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PERÍODOS BDC Y SEGUIMIENTO DE ESTADOS (SIN CONTENIDO CONFIDENCIAL) */}
      {tab === 'cycles' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Períodos BDC configurados
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Administración abre períodos, genera evaluaciones para los {evaluatedCollaborators.length} colaboradores y ajusta fechas límite.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {sortedCycles.map((c) => {
                  const generatedCount = db.leaderReviews.filter(
                    (lr) =>
                      lr.cycleId === c.id &&
                      evaluatedCollaborators.some((u) => u.id === lr.collaboratorId)
                  ).length;
                  const missingCount = Math.max(0, evaluatedCollaborators.length - generatedCount);

                  return (
                    <div
                      key={c.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900">{c.periodLabel}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {c.quarter} · Formulario v{c.formVersion} · {generatedCount}/{evaluatedCollaborators.length} evaluaciones
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <label className="text-xs text-slate-500">Fecha límite:</label>
                          <input
                            type="date"
                            value={c.dueDate}
                            onChange={(e) => {
                              updateCycleDueDate(c.id, e.target.value);
                              setActionSuccess(`Fecha límite de ${c.periodLabel} actualizada.`);
                            }}
                            className="px-2 py-1 text-xs border border-slate-200 rounded-md tabular-nums bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {missingCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const count = generateEvaluationsForCycle(c.id);
                              setActionSuccess(
                                `Se generaron ${count} evaluación(es) faltante(s) para ${c.periodLabel}.`
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Generar ({missingCount})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleCycleStatus(c.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                            c.status === 'abierto'
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {c.status === 'abierto' ? 'Abierto (Cerrar)' : 'Cerrado (Reabrir)'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <form
              onSubmit={handleCreateCycle}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Abrir nuevo período y generar evaluaciones
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Crea automáticamente las instancias de evaluación para los {evaluatedCollaborators.length} colaboradores activos.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Etiqueta</label>
                  <input
                    type="text"
                    required
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Abreviada</label>
                  <input
                    type="text"
                    required
                    value={shortLabel}
                    onChange={(e) => setShortLabel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Mes (1-12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={cycleMonth}
                    onChange={(e) => setCycleMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Año</label>
                  <input
                    type="number"
                    min={2025}
                    max={2030}
                    value={cycleYear}
                    onChange={(e) => setCycleYear(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Trimestre</label>
                  <input
                    type="text"
                    value={cycleQuarter}
                    onChange={(e) => setCycleQuarter(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Fecha límite</label>
                  <input
                    type="date"
                    value={cycleDueDate}
                    onChange={(e) => setCycleDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1">Versión de formulario</label>
                <select
                  value={cycleTemplateId}
                  onChange={(e) => setCycleTemplateId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {db.formTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      v{t.version} — {t.title} {t.active ? '(Activa)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {cycleFeedback && (
                <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                  {cycleFeedback}
                </p>
              )}

              <button
                type="submit"
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Abrir período y generar evaluaciones
              </button>
            </form>
          </div>

          {/* Estado operativo de evaluaciones (SOLO ESTADOS — sin contenido confidencial) */}
          {selectedStatusCycle && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Estados de evaluación — {selectedStatusCycle.periodLabel}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Vista restringida a estados operativos. La cuenta Administrador nunca visualiza puntajes, feedback, comentarios, objetivos, compromisos ni bienestar.
                  </p>
                </div>
                <select
                  value={selectedStatusCycle.id}
                  onChange={(e) => setStatusCycleId(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 shrink-0"
                >
                  {sortedCycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.periodLabel} ({c.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 text-left font-medium">Colaborador</th>
                      <th className="py-2.5 text-left font-medium">Área</th>
                      <th className="py-2.5 text-left font-medium">Líder asignado</th>
                      <th className="py-2.5 text-left font-medium">Estado de evaluación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {evaluatedCollaborators.map((u) => {
                      const mentor = getMentorOf(u.id);
                      const sa = db.selfAssessments.find(
                        (s) => s.cycleId === selectedStatusCycle.id && s.userId === u.id
                      );
                      const lr = db.leaderReviews.find(
                        (r) => r.cycleId === selectedStatusCycle.id && r.collaboratorId === u.id
                      );
                      const status: BdcStatus =
                        lr?.bdcStatus ??
                        (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 font-medium text-slate-900">{u.name}</td>
                          <td className="py-2.5 text-slate-600">{u.area ?? 'Sin área'}</td>
                          <td className="py-2.5 text-slate-600">{mentor?.name ?? '—'}</td>
                          <td className="py-2.5 text-slate-800">{BDC_STATUS_LABELS[status]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: PLANTILLA BDC VERSIONADA, ESCALAS, CSV Y VISTA PREVIA */}
      {tab === 'forms' && <TemplateAdminPanel />}

      {/* TAB 4: AUDITORÍA DETALLADA */}
      {tab === 'audit' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Registro de auditoría de cambios
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toda acción de funciones, líderes, permisos y períodos queda trazada con autor, fecha y valores previo/nuevo. Las acciones del sistema se registran como «Administrador».
              </p>
            </div>
            <Shield className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="divide-y divide-slate-100">
            {db.auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <p className="text-sm text-slate-900">
                    <span className="font-semibold">{log.actorName}:</span> {log.summary}
                  </p>
                  {(log.previousValue || log.newValue) && (
                    <p className="text-xs text-slate-600">
                      {log.previousValue ? `Anterior: ${log.previousValue}` : ''}
                      {log.previousValue && log.newValue ? ' → ' : ''}
                      {log.newValue ? `Nuevo: ${log.newValue}` : ''}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Entidad: {log.entityType} · Acción: {log.action}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {formatShortDate(log.timestamp)} · {formatTimeOnly(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
