import React, { useState } from 'react';
import { Check, Plus, Target } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { CommitmentStatus, ObjectiveStatus } from '../types/bdc';
import {
  COMMITMENT_STATUS_LABELS,
  OBJECTIVE_STATUS_LABELS,
  formatShortDate,
} from '../utils/calculations';

export const ObjectivesAndCommitmentsView: React.FC = () => {
  const { db, currentUser, upsertObjective, updateCommitmentProgress } = useBdc();

  const [showNewForm, setShowNewForm] = useState(false);
  const [title, setTitle] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [dueDate, setDueDate] = useState('2027-01-31');

  if (!currentUser) return null;

  const myObjectives = db.objectives.filter((o) => o.userId === currentUser.id);
  const myCommitments = db.commitments
    .filter((c) => c.collaboratorId === currentUser.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const handleCreateObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !expectedResult.trim()) return;
    upsertObjective({
      userId: currentUser.id,
      title,
      expectedResult,
      dueDate,
      status: 'pendiente',
      agreedByLeader: false,
    });
    setTitle('');
    setExpectedResult('');
    setShowNewForm(false);
  };

  return (
    <div className="space-y-10 max-w-5xl mx-auto">
      <div className="border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-slate-500">
          Seguimiento continuo · 2 a 5 min de actualización
        </p>
        <h1 className="text-2xl font-bold text-[#002863] mt-1">
          Objetivos y compromisos post-BDC
        </h1>
      </div>

      {/* SECCIÓN 1: COMPROMISOS POST-BDC */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#002863]">
            Mis compromisos acordados ({myCommitments.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Acuerdos surgidos de tus reuniones BDC. Se recuperan automáticamente en tu próximo ciclo.
          </p>
        </div>

        {myCommitments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
            Todavía no tenés compromisos registrados. Aparecerán apenas cierres una reunión BDC con tu líder.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {myCommitments.map((cmp) => {
              const cycle = db.reviewCycles.find((c) => c.id === cmp.cycleId);
              return (
                <div
                  key={cmp.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-slate-900">{cmp.description}</p>
                      {cmp.progressStatus === 'propuesto_colaborador' && (
                        <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          Esperando confirmación
                        </span>
                      )}
                    </div>
                    {cmp.expectedResult && (
                      <p className="text-xs text-slate-600">
                        Resultado esperado: {cmp.expectedResult}
                      </p>
                    )}
                    <p className="text-xs text-slate-500 tabular-nums">
                      Origen: {cycle?.periodLabel ?? cmp.cycleId}
                      {' · '}Responsable:{' '}
                      {cmp.ownerRole === 'collaborator'
                        ? 'Vos'
                        : cmp.ownerRole === 'leader'
                          ? 'Líder'
                          : 'Compartido'}
                      {' · '}Fecha límite: {formatShortDate(cmp.dueDate)}
                    </p>
                    <input
                      type="text"
                      value={cmp.progressNote}
                      onChange={(e) =>
                        updateCommitmentProgress({
                          commitmentId: cmp.id,
                          progressStatus: cmp.progressStatus,
                          progressNote: e.target.value,
                        })
                      }
                      placeholder="Anotá un avance concreto..."
                      className="w-full max-w-xl px-3 py-1.5 text-xs bg-[#eef3fb] border border-[#c9d7ec] rounded-lg text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
                    />
                  </div>
                  <div className="shrink-0">
                    <select
                      value={cmp.progressStatus}
                      disabled={cmp.progressStatus === 'propuesto_colaborador'}
                      onChange={(e) =>
                        updateCommitmentProgress({
                          commitmentId: cmp.id,
                          progressStatus: e.target.value as CommitmentStatus,
                          progressNote: cmp.progressNote,
                        })
                      }
                      className="px-3 py-2 text-xs font-medium bg-[#eef3fb] border border-[#c9d7ec] rounded-lg text-[#141313] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-500 transition-colors"
                    >
                      {Object.entries(COMMITMENT_STATUS_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECCIÓN 2: OBJETIVOS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#002863]">
              Mis objetivos ({myObjectives.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Proponé objetivos claros y actualizá su estado cuando haya avances. Tu líder los revisa y acuerda en el BDC.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Proponer objetivo</span>
          </button>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateObjective}
            className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs"
          >
            <div aria-hidden="true" className="h-1 w-full wohrx-top-strip" />
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#002863] mb-1">
                    Descripción clara del objetivo
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej: Reducir tiempos de entrega en el portal"
                    className="w-full px-3.5 py-2 text-sm bg-[#eef3fb] border border-[#c9d7ec] rounded-xl text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#002863] mb-1">
                    Fecha de cumplimiento
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-[#eef3fb] border border-[#c9d7ec] rounded-xl text-[#141313] tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#002863] mb-1">
                  Resultado esperado
                </label>
                <input
                  type="text"
                  required
                  value={expectedResult}
                  onChange={(e) => setExpectedResult(e.target.value)}
                  placeholder="¿Cómo sabremos que se cumplió?"
                  className="w-full px-3.5 py-2 text-sm bg-[#eef3fb] border border-[#c9d7ec] rounded-xl text-[#141313] placeholder:text-slate-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b] transition-colors"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#141313]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                >
                  Guardar propuesta
                </button>
              </div>
            </div>
          </form>
        )}

        {myObjectives.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <Target className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800 mt-2">Todavía no cargaste objetivos</p>
            <p className="text-xs text-slate-500 mt-1">
              Proponé tus primeros objetivos para acordarlos con tu líder.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {myObjectives.map((obj) => (
              <div
                key={obj.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{obj.title}</p>
                  </div>
                  <p className="text-xs text-slate-600">{obj.expectedResult}</p>
                  <p className="text-xs text-slate-500 tabular-nums pt-0.5">
                    Vence: {formatShortDate(obj.dueDate)}
                    {' · '}
                    {obj.agreedByLeader ? (
                      <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                        <Check className="w-3 h-3" /> Acordado con líder
                      </span>
                    ) : (
                      <span>Pendiente de acuerdo con líder</span>
                    )}
                  </p>
                  {obj.leaderNote && (
                    <p className="text-xs text-slate-600 pt-1">
                      <span className="font-medium text-slate-800">Nota del líder: </span>
                      {obj.leaderNote}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  <select
                    value={obj.status}
                    onChange={(e) =>
                      upsertObjective({
                        id: obj.id,
                        userId: obj.userId,
                        title: obj.title,
                        expectedResult: obj.expectedResult,
                        dueDate: obj.dueDate,
                        status: e.target.value as ObjectiveStatus,
                        agreedByLeader: obj.agreedByLeader,
                        leaderNote: obj.leaderNote,
                      })
                    }
                    className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {Object.entries(OBJECTIVE_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
