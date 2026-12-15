import React, { useMemo } from 'react';
import { Download, FileText } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { CommitmentStatus } from '../types/bdc';
import {
  BDC_STATUS_LABELS,
  COMMITMENT_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  formatShortDate,
  getPreviousCycle,
  getSortedCycles,
} from '../utils/calculations';
import { exportIndividualCsv, exportIndividualPdf } from '../utils/exports';
import { formatUserFunctions } from '../utils/permissions';

export const PersonalProfileView: React.FC = () => {
  const { db, currentUser, activeCycleId, getMentorOf, updateCommitmentProgress } = useBdc();

  if (!currentUser) return null;

  const mentor = getMentorOf(currentUser.id);
  const cycles = getSortedCycles(db.reviewCycles).reverse();
  const activeCycle =
    db.reviewCycles.find((c) => c.id === activeCycleId) ??
    db.reviewCycles[db.reviewCycles.length - 1];
  const previousCycle = activeCycle
    ? getPreviousCycle(db.reviewCycles, activeCycle.id)
    : undefined;
  const activeLeaderReview = activeCycle
    ? db.leaderReviews.find(
        (lr) => lr.cycleId === activeCycle.id && lr.collaboratorId === currentUser.id
      )
    : undefined;
  const isCycleClosed =
    activeCycle?.status === 'cerrado' || activeLeaderReview?.bdcStatus === 'cerrado';

  const previousCommitments = useMemo(() => {
    if (!previousCycle) return [];
    return db.commitments.filter(
      (c) =>
        c.collaboratorId === currentUser.id &&
        c.cycleId === previousCycle.id &&
        c.progressStatus !== 'propuesto_colaborador'
    );
  }, [db.commitments, currentUser.id, previousCycle]);

  const handleExportPdf = () => {
    exportIndividualPdf({
      user: currentUser,
      mentor,
      cycles: getSortedCycles(db.reviewCycles),
      selfAssessments: db.selfAssessments,
      leaderReviews: db.leaderReviews,
      objectives: db.objectives,
      commitments: db.commitments,
    });
  };

  const handleExportCsv = () => {
    exportIndividualCsv({
      user: currentUser,
      mentor,
      cycles: getSortedCycles(db.reviewCycles),
      selfAssessments: db.selfAssessments,
      leaderReviews: db.leaderReviews,
      objectives: db.objectives,
      commitments: db.commitments,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-[#0f2a5c] text-white flex items-center justify-center text-lg font-bold shrink-0">
            {currentUser.avatarInitials}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0f2a5c]">{currentUser.name}</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {currentUser.title} · {currentUser.area ?? 'Sin área'} · {currentUser.email}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Líder directo: <span className="font-medium text-slate-800">{mentor?.name ?? 'Sin asignar'}</span>
              {' · '}Funciones: {formatUserFunctions(currentUser)}
              {' · '}Proyectos: {currentUser.projects.join(', ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0b4da2] hover:bg-[#083c82] rounded-lg whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      {/* Información general */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
        <h2 className="text-base font-bold text-[#0f2a5c]">Información general</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-[#f4f6fa] border border-slate-200 rounded-lg text-sm">
          <div>
            <p className="text-xs text-slate-500">Nombre</p>
            <p className="font-medium text-slate-900 mt-0.5">{currentUser.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Área</p>
            <p className="font-medium text-slate-900 mt-0.5">{currentUser.area ?? 'Sin área'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Funciones</p>
            <p className="font-medium text-slate-900 mt-0.5">{formatUserFunctions(currentUser)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Período</p>
            <p className="font-medium text-slate-900 mt-0.5">{activeCycle?.periodLabel ?? '—'}</p>
          </div>
        </div>
      </section>

      {/* Repaso de compromisos del período anterior */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#0f2a5c]">
            Repaso de compromisos del período anterior{' '}
            {previousCycle ? `(${previousCycle.periodLabel})` : ''}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Actualizá su estado antes de la reunión BDC. Tu líder los verá primero al abrir tu resumen.
          </p>
        </div>

        {previousCommitments.length === 0 ? (
          <p className="text-sm text-slate-500">
            No hay compromisos registrados en el período anterior.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {previousCommitments.map((cmp) => (
              <div
                key={cmp.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{cmp.description}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Responsable:{' '}
                    {cmp.ownerRole === 'collaborator'
                      ? 'Vos'
                      : cmp.ownerRole === 'leader'
                        ? 'Líder'
                        : 'Compartido'}
                    {' · '}Vence: {formatShortDate(cmp.dueDate)}
                  </p>
                  <input
                    type="text"
                    disabled={isCycleClosed}
                    value={cmp.progressNote}
                    onChange={(e) =>
                      updateCommitmentProgress({
                        commitmentId: cmp.id,
                        progressStatus: cmp.progressStatus,
                        progressNote: e.target.value,
                      })
                    }
                    placeholder="Nota breve de avance..."
                    className="mt-1 w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2] disabled:opacity-60"
                  />
                </div>
                <select
                  disabled={isCycleClosed}
                  value={cmp.progressStatus}
                  onChange={(e) =>
                    updateCommitmentProgress({
                      commitmentId: cmp.id,
                      progressStatus: e.target.value as CommitmentStatus,
                      progressNote: cmp.progressNote,
                    })
                  }
                  className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0b4da2] disabled:opacity-60 shrink-0"
                >
                  {Object.entries(COMMITMENT_STATUS_LABELS)
                    .filter(([k]) => k !== 'propuesto_colaborador')
                    .map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 pt-2">
        <h2 className="text-base font-bold text-[#0f2a5c]">
          Historial de evaluaciones BDC
        </h2>

        <div className="space-y-4">
          {cycles.map((cycle) => {
            const sa = db.selfAssessments.find(
              (s) => s.cycleId === cycle.id && s.userId === currentUser.id
            );
            const lr = db.leaderReviews.find(
              (r) => r.cycleId === cycle.id && r.collaboratorId === currentUser.id
            );
            const status =
              lr?.bdcStatus ?? (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
            const cycleCommitments = db.commitments.filter(
              (c) => c.cycleId === cycle.id && c.collaboratorId === currentUser.id
            );

            return (
              <article
                key={cycle.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0f2a5c]">
                      {cycle.periodLabel}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Estado: {BDC_STATUS_LABELS[status]}
                      {' · '}Formulario v{cycle.formVersion}
                      {lr?.meetingDate ? ` · Reunión: ${formatShortDate(lr.meetingDate)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {DIMENSION_ORDER.map((dim) => {
                    const sVal = sa?.dimensionAverages[dim];
                    return (
                      <div key={dim} className="p-3 bg-[#f4f6fa] border border-slate-200 rounded-lg">
                        <p className="text-xs text-slate-500 truncate">
                          {DIMENSION_LABELS[dim]}
                        </p>
                        <p className="mt-1 text-sm font-mono font-semibold tabular-nums text-slate-900">
                          {typeof sVal === 'number' ? `${sVal.toFixed(1)} / 5` : '—'}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {lr?.generalFeedback && (
                  <p className="text-sm text-slate-700 leading-relaxed">
                    <span className="font-medium text-slate-900">Feedback del líder: </span>
                    {lr.generalFeedback}
                  </p>
                )}

                {cycleCommitments.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-1.5">
                      Compromisos acordados en este ciclo
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {cycleCommitments.map((cmp) => (
                        <li key={cmp.id}>
                          • {cmp.description}{' '}
                          <span className="text-slate-500 tabular-nums">
                            (Vence {formatShortDate(cmp.dueDate)})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
