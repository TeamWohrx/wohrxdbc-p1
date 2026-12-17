import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  BdcStatus,
  CommitmentOwnerRole,
  DimensionKey,
  ImprovementPlanItem,
} from '../types/bdc';
import {
  BDC_STATUS_LABELS,
  COMMITMENT_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  detectDiscreteSignals,
  detectPersistentLowRatings,
  formatShortDate,
  getPreviousCycle,
  getSortedCycles,
} from '../utils/calculations';
import { canSwitchEvaluationPeriod, canViewWellbeing } from '../utils/permissions';
import { SATISFACTION_GROUPS } from '../utils/templateCatalog';
import { DimensionLineChart } from './Charts';

interface DraftCommitment {
  id?: string;
  description: string;
  expectedResult?: string;
  ownerRole: CommitmentOwnerRole;
  dueDate: string;
  fromCollaboratorProposal?: boolean;
}

export const LeaderWorkspaceView: React.FC = () => {
  const {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    getAssignedCollaborators,
    getCycleTemplate,
    saveLeaderReview,
    sendReminderNotification,
    upsertObjective,
  } = useBdc();

  if (!currentUser) return null;

  const teamMembers = useMemo(
    () => getAssignedCollaborators(currentUser.id),
    [getAssignedCollaborators, currentUser.id]
  );

  const [selectedCollabId, setSelectedCollabId] = useState<string>(teamMembers[0]?.id ?? '');
  const [activeSubTab, setActiveSubTab] = useState<'preview' | 'meeting'>('preview');

  useEffect(() => {
    if (!teamMembers.some((m) => m.id === selectedCollabId)) {
      setSelectedCollabId(teamMembers[0]?.id ?? '');
    }
  }, [teamMembers, selectedCollabId]);

  const canSwitchPeriod = canSwitchEvaluationPeriod(currentUser);
  const sortedCycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const currentOpenCycle =
    sortedCycles.find((c) => c.status === 'abierto') ?? sortedCycles[sortedCycles.length - 1];
  const cycle = canSwitchPeriod
    ? (db.reviewCycles.find((c) => c.id === activeCycleId) ?? currentOpenCycle)
    : currentOpenCycle;
  const previousCycle = getPreviousCycle(db.reviewCycles, cycle.id);
  const template = getCycleTemplate(cycle.id);
  const selectedCollab = teamMembers.find((m) => m.id === selectedCollabId);

  const currentSelf = db.selfAssessments.find(
    (s) => s.cycleId === cycle.id && s.userId === selectedCollabId
  );
  const prevSelf = previousCycle
    ? db.selfAssessments.find(
        (s) => s.cycleId === previousCycle.id && s.userId === selectedCollabId
      )
    : undefined;
  const currentReview = db.leaderReviews.find(
    (lr) => lr.cycleId === cycle.id && lr.collaboratorId === selectedCollabId
  );
  const prevCommitments = previousCycle
    ? db.commitments.filter(
        (c) =>
          c.collaboratorId === selectedCollabId &&
          c.cycleId === previousCycle.id &&
          c.progressStatus !== 'propuesto_colaborador'
      )
    : [];
  const currentCycleCommitments = db.commitments.filter(
    (c) => c.collaboratorId === selectedCollabId && c.cycleId === cycle.id
  );
  const wellbeing = db.wellbeingResponses.find(
    (w) => w.cycleId === cycle.id && w.userId === selectedCollabId
  );

  const [generalFeedback, setGeneralFeedback] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [meetingNotes, setMeetingNotes] = useState('');
  const [improvementPlan, setImprovementPlan] = useState<ImprovementPlanItem[]>([]);
  const [draftCommitments, setDraftCommitments] = useState<DraftCommitment[]>([
    { description: '', expectedResult: '', ownerRole: 'collaborator', dueDate: '2027-01-15' },
  ]);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [remindedUser, setRemindedUser] = useState('');

  // Sincronizar compromisos a confirmar (priorizando los propuestos en Sección 8 o ya registrados)
  useEffect(() => {
    setGeneralFeedback(currentReview?.generalFeedback ?? '');
    setMeetingDate(currentReview?.meetingDate ?? new Date().toISOString().slice(0, 10));
    setMeetingNotes(currentReview?.meetingNotes ?? '');
    setImprovementPlan(currentReview?.improvementPlan ?? []);

    if (currentCycleCommitments.length > 0) {
      setDraftCommitments(
        currentCycleCommitments.map((c) => ({
          id: c.id,
          description: c.description,
          expectedResult: c.expectedResult ?? '',
          ownerRole: c.ownerRole,
          dueDate: c.dueDate,
          fromCollaboratorProposal: c.progressStatus === 'propuesto_colaborador',
        }))
      );
    } else if (currentSelf && currentSelf.proposedObjectives.length > 0) {
      setDraftCommitments(
        currentSelf.proposedObjectives.map((po) => ({
          description: po.description,
          expectedResult: po.expectedResult,
          ownerRole: 'collaborator',
          dueDate: po.dueDate,
          fromCollaboratorProposal: true,
        }))
      );
    } else {
      setDraftCommitments([
        { description: '', expectedResult: '', ownerRole: 'collaborator', dueDate: '2027-01-15' },
      ]);
    }
    setSaveMessage('');
    setErrorMessage('');
  }, [selectedCollabId, cycle.id, currentReview?.id, currentSelf?.id]);

  // Señales discretas en el período actual (< 3 en dimensión o puntaje 1-2 en pregunta de desempeño)
  const discreteSignals = useMemo(
    () => detectDiscreteSignals(currentSelf, template),
    [currentSelf, template]
  );

  // Alerta discreta de persistencia (2+ ciclos consecutivos con dimensión < 3.0)
  const persistentAlerts = useMemo(() => {
    if (!selectedCollabId) return [];
    return detectPersistentLowRatings(selectedCollabId, db.reviewCycles, db.selfAssessments);
  }, [selectedCollabId, db.reviewCycles, db.selfAssessments]);

  const hasAnySignal =
    discreteSignals.lowDimensions.length > 0 ||
    discreteSignals.lowQuestions.length > 0 ||
    persistentAlerts.length > 0;

  // Serie mensual para el gráfico de evolución en el resumen previo
  const collabEvolutionSeries = useMemo(() => {
    if (!selectedCollabId) return [];
    return sortedCycles.map((c) => {
      const sa = db.selfAssessments.find(
        (s) => s.cycleId === c.id && s.userId === selectedCollabId && s.status === 'enviada'
      );
      return {
        periodLabel: c.shortLabel,
        values: sa?.dimensionAverages ?? {},
      };
    });
  }, [sortedCycles, db.selfAssessments, selectedCollabId]);

  // Promedios individuales de Satisfacción (por los 4 grupos) solo para el líder directo
  const collabSatisfactionByGroup = useMemo(() => {
    if (!currentSelf) return [];
    return SATISFACTION_GROUPS.map((group) => {
      const qs = template.questions.filter(
        (q) => q.active && q.dimension === 'Satisfacción' && q.type === 'escala' && q.group === group
      );
      const vals = qs
        .map((q) => currentSelf.scaleAnswers[q.id])
        .filter((v): v is number => typeof v === 'number');
      const avg =
        vals.length > 0
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
          : null;
      return { group, average: avg };
    });
  }, [currentSelf, template.questions]);

  const upcomingTeamCommitments = useMemo(() => {
    const teamIds = new Set(teamMembers.map((m) => m.id));
    return db.commitments
      .filter((c) => teamIds.has(c.collaboratorId) && c.progressStatus !== 'cumplido')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 6);
  }, [db.commitments, teamMembers]);

  const pendingCollabObjectives = useMemo(() => {
    return db.objectives.filter((o) => o.userId === selectedCollabId && !o.agreedByLeader);
  }, [db.objectives, selectedCollabId]);

  const wellbeingScaleQuestions = useMemo(
    () => template.questions.filter((q) => q.active && q.dimension === 'Bienestar' && q.type === 'escala'),
    [template.questions]
  );

  if (teamMembers.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl">
        <h2 className="text-base font-semibold text-slate-900">Sin colaboradores asignados</h2>
        <p className="text-sm text-slate-600 mt-2">
          Actualmente no tenés personas asignadas como líder directo. El Administrador puede asignar colaboradores desde Administración.
        </p>
      </div>
    );
  }

  const handleAddImprovementPlanItem = (dim: DimensionKey = 'responsabilidad_autonomia') => {
    setImprovementPlan((prev) => [
      ...prev,
      {
        dimension: dim,
        aspectToImprove: '',
        expectedResult: '',
        collaboratorActions: '',
        wohrxSupport: '',
        reviewDate: '2027-01-20',
      },
    ]);
  };

  const handleSaveAction = (nextStatus: BdcStatus) => {
    if (!selectedCollab) return;
    setErrorMessage('');

    const validCommitments = draftCommitments.filter((c) => c.description.trim().length > 0);
    if (
      (nextStatus === 'reunion_realizada' || nextStatus === 'cerrado') &&
      (validCommitments.length < 1 || validCommitments.length > 3)
    ) {
      setErrorMessage(
        'Confirmá o registrá entre 1 y 3 compromisos concretos para el próximo período.'
      );
      return;
    }

    saveLeaderReview({
      cycleId: cycle.id,
      collaboratorId: selectedCollab.id,
      generalFeedback,
      meetingDate,
      meetingNotes,
      improvementPlan: improvementPlan.filter(
        (item) => item.aspectToImprove.trim().length > 0 || item.expectedResult.trim().length > 0
      ),
      nextStatus,
      confirmedCommitments: validCommitments.map((c) => ({
        id: c.id,
        description: c.description,
        expectedResult: c.expectedResult,
        ownerRole: c.ownerRole,
        dueDate: c.dueDate,
      })),
    });

    setSaveMessage(
      `Reunión BDC guardada con estado "${BDC_STATUS_LABELS[nextStatus]}" para ${selectedCollab.name}.`
    );
  };

  const canShowWellbeing =
    selectedCollab &&
    canViewWellbeing(
      currentUser,
      selectedCollab.id,
      db.mentorAssignments.find((m) => m.collaboratorId === selectedCollab.id && m.active)?.mentorId
    );

  const valuesExamples = useMemo(() => {
    if (!currentSelf) return [];
    return template.questions
      .filter((q) => q.sectionId === 'sec_5' && q.hasExampleField && currentSelf.exampleAnswers[q.id]?.trim())
      .map((q) => ({
        id: q.id,
        label: q.text.split(':')[0],
        example: currentSelf.exampleAnswers[q.id],
      }));
  }, [currentSelf, template.questions]);

  return (
    <div className="space-y-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Espacio de Líder · Solo colaboradores directos (sin herencia jerárquica) · Lectura de autoevaluación y acuerdos BDC
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Mi equipo y reuniones BDC
          </h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {canSwitchPeriod ? (
            <>
              <label htmlFor="leader-cycle-select" className="text-xs font-medium text-slate-600">
                Período
              </label>
              <select
                id="leader-cycle-select"
                value={cycle.id}
                onChange={(e) => setActiveCycleId(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {sortedCycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.periodLabel}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <span className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-lg">
              Período actual: {cycle.periodLabel}
            </span>
          )}
        </div>
      </div>

      {/* Layout 12 columnas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Columna izquierda: Equipo directo + Compromisos próximos */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Colaboradores directos ({teamMembers.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {teamMembers.map((member) => {
                const sa = db.selfAssessments.find(
                  (s) => s.cycleId === cycle.id && s.userId === member.id
                );
                const lr = db.leaderReviews.find(
                  (r) => r.cycleId === cycle.id && r.collaboratorId === member.id
                );
                const status: BdcStatus =
                  lr?.bdcStatus ??
                  (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
                const sig = detectDiscreteSignals(sa, template);
                const hasSignal =
                  sig.lowDimensions.length > 0 ||
                  sig.lowQuestions.length > 0 ||
                  detectPersistentLowRatings(member.id, db.reviewCycles, db.selfAssessments)
                    .length > 0;
                const isSelected = member.id === selectedCollabId;

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedCollabId(member.id)}
                    className={`w-full px-5 py-3.5 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {member.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {BDC_STATUS_LABELS[status]}
                        {hasSignal ? ' · Señal de seguimiento' : ''}
                      </p>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-teal-700' : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Compromisos activos del equipo
            </h2>
            {upcomingTeamCommitments.length === 0 ? (
              <p className="text-xs text-slate-500">Sin compromisos pendientes en tu equipo.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingTeamCommitments.map((c) => {
                  const owner = db.users.find((u) => u.id === c.collaboratorId);
                  return (
                    <div key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs font-medium text-slate-900 line-clamp-2">
                        {c.description}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {owner?.name} · {COMMITMENT_STATUS_LABELS[c.progressStatus]} ·{' '}
                        {formatShortDate(c.dueDate)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Columna derecha: Resumen pre-reunión o Registro de acuerdos BDC */}
        {selectedCollab && (
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedCollab.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedCollab.title} · {selectedCollab.area ?? 'Sin área'} · Proyectos:{' '}
                  {selectedCollab.projects.join(', ')}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('preview')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeSubTab === 'preview'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Resumen previo BDC
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('meeting')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeSubTab === 'meeting'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Registrar reunión y compromisos
                </button>
              </div>
            </div>

            {/* Señal discreta para el líder (sin sanciones) */}
            {hasAnySignal && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1.5">
                  <p className="font-semibold">
                    Señal discreta para conversar en la BDC (sin sanciones automáticas)
                  </p>
                  {discreteSignals.lowDimensions.map((d) => (
                    <p key={d.dimension}>
                      • Dimensión con promedio menor a 3,0 en {cycle.shortLabel}:{' '}
                      <span className="font-semibold">
                        {DIMENSION_LABELS[d.dimension]} ({d.average.toFixed(1)} / 5)
                      </span>
                      .
                    </p>
                  ))}
                  {discreteSignals.lowQuestions.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="font-medium">
                        Ítems de desempeño con puntaje 1 o 2 en {cycle.shortLabel}:
                      </p>
                      {discreteSignals.lowQuestions.slice(0, 4).map((q) => (
                        <p key={q.questionId} className="pl-2 text-amber-900">
                          — [{q.score}/5] {q.text}
                        </p>
                      ))}
                    </div>
                  )}
                  {persistentAlerts.map((al) => (
                    <p key={`pers_${al.dimension}`}>
                      • Seguimiento sostenido en{' '}
                      <span className="font-semibold">{DIMENSION_LABELS[al.dimension]}</span>{' '}
                      ({al.cycleLabels.join(' y ')}). Podés acordar un plan de mejora opcional al registrar la reunión.
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Recordatorio rápido si aún no envió */}
            {currentSelf?.status !== 'enviada' && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  {selectedCollab.name} todavía no envió su autoevaluación de {cycle.periodLabel}
                  {currentSelf?.status === 'borrador' ? ' (tiene un borrador guardado).' : '.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    sendReminderNotification(selectedCollab.id, cycle.id);
                    setRemindedUser(selectedCollab.name);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {remindedUser === selectedCollab.name
                      ? 'Recordatorio enviado'
                      : 'Enviar recordatorio'}
                  </span>
                </button>
              </div>
            )}

            {/* VISTA 1: RESUMEN PREVIO A LA REUNIÓN BDC */}
            {activeSubTab === 'preview' && (
              <div className="space-y-6">
                {/* 1. Compromisos anteriores primero */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      1. Compromisos del período anterior{' '}
                      {previousCycle ? `(${previousCycle.periodLabel})` : ''}
                    </h3>
                    <ClipboardList className="w-4 h-4 text-slate-400" />
                  </div>
                  {prevCommitments.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Sin compromisos registrados en el ciclo anterior.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {prevCommitments.map((cmp) => (
                        <div key={cmp.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-slate-900">{cmp.description}</p>
                            <span className="text-xs font-medium text-slate-700 tabular-nums">
                              {COMMITMENT_STATUS_LABELS[cmp.progressStatus]} ·{' '}
                              {formatShortDate(cmp.dueDate)}
                            </span>
                          </div>
                          {cmp.progressNote && (
                            <p className="text-xs text-slate-600 mt-1">Avance: {cmp.progressNote}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 2. Promedios por las 5 dimensiones de desempeño vs mes anterior + evolución */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      2. Promedios por dimensión de desempeño vs mes anterior
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Calculados únicamente sobre preguntas activas de desempeño (excluye Bienestar, Satisfacción y «No aplica»).
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500">
                          <th className="py-2 text-left font-medium">Dimensión</th>
                          <th className="py-2 text-right font-medium">Mes anterior</th>
                          <th className="py-2 text-right font-medium">{cycle.shortLabel}</th>
                          <th className="py-2 text-right font-medium">Variación</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {DIMENSION_ORDER.map((dim) => {
                          const curVal = currentSelf?.dimensionAverages[dim];
                          const prevVal = prevSelf?.dimensionAverages[dim];
                          const delta =
                            typeof curVal === 'number' && typeof prevVal === 'number'
                              ? Math.round((curVal - prevVal) * 10) / 10
                              : null;
                          return (
                            <tr key={dim}>
                              <td className="py-2.5 pr-3 text-slate-800 font-medium">
                                {DIMENSION_LABELS[dim]}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-500">
                                {typeof prevVal === 'number' ? prevVal.toFixed(1) : '—'}
                              </td>
                              <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                                {typeof curVal === 'number' ? curVal.toFixed(1) : '—'}
                              </td>
                              <td className="py-2.5 text-right font-mono text-xs">
                                {delta === null ? (
                                  <span className="text-slate-400">—</span>
                                ) : delta > 0 ? (
                                  <span className="text-emerald-700">+{delta.toFixed(1)}</span>
                                ) : delta < 0 ? (
                                  <span className="text-amber-700">{delta.toFixed(1)}</span>
                                ) : (
                                  <span className="text-slate-500">0.0</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <DimensionLineChart
                      title="Evolución mensual por dimensión"
                      series={collabEvolutionSeries}
                    />
                  </div>
                </section>

                {/* 3. Respuestas narrativas principales */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    3. Respuestas narrativas principales de la autoevaluación
                  </h3>
                  {!currentSelf ? (
                    <p className="text-sm text-slate-500">Todavía no hay respuestas cargadas.</p>
                  ) : (
                    <div className="space-y-4 text-sm">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs font-medium text-slate-500">Principal logro y qué hizo bien</p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s2_2 || currentSelf.textAnswers.q_s2_1 || '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-500">Dificultades u obstáculos</p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s2_6 || '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-500">Qué debe mejorar / comenzar</p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s2_3 || '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-500">Apoyo, herramientas o temas para la BDC</p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s2_7 || '—'}
                            {currentSelf.textAnswers.q_s2_8 ? ` · Tema BDC: ${currentSelf.textAnswers.q_s2_8}` : ''}
                          </p>
                        </div>
                      </div>

                      {currentSelf.textAnswers.q_s7_8 && (
                        <div className="pt-3 border-t border-slate-100">
                          <p className="text-xs font-medium text-slate-500">
                            Principales resultados reportados (Sección 7)
                          </p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s7_8}
                          </p>
                        </div>
                      )}

                      {currentSelf.textAnswers.q_s1_1 && (
                        <div className="pt-3 border-t border-slate-100">
                          <p className="text-xs font-medium text-slate-500">
                            Interés en proyectos / iniciativas (Sección 1)
                          </p>
                          <p className="mt-1 text-slate-800 leading-relaxed">
                            {currentSelf.textAnswers.q_s1_1}
                          </p>
                        </div>
                      )}

                      {valuesExamples.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-1.5">
                          <p className="text-xs font-medium text-slate-500">
                            Ejemplos concretos de valores Wohrx (Sección 5)
                          </p>
                          {valuesExamples.map((ex) => (
                            <p key={ex.id} className="text-xs text-slate-700">
                              <span className="font-semibold text-slate-900">{ex.label}:</span>{' '}
                              {ex.example}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* 4. Objetivos propuestos para el próximo mes (Sección 8) */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    4. Objetivos propuestos para el próximo mes (Sección 8)
                  </h3>
                  {!currentSelf || currentSelf.proposedObjectives.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Todavía no propuso objetivos en la Sección 8.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {currentSelf.proposedObjectives.map((po, i) => (
                        <div key={po.id} className="py-2.5 first:pt-0 last:pb-0">
                          <p className="text-sm font-medium text-slate-900">
                            {i + 1}. {po.description}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                            {po.expectedResult ? `Resultado esperado: ${po.expectedResult} · ` : ''}
                            Fecha estimada: {formatShortDate(po.dueDate)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {currentSelf?.textAnswers.q_s8_9 && (
                    <p className="text-xs text-slate-700 pt-2 border-t border-slate-100">
                      <span className="font-semibold text-slate-900">Compromiso de cierre: </span>
                      {currentSelf.textAnswers.q_s8_9}
                    </p>
                  )}

                  {pendingCollabObjectives.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <p className="text-xs font-medium text-slate-500">
                        Otros objetivos pendientes de acuerdo
                      </p>
                      {pendingCollabObjectives.map((obj) => (
                        <div
                          key={obj.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
                        >
                          <div>
                            <p className="text-xs font-medium text-slate-900">{obj.title}</p>
                            <p className="text-xs text-slate-500">{obj.expectedResult}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              upsertObjective({
                                id: obj.id,
                                userId: obj.userId,
                                title: obj.title,
                                expectedResult: obj.expectedResult,
                                dueDate: obj.dueDate,
                                status: obj.status,
                                agreedByLeader: true,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
                          >
                            Acordar objetivo
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 5. Satisfacción individual + Bienestar personal privado (solo líder directo) */}
                {currentSelf && (
                  <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        5. Satisfacción con la experiencia (Sección 4 · no cuenta para desempeño)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Solo vos como líder directo ves el detalle individual. RR. HH. ve únicamente promedios agregados de grupos con 3 o más personas.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {collabSatisfactionByGroup.map((g) => (
                        <div key={g.group} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                          <p className="text-xs text-slate-600 leading-snug">{g.group}</p>
                          <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-1">
                            {g.average !== null ? `${g.average.toFixed(1)} / 5` : '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                    {(currentSelf.textAnswers.q_s4_20 || currentSelf.textAnswers.q_s4_21) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                        <div>
                          <span className="font-semibold text-slate-800">Qué valora más: </span>
                          <span className="text-slate-700">{currentSelf.textAnswers.q_s4_20 || '—'}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">Qué debería mejorar el programa: </span>
                          <span className="text-slate-700">{currentSelf.textAnswers.q_s4_21 || '—'}</span>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {canShowWellbeing && (
                  <section className="bg-slate-50 border border-slate-300 rounded-xl p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-slate-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Bienestar personal (Sección 3 · estrictamente privado para vos como líder directo)
                      </h3>
                    </div>
                    {!wellbeing ? (
                      <p className="text-xs text-slate-500">
                        Sin respuestas registradas en este período.
                      </p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {wellbeingScaleQuestions.map((wq) => (
                            <div
                              key={wq.id}
                              className="bg-white border border-slate-200 rounded-lg p-3"
                            >
                              <p className="text-xs text-slate-500 line-clamp-2">{wq.text}</p>
                              <p className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-1">
                                {typeof wellbeing.scores[wq.id] === 'number'
                                  ? `${wellbeing.scores[wq.id]} / 5`
                                  : '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                        {wellbeing.textAnswers.q_s3_5 && (
                          <p className="text-xs text-slate-700">
                            <span className="font-medium text-slate-900">Comentario personal: </span>
                            {wellbeing.textAnswers.q_s3_5}
                          </p>
                        )}
                      </>
                    )}
                  </section>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('meeting')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                  >
                    <span>Registrar acuerdos y confirmar compromisos</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* VISTA 2: REGISTRO DE REUNIÓN BDC Y CONFIRMACIÓN DE COMPROMISOS (SIN CALIFICACIÓN 1-5) */}
            {activeSubTab === 'meeting' && (
              <div className="space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Registro de la reunión BDC · {cycle.periodLabel}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      En esta etapa el líder revisa la autoevaluación, comparte devolución cualitativa y confirma los compromisos del próximo período (sin calificación numérica 1 a 5).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fecha de la reunión BDC
                      </label>
                      <input
                        type="date"
                        value={meetingDate}
                        onChange={(e) => setMeetingDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Notas y acuerdos principales de la conversación
                      </label>
                      <input
                        type="text"
                        value={meetingNotes}
                        onChange={(e) => setMeetingNotes(e.target.value)}
                        placeholder="Síntesis concreta de lo conversado y prioridades acordadas..."
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Devolución y feedback del líder
                    </label>
                    <textarea
                      rows={3}
                      value={generalFeedback}
                      onChange={(e) => setGeneralFeedback(e.target.value)}
                      placeholder="Reconocimientos concretos, focos de desarrollo y acompañamiento acordado..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </section>

                {/* Confirmación / ajuste de objetivos propuestos (1 a 3 compromisos) */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        Compromisos acordados para el próximo mes ({draftCommitments.length}/3)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Precargamos los objetivos que {selectedCollab.name} propuso en la Sección 8. Confirmálos o ajustálos juntos en la reunión BDC.
                      </p>
                    </div>
                    {draftCommitments.length < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCommitments((prev) => [
                            ...prev,
                            {
                              description: '',
                              expectedResult: '',
                              ownerRole: 'collaborator',
                              dueDate: '2027-01-20',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar compromiso</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {draftCommitments.map((cmp, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Compromiso #{idx + 1}
                            {cmp.fromCollaboratorProposal && (
                              <span className="ml-2 font-normal text-amber-800">
                                (Propuesto en Sección 8 — se confirmará al guardar)
                              </span>
                            )}
                          </span>
                          {draftCommitments.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftCommitments((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                              aria-label="Quitar compromiso"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <input
                            type="text"
                            value={cmp.description}
                            onChange={(e) =>
                              setDraftCommitments((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, description: e.target.value } : c
                                )
                              )
                            }
                            placeholder="Acción concreta y verificable..."
                            className="sm:col-span-6 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                          />
                          <select
                            value={cmp.ownerRole}
                            onChange={(e) =>
                              setDraftCommitments((prev) =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, ownerRole: e.target.value as CommitmentOwnerRole }
                                    : c
                                )
                              )
                            }
                            className="sm:col-span-3 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="collaborator">Resp: Colaborador</option>
                            <option value="leader">Resp: Líder</option>
                            <option value="shared">Resp: Compartido</option>
                          </select>
                          <input
                            type="date"
                            value={cmp.dueDate}
                            onChange={(e) =>
                              setDraftCommitments((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, dueDate: e.target.value } : c
                                )
                              )
                            }
                            className="sm:col-span-3 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                          />
                        </div>
                        <input
                          type="text"
                          value={cmp.expectedResult ?? ''}
                          onChange={(e) =>
                            setDraftCommitments((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, expectedResult: e.target.value } : c
                              )
                            )
                          }
                          placeholder="Resultado esperado (opcional)..."
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                {/* Plan de mejora opcional (sugerido si hay señales discretas) */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Plan de mejora opcional {hasAnySignal ? '(sugerido por señal discreta)' : ''}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Acompañamiento concreto y verificable sin sanciones automáticas.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleAddImprovementPlanItem(
                          discreteSignals.lowDimensions[0]?.dimension ??
                            discreteSignals.lowQuestions[0]?.dimension ??
                            'responsabilidad_autonomia'
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar foco de acompañamiento</span>
                    </button>
                  </div>

                  {improvementPlan.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No hay focos de plan de mejora cargados para este período.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {improvementPlan.map((item, idx) => {
                        const updateItem = (patch: Partial<ImprovementPlanItem>) => {
                          setImprovementPlan((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, ...patch } : x))
                          );
                        };
                        return (
                          <div
                            key={idx}
                            className="bg-amber-50/40 border border-amber-200 rounded-lg p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <select
                                value={item.dimension}
                                onChange={(e) =>
                                  updateItem({ dimension: e.target.value as DimensionKey })
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                              >
                                {DIMENSION_ORDER.map((d) => (
                                  <option key={d} value={d}>
                                    {DIMENSION_LABELS[d]}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setImprovementPlan((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-xs text-slate-500 hover:text-red-600"
                              >
                                Quitar
                              </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <input
                                type="text"
                                value={item.aspectToImprove}
                                onChange={(e) => updateItem({ aspectToImprove: e.target.value })}
                                placeholder="Aspecto concreto a trabajar"
                                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={item.expectedResult}
                                onChange={(e) => updateItem({ expectedResult: e.target.value })}
                                placeholder="Resultado esperado"
                                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={item.collaboratorActions}
                                onChange={(e) =>
                                  updateItem({ collaboratorActions: e.target.value })
                                }
                                placeholder="Acciones de la persona"
                                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={item.wohrxSupport}
                                onChange={(e) => updateItem({ wohrxSupport: e.target.value })}
                                placeholder="Apoyo del líder / Wohrx"
                                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-slate-600">Fecha de revisión:</label>
                              <input
                                type="date"
                                value={item.reviewDate}
                                onChange={(e) => updateItem({ reviewDate: e.target.value })}
                                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {errorMessage && (
                  <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                    {errorMessage}
                  </p>
                )}

                {saveMessage && (
                  <div className="text-sm text-teal-900 bg-teal-50 border border-teal-200 rounded-lg px-4 py-3 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>{saveMessage}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => handleSaveAction('revisado_lider')}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    Guardar lectura (Revisado por líder)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAction('reunion_realizada')}
                    className="px-4 py-2 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-lg whitespace-nowrap"
                  >
                    Registrar reunión realizada
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAction('cerrado')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
                  >
                    Cerrar BDC y confirmar compromisos
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
