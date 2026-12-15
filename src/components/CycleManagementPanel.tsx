import React, { useMemo, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Pencil, RefreshCw, X } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { BdcStatus, ReviewCycle } from '../types/bdc';
import { BDC_STATUS_LABELS, getSortedCycles } from '../utils/calculations';
import { isEvaluatedCollaborator } from '../utils/permissions';

interface CycleManagementPanelProps {
  mode: 'admin' | 'hr';
}

export const CycleManagementPanel: React.FC<CycleManagementPanelProps> = ({ mode }) => {
  const {
    db,
    getMentorOf,
    createReviewCycle,
    generateEvaluationsForCycle,
    toggleCycleStatus,
    updateCycleDueDate,
    updateCycleConfig,
    sendReminderNotification,
  } = useBdc();

  const sortedCycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const evaluatedCollaborators = useMemo(
    () => db.users.filter(isEvaluatedCollaborator),
    [db.users]
  );

  const [statusCycleId, setStatusCycleId] = useState<string>(
    sortedCycles[sortedCycles.length - 1]?.id ?? ''
  );
  const [periodLabel, setPeriodLabel] = useState('Enero 2027');
  const [shortLabel, setShortLabel] = useState('Ene 2027');
  const [cycleMonth, setCycleMonth] = useState(1);
  const [cycleYear, setCycleYear] = useState(2027);
  const [cycleQuarter, setCycleQuarter] = useState('Q1 2027');
  const [cycleDueDate, setCycleDueDate] = useState('2027-01-25');
  const [cycleTemplateId, setCycleTemplateId] = useState(
    db.formTemplates.find((t) => t.active)?.id ?? db.formTemplates[0]?.id ?? ''
  );
  const [cycleFeedback, setCycleFeedback] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [remindedIds, setRemindedIds] = useState<string[]>([]);

  // Edición de ciclo existente (nombre, etiqueta corta, trimestre y plazo)
  const [editingCycle, setEditingCycle] = useState<ReviewCycle | null>(null);
  const [editPeriodLabel, setEditPeriodLabel] = useState('');
  const [editShortLabel, setEditShortLabel] = useState('');
  const [editQuarter, setEditQuarter] = useState('');
  const [editDueDate, setEditDueDate] = useState('');

  const selectedStatusCycle =
    sortedCycles.find((c) => c.id === statusCycleId) ?? sortedCycles[sortedCycles.length - 1];

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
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
      `Período "${periodLabel}" abierto con ${evaluatedCollaborators.length} evaluaciones generadas.`
    );
  };

  const openEditCycle = (cycle: ReviewCycle) => {
    setActionError('');
    setEditingCycle(cycle);
    setEditPeriodLabel(cycle.periodLabel);
    setEditShortLabel(cycle.shortLabel);
    setEditQuarter(cycle.quarter);
    setEditDueDate(cycle.dueDate);
  };

  const handleSaveCycleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCycle) return;
    const res = updateCycleConfig({
      cycleId: editingCycle.id,
      periodLabel: editPeriodLabel,
      shortLabel: editShortLabel,
      quarter: editQuarter,
      dueDate: editDueDate,
    });
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    setActionMessage(`Se actualizó la configuración del ciclo «${editPeriodLabel.trim()}».`);
    setEditingCycle(null);
  };

  return (
    <div className="space-y-8">
      {actionMessage && (
        <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{actionMessage}</span>
        </div>
      )}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0b4da2] shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[#0f2a5c]">
                Ciclos de evaluación configurados
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'hr'
                  ? `RR. HH. puede abrir, cerrar, configurar plazos y generar evaluaciones para los ${evaluatedCollaborators.length} colaboradores activos.`
                  : `Administración abre períodos, genera evaluaciones para los ${evaluatedCollaborators.length} colaboradores y ajusta fechas límite.`}
              </p>
            </div>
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
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{c.periodLabel}</p>
                      <button
                        type="button"
                        onClick={() => openEditCycle(c)}
                        title="Configurar nombre, trimestre y plazo"
                        className="p-1 text-slate-400 hover:text-[#0b4da2] hover:bg-blue-50 rounded"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {c.quarter} · Formulario v{c.formVersion} · {generatedCount}/
                      {evaluatedCollaborators.length} evaluaciones
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <label className="text-xs text-slate-500">Plazo límite:</label>
                      <input
                        type="date"
                        value={c.dueDate}
                        onChange={(e) => {
                          updateCycleDueDate(c.id, e.target.value);
                          setActionMessage(`Fecha límite de ${c.periodLabel} actualizada.`);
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
                          setActionMessage(
                            `Se generaron ${count} evaluación(es) faltante(s) para ${c.periodLabel}.`
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0b4da2] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Generar ({missingCount})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        toggleCycleStatus(c.id);
                        setActionMessage(
                          `Estado de ${c.periodLabel} actualizado a ${
                            c.status === 'abierto' ? 'cerrado' : 'abierto'
                          }.`
                        );
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                        c.status === 'abierto'
                          ? 'bg-blue-50 text-[#0f2a5c] border-blue-200'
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
            <h2 className="text-sm font-semibold text-[#0f2a5c]">
              Crear y abrir nuevo ciclo de evaluación
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define plantilla, plazo límite y genera automáticamente las instancias para los{' '}
              {evaluatedCollaborators.length} colaboradores activos.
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
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {db.formTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  v{t.version} — {t.title} {t.active ? '(Activa)' : ''}
                </option>
              ))}
            </select>
          </div>

          {cycleFeedback && (
            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {cycleFeedback}
            </p>
          )}

          <button
            type="submit"
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
          >
            Abrir período y generar evaluaciones
          </button>
        </form>
      </div>

      {/* Modal de edición de ciclo */}
      {editingCycle && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0a1f47]/50"
          onClick={() => setEditingCycle(null)}
        >
          <form
            onSubmit={handleSaveCycleEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h3 className="text-sm font-bold text-[#0f2a5c]">
                Configurar ciclo · {editingCycle.periodLabel}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCycle(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nombre del período</label>
                <input
                  type="text"
                  required
                  value={editPeriodLabel}
                  onChange={(e) => setEditPeriodLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Etiqueta corta</label>
                  <input
                    type="text"
                    required
                    value={editShortLabel}
                    onChange={(e) => setEditShortLabel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Trimestre</label>
                  <input
                    type="text"
                    required
                    value={editQuarter}
                    onChange={(e) => setEditQuarter(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Plazo límite</label>
                <input
                  type="date"
                  required
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCycle(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#093d82] rounded-lg"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Seguimiento operativo de estados */}
      {selectedStatusCycle && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f2a5c]">
                Estados de evaluación — {selectedStatusCycle.periodLabel}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'hr'
                  ? 'Seguimiento de cumplimiento, estado de Bienestar (solo completado/pendiente) y recordatorios.'
                  : 'Vista restringida a estados operativos. La cuenta Administrador nunca visualiza puntajes individuales, comentarios, objetivos ni bienestar.'}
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
                  <th className="py-2.5 text-left font-medium">Supervisor directo</th>
                  <th className="py-2.5 text-left font-medium">Estado de evaluación</th>
                  {mode === 'hr' && <th className="py-2.5 text-left font-medium">Bienestar</th>}
                  {mode === 'hr' && <th className="py-2.5 text-right font-medium">Recordatorio</th>}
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
                  const wb = db.wellbeingResponses.find(
                    (w) => w.cycleId === selectedStatusCycle.id && w.userId === u.id
                  );
                  const status: BdcStatus =
                    lr?.bdcStatus ??
                    (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
                  const wellbeingDone = Boolean(wb?.completed || sa?.wellbeingCompleted);
                  const isPending = status === 'abierto';
                  const reminded = remindedIds.includes(`${selectedStatusCycle.id}_${u.id}`);

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 font-medium text-slate-900">{u.name}</td>
                      <td className="py-2.5 text-slate-600">{u.area ?? 'Sin área'}</td>
                      <td className="py-2.5 text-slate-600">{mentor?.name ?? '—'}</td>
                      <td className="py-2.5 text-slate-800">{BDC_STATUS_LABELS[status]}</td>
                      {mode === 'hr' && (
                        <td className="py-2.5 text-xs text-slate-600">
                          {wellbeingDone ? 'Completado' : 'Pendiente'}
                        </td>
                      )}
                      {mode === 'hr' && (
                        <td className="py-2.5 text-right">
                          {isPending && selectedStatusCycle.status === 'abierto' ? (
                            <button
                              type="button"
                              onClick={() => {
                                sendReminderNotification(u.id, selectedStatusCycle.id);
                                setRemindedIds((prev) => [
                                  ...prev,
                                  `${selectedStatusCycle.id}_${u.id}`,
                                ]);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#0b4da2] hover:underline whitespace-nowrap"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>{reminded ? 'Enviado' : 'Recordar'}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
