import React from 'react';
import { Download, FileText } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  BDC_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  formatShortDate,
  getSortedCycles,
} from '../utils/calculations';
import { exportIndividualCsv, exportIndividualPdf } from '../utils/exports';
import { formatUserFunctions } from '../utils/permissions';

export const PersonalProfileView: React.FC = () => {
  const { db, currentUser, getMentorOf } = useBdc();

  if (!currentUser) return null;

  const mentor = getMentorOf(currentUser.id);
  const cycles = getSortedCycles(db.reviewCycles).reverse();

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
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-slate-900 text-white flex items-center justify-center text-lg font-bold shrink-0">
            {currentUser.avatarInitials}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{currentUser.name}</h1>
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
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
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
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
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
                      <div key={dim} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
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
