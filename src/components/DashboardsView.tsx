import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Send,
  Shield,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { AreaName, DimensionKey, ObjectiveStatus } from '../types/bdc';
import {
  ALL_AREAS,
  BDC_STATUS_LABELS,
  COMMITMENT_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  OBJECTIVE_STATUS_LABELS,
  computeAreaMetrics,
  computeSatisfactionGroupAggregates,
  detectPersistentLowRatings,
  formatShortDate,
  getSortedCycles,
} from '../utils/calculations';
import {
  exportGeneralCsv,
  exportGeneralPdf,
  exportIndividualCsv,
  exportIndividualPdf,
} from '../utils/exports';
import {
  canAccessGeneralReports,
  canSwitchEvaluationPeriod,
  hasHrPermissions,
  hasRole,
  isEvaluatedCollaborator,
  isSystemAccount,
} from '../utils/permissions';
import { DimensionLineChart, DimensionRadarChart } from './Charts';

const OBJECTIVE_STATUS_BADGE_STYLE: Record<ObjectiveStatus, string> = {
  pendiente: 'text-amber-700',
  en_progreso: 'text-[#003f9b]',
  completado: 'text-emerald-700',
  bloqueado: 'text-[#c8175f]',
};

export const DashboardsView: React.FC = () => {
  const {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    getMentorOf,
    toggleCycleStatus,
    updateCycleDueDate,
    sendReminderNotification,
    generateHrReportForAdmin,
  } = useBdc();

  if (!currentUser) return null;

  const canSeeGeneral = canAccessGeneralReports(currentUser);
  const canSeeIndividual = hasRole(currentUser, 'collaborator') && !isSystemAccount(currentUser);

  const [tab, setTab] = useState<'individual' | 'general'>(
    canSeeIndividual ? 'individual' : 'general'
  );
  const [reportScope, setReportScope] = useState<'monthly' | 'quarterly'>('monthly');
  const [satisfactionAreaFilter, setSatisfactionAreaFilter] = useState<'all' | AreaName>('all');
  const [remindedIds, setRemindedIds] = useState<string[]>([]);
  const [hrStatusMsg, setHrStatusMsg] = useState('');
  const [hrReportNote, setHrReportNote] = useState('');
  const [hrReportFeedback, setHrReportFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const canSwitchPeriod = canSwitchEvaluationPeriod(currentUser);
  const cycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const currentOpenCycle =
    cycles.find((c) => c.status === 'abierto') ?? cycles[cycles.length - 1];
  const selectedCycle = canSwitchPeriod
    ? (cycles.find((c) => c.id === activeCycleId) ?? currentOpenCycle)
    : currentOpenCycle;

  const evaluatedCollaborators = useMemo(
    () => db.users.filter(isEvaluatedCollaborator),
    [db.users]
  );

  // Datos Individuales
  const mySelfAssessments = db.selfAssessments.filter((s) => s.userId === currentUser.id);
  const myObjectives = db.objectives.filter((o) => o.userId === currentUser.id);
  const myCommitments = db.commitments.filter((c) => c.collaboratorId === currentUser.id);

  const lineSeries = useMemo(() => {
    return cycles.map((c) => {
      const sa = mySelfAssessments.find((s) => s.cycleId === c.id && s.status === 'enviada');
      return { periodLabel: c.shortLabel, values: sa?.dimensionAverages ?? {} };
    });
  }, [cycles, mySelfAssessments]);

  const currentSa = mySelfAssessments.find((s) => s.cycleId === selectedCycle.id);

  // Datos Generales (exclusivo para miembros del área RRHH y Operaciones)
  const targetCyclesForGeneral =
    reportScope === 'quarterly'
      ? cycles.filter((c) => c.quarter === selectedCycle.quarter)
      : [selectedCycle];

  const generalStats = useMemo(() => {
    const totalSlots = evaluatedCollaborators.length * targetCyclesForGeneral.length;
    const submittedSlots = targetCyclesForGeneral.reduce((acc, c) => {
      const count = evaluatedCollaborators.filter((u) =>
        db.selfAssessments.some(
          (sa) => sa.cycleId === c.id && sa.userId === u.id && sa.status === 'enviada'
        )
      ).length;
      return acc + count;
    }, 0);

    const closedWithCommitmentsSlots = targetCyclesForGeneral.reduce((acc, c) => {
      const count = evaluatedCollaborators.filter((u) => {
        const lr = db.leaderReviews.find(
          (r) =>
            r.cycleId === c.id &&
            r.collaboratorId === u.id &&
            (r.bdcStatus === 'reunion_realizada' || r.bdcStatus === 'cerrado')
        );
        if (!lr) return false;
        return db.commitments.some(
          (cmp) =>
            (cmp.sourceReviewId === lr.id ||
              (cmp.cycleId === c.id && cmp.collaboratorId === u.id)) &&
            cmp.progressStatus !== 'propuesto_colaborador'
        );
      }).length;
      return acc + count;
    }, 0);

    const overallParticipation =
      totalSlots > 0 ? Math.round((submittedSlots / totalSlots) * 100) : 0;
    const bdcWithCommitmentsRate =
      totalSlots > 0 ? Math.round((closedWithCommitmentsSlots / totalSlots) * 100) : 0;

    const evaluatedIds = new Set(evaluatedCollaborators.map((u) => u.id));
    const relevantObjectives = db.objectives.filter((o) => evaluatedIds.has(o.userId));
    const totalObjectives = relevantObjectives.length;
    const completedObjectives = relevantObjectives.filter((o) => o.status === 'completado').length;
    const objectivesCompletedRate =
      totalObjectives > 0 ? Math.round((completedObjectives / totalObjectives) * 100) : 0;

    const areaTrends =
      reportScope === 'monthly'
        ? computeAreaMetrics(
            db.users,
            selectedCycle.id,
            db.selfAssessments,
            db.leaderReviews,
            db.commitments
          )
        : ALL_AREAS.map((area) => {
            const areaUsers = evaluatedCollaborators.filter((u) => u.area === area);
            const memberCount = areaUsers.length;
            const userIds = new Set(areaUsers.map((u) => u.id));
            const areaSlots = memberCount * targetCyclesForGeneral.length;

            let areaSubmitted = 0;
            let areaWithCmp = 0;
            const uniqueRespondents = new Set<string>();
            const averagesByDimension: Partial<Record<DimensionKey, number>> = {};

            for (const cyc of targetCyclesForGeneral) {
              const subs = db.selfAssessments.filter(
                (sa) => sa.cycleId === cyc.id && userIds.has(sa.userId) && sa.status === 'enviada'
              );
              areaSubmitted += subs.length;
              subs.forEach((s) => uniqueRespondents.add(s.userId));

              areaWithCmp += db.leaderReviews.filter(
                (lr) =>
                  lr.cycleId === cyc.id &&
                  userIds.has(lr.collaboratorId) &&
                  (lr.bdcStatus === 'reunion_realizada' || lr.bdcStatus === 'cerrado') &&
                  db.commitments.some(
                    (cmp) =>
                      cmp.sourceReviewId === lr.id &&
                      cmp.progressStatus !== 'propuesto_colaborador'
                  )
              ).length;
            }

            const isAnonymityProtected = memberCount < 3 || uniqueRespondents.size < 3;

            if (!isAnonymityProtected) {
              for (const dim of DIMENSION_ORDER) {
                const vals: number[] = [];
                for (const cyc of targetCyclesForGeneral) {
                  for (const uid of userIds) {
                    const sa = db.selfAssessments.find(
                      (s) => s.cycleId === cyc.id && s.userId === uid && s.status === 'enviada'
                    );
                    const v = sa?.dimensionAverages[dim];
                    if (typeof v === 'number') vals.push(v);
                  }
                }
                if (vals.length >= 3) {
                  averagesByDimension[dim] =
                    Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
                }
              }
            }

            return {
              area,
              memberCount,
              isAnonymityProtected,
              averagesByDimension,
              participationRate: areaSlots > 0 ? Math.round((areaSubmitted / areaSlots) * 100) : 0,
              closedWithCommitmentsRate:
                areaSlots > 0 ? Math.round((areaWithCmp / areaSlots) * 100) : 0,
            };
          });

    return {
      overallParticipation,
      bdcWithCommitmentsRate,
      objectivesCompletedRate,
      totalObjectives,
      completedObjectives,
      areaTrends,
    };
  }, [evaluatedCollaborators, targetCyclesForGeneral, db, reportScope, selectedCycle.id]);

  // Promedios agregados de Satisfacción por grupo para RR. HH. (mínimo 3 personas)
  const satisfactionAggregates = useMemo(() => {
    const allowedUserIds =
      satisfactionAreaFilter === 'all'
        ? new Set(evaluatedCollaborators.map((u) => u.id))
        : new Set(
            evaluatedCollaborators
              .filter((u) => u.area === satisfactionAreaFilter)
              .map((u) => u.id)
          );
    return computeSatisfactionGroupAggregates({
      cycleIds: targetCyclesForGeneral.map((c) => c.id),
      selfAssessments: db.selfAssessments,
      templates: db.formTemplates,
      allowedUserIds,
      hrMetricBuckets: db.hrMetricBuckets,
    });
  }, [
    satisfactionAreaFilter,
    evaluatedCollaborators,
    targetCyclesForGeneral,
    db.selfAssessments,
    db.formTemplates,
    db.hrMetricBuckets,
  ]);

  // Alertas discretas RR. HH. sin exponer respuestas ni puntajes individuales
  const hrPersistentAlerts = useMemo(() => {
    if (!hasHrPermissions(currentUser)) return [];
    return evaluatedCollaborators
      .map((u) => ({
        user: u,
        mentor: getMentorOf(u.id),
        alerts: detectPersistentLowRatings(u.id, db.reviewCycles, db.selfAssessments),
      }))
      .filter((x) => x.alerts.length > 0);
  }, [currentUser, evaluatedCollaborators, getMentorOf, db.reviewCycles, db.selfAssessments]);

  const sentHrReports = useMemo(
    () =>
      db.notifications
        .filter((n) => n.type === 'hr_report')
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)),
    [db.notifications]
  );

  if (!canSeeIndividual && !canSeeGeneral) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-2">
        <div className="flex items-center gap-2 text-slate-900">
          <Shield className="w-5 h-5 text-teal-700" />
          <h1 className="text-lg font-bold">Panel no habilitado para este perfil</h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          {isSystemAccount(currentUser)
            ? 'La cuenta Administrador gestiona usuarios, permisos, plantillas y períodos, pero no accede al contenido confidencial ni a dashboards de desempeño.'
            : 'Este perfil tiene función exclusiva de Líder sobre sus colaboradores directos y no posee autoevaluación propia ni acceso a reportes generales.'}
        </p>
      </div>
    );
  }

  const effectiveTab: 'individual' | 'general' =
    tab === 'general' && canSeeGeneral
      ? 'general'
      : canSeeIndividual
        ? 'individual'
        : 'general';

  return (
    <div className="space-y-8">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Wohrx Global Internship Program · Dashboards y reportes por dimensión
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Indicadores y reportes BDC
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canSeeGeneral && canSeeIndividual && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('individual')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  effectiveTab === 'individual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mi dashboard
              </button>
              <button
                type="button"
                onClick={() => setTab('general')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  effectiveTab === 'general'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Panel general RR. HH.
              </button>
            </div>
          )}

          {canSwitchPeriod ? (
            <select
              value={selectedCycle.id}
              onChange={(e) => setActiveCycleId(e.target.value)}
              className="px-3.5 py-2 text-sm bg-[#eef3fb] border border-[#c9d7ec] rounded-xl text-[#141313] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]/40 focus:border-[#003f9b]"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.periodLabel}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-medium text-slate-600 shrink-0">
              Período actual: <span className="font-semibold text-[#002863]">{selectedCycle.periodLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* DASHBOARD INDIVIDUAL */}
      {effectiveTab === 'individual' && canSeeIndividual && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Evolución de tus 5 dimensiones de desempeño (sin puntaje global único; excluye Bienestar, Satisfacción y «No aplica»).
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportIndividualCsv({
                    user: currentUser,
                    mentor: getMentorOf(currentUser.id),
                    cycles,
                    selfAssessments: db.selfAssessments,
                    leaderReviews: db.leaderReviews,
                    objectives: db.objectives,
                    commitments: db.commitments,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportIndividualPdf({
                    user: currentUser,
                    mentor: getMentorOf(currentUser.id),
                    cycles,
                    selfAssessments: db.selfAssessments,
                    leaderReviews: db.leaderReviews,
                    objectives: db.objectives,
                    commitments: db.commitments,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Exportar PDF</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
              <div aria-hidden="true" className="h-1 w-full wohrx-top-strip" />
              <div className="p-6">
                <DimensionLineChart
                  title="Evolución mensual por dimensión (autoevaluación)"
                  series={lineSeries}
                />
              </div>
            </section>

            <section className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
              <div aria-hidden="true" className="h-1 w-full wohrx-top-strip" />
              <div className="p-6 space-y-3">
                <h3 className="text-sm font-semibold text-[#002863]">
                  Perfil de dimensiones ({selectedCycle.shortLabel})
                </h3>
                <DimensionRadarChart selfValues={currentSa?.dimensionAverages} />
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-3 shadow-xs">
              <h3 className="text-sm font-semibold text-[#002863]">
                Estado de objetivos ({myObjectives.length})
              </h3>
              {myObjectives.length === 0 ? (
                <p className="text-xs text-slate-500">No registraste objetivos todavía.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myObjectives.map((obj) => (
                    <div
                      key={obj.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-[#141313]">{obj.title}</span>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${OBJECTIVE_STATUS_BADGE_STYLE[obj.status]}`}
                      >
                        {OBJECTIVE_STATUS_LABELS[obj.status]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Próximos pasos y compromisos ({myCommitments.length})
              </h3>
              {myCommitments.length === 0 ? (
                <p className="text-xs text-slate-500">Sin compromisos registrados.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myCommitments.slice(0, 5).map((cmp) => (
                    <div key={cmp.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-sm text-slate-800">{cmp.description}</p>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {COMMITMENT_STATUS_LABELS[cmp.progressStatus]} · Vence{' '}
                        {formatShortDate(cmp.dueDate)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* PANEL GENERAL RR. HH. (EXCLUSIVO PARA INTEGRANTES DE RRHH Y OPERACIONES) */}
      {effectiveTab === 'general' && canSeeGeneral && (
        <div className="space-y-8">
          {/* Gestión operativa del período por RR. HH. */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-900">
                <Calendar className="w-4 h-4 text-teal-700" />
                <h2 className="text-sm font-semibold">
                  Gestión operativa del ciclo ({selectedCycle.periodLabel}) · Permiso RR. HH.
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Abrí, cerrá o reabrí el ciclo y ajustá la fecha límite. Para consultar o corregir evaluaciones, gestionar supervisores y configurar formularios, usá las secciones de «Recursos Humanos» en el menú lateral. Bienestar personal sigue siendo estrictamente confidencial.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-slate-600">Límite:</label>
                <input
                  type="date"
                  value={selectedCycle.dueDate}
                  onChange={(e) => {
                    updateCycleDueDate(selectedCycle.id, e.target.value);
                    setHrStatusMsg(`Fecha límite de ${selectedCycle.periodLabel} actualizada.`);
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white tabular-nums"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  toggleCycleStatus(selectedCycle.id);
                  setHrStatusMsg(
                    `Estado de ${selectedCycle.periodLabel} actualizado a ${
                      selectedCycle.status === 'abierto' ? 'cerrado' : 'abierto'
                    }.`
                  );
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                  selectedCycle.status === 'abierto'
                    ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                    : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                }`}
              >
                {selectedCycle.status === 'abierto' ? 'Cerrar período' : 'Reabrir período'}
              </button>
            </div>
          </section>

          {hrStatusMsg && (
            <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-4 py-2.5">
              {hrStatusMsg}
            </p>
          )}

          {/* Selector Mensual vs Reporte Trimestral Consolidado + Descargas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setReportScope('monthly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  reportScope === 'monthly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ciclo mensual ({selectedCycle.shortLabel})
              </button>
              <button
                type="button"
                onClick={() => setReportScope('quarterly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  reportScope === 'quarterly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Consolidado trimestral ({selectedCycle.quarter})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportGeneralCsv({
                    title:
                      reportScope === 'quarterly'
                        ? `Reporte Trimestral Consolidado ${selectedCycle.quarter}`
                        : `Reporte Mensual ${selectedCycle.periodLabel}`,
                    periodLabel:
                      reportScope === 'quarterly'
                        ? selectedCycle.quarter
                        : selectedCycle.periodLabel,
                    areaTrends: generalStats.areaTrends,
                    satisfactionGroups: satisfactionAggregates,
                    overallParticipation: generalStats.overallParticipation,
                    bdcWithCommitmentsRate: generalStats.bdcWithCommitmentsRate,
                    objectivesCompletedRate: generalStats.objectivesCompletedRate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportGeneralPdf({
                    title:
                      reportScope === 'quarterly'
                        ? `Reporte Trimestral Consolidado ${selectedCycle.quarter}`
                        : `Reporte Mensual ${selectedCycle.periodLabel}`,
                    periodLabel:
                      reportScope === 'quarterly'
                        ? selectedCycle.quarter
                        : selectedCycle.periodLabel,
                    areaTrends: generalStats.areaTrends,
                    satisfactionGroups: satisfactionAggregates,
                    overallParticipation: generalStats.overallParticipation,
                    bdcWithCommitmentsRate: generalStats.bdcWithCommitmentsRate,
                    objectivesCompletedRate: generalStats.objectivesCompletedRate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Descargar PDF</span>
              </button>
            </div>
          </div>

          {reportScope === 'quarterly' && (
            <p className="text-xs text-slate-600 bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5">
              Consolidado automático del trimestre {selectedCycle.quarter} (
              {targetCyclesForGeneral.map((c) => c.shortLabel).join(', ')}) calculado a partir de los ciclos mensuales.
            </p>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Participación autoevaluaciones</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {generalStats.overallParticipation}%
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">Meta institucional: 90%</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">BDC con compromisos confirmados</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {generalStats.bdcWithCommitmentsRate}%
              </p>
              <p className="text-xs text-slate-500 mt-1">Reuniones cerradas con acuerdos</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Cumplimiento de objetivos</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {generalStats.objectivesCompletedRate}%
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {generalStats.completedObjectives} de {generalStats.totalObjectives} objetivos
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Colaboradores evaluados</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {evaluatedCollaborators.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Bienestar personal sigue reservado</p>
            </div>
          </div>

          {/* Generar y enviar reporte agregado al Administrador */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#002863]">
                  Generar reporte agregado para Administración
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Envía los indicadores agregados del{' '}
                  <span className="font-semibold text-slate-700">
                    {reportScope === 'quarterly'
                      ? `consolidado trimestral (${selectedCycle.quarter})`
                      : `ciclo mensual (${selectedCycle.periodLabel})`}
                  </span>{' '}
                  a la bandeja «Reportes RR. HH.» del Administrador (respeta privacidad &lt;3 personas y excluye bienestar).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetPeriodLabel =
                    reportScope === 'quarterly'
                      ? selectedCycle.quarter
                      : selectedCycle.periodLabel;
                  const res = generateHrReportForAdmin({
                    scope: reportScope,
                    periodLabel: targetPeriodLabel,
                    cycleId: selectedCycle.id,
                    executiveNote: hrReportNote,
                    overallParticipation: generalStats.overallParticipation,
                    bdcWithCommitmentsRate: generalStats.bdcWithCommitmentsRate,
                    objectivesCompletedRate: generalStats.objectivesCompletedRate,
                    totalObjectives: generalStats.totalObjectives,
                    completedObjectives: generalStats.completedObjectives,
                    evaluatedCount: evaluatedCollaborators.length,
                    hrAlertsCount: hrPersistentAlerts.length,
                    areaTrends: generalStats.areaTrends,
                    satisfactionGroups: satisfactionAggregates,
                  });
                  if (!res.ok) {
                    setHrReportFeedback({
                      ok: false,
                      text: res.error ?? 'No se pudo generar el reporte para Administración.',
                    });
                  } else {
                    setHrReportNote('');
                    setHrReportFeedback({
                      ok: true,
                      text: `Reporte de ${targetPeriodLabel} generado y enviado a la sección «Reportes RR. HH.» de Administración.`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg whitespace-nowrap shrink-0 self-start md:self-center"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Generar y enviar a Administración</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nota ejecutiva o síntesis de RR. HH. (opcional)
              </label>
              <textarea
                rows={2}
                value={hrReportNote}
                onChange={(e) => {
                  setHrReportNote(e.target.value);
                  if (hrReportFeedback) setHrReportFeedback(null);
                }}
                placeholder="Ej. Cierre estable en Tecnología y Operaciones; se sugiere reforzar seguimiento de acuerdos antes del próximo ciclo."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003f9b]"
              />
            </div>

            {hrReportFeedback && (
              <div
                className={`flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs border ${
                  hrReportFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{hrReportFeedback.text}</span>
              </div>
            )}

            {sentHrReports.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Últimos reportes enviados a Administración ({sentHrReports.length})
                </p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {sentHrReports.slice(0, 4).map((rep) => (
                    <div
                      key={rep.id}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{rep.title}</p>
                        <p className="text-slate-500 truncate">
                          {rep.emailSubject} · {formatShortDate(rep.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-medium whitespace-nowrap shrink-0 self-start sm:self-center ${
                          rep.read
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {rep.read ? 'Revisado por Administración' : 'Pendiente de revisión'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Alerta discreta para RR. HH. (sin exponer respuestas ni puntajes individuales) */}
          {hrPersistentAlerts.length > 0 && (
            <section className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h2 className="text-sm font-semibold">
                  Avisos discretos de acompañamiento (RR. HH.)
                </h2>
              </div>
              {hrPersistentAlerts.map(({ user, mentor, alerts }) => (
                <p key={user.id} className="text-xs text-amber-900">
                  <span className="font-semibold">{user.area}: </span>
                  se sugiere coordinar acompañamiento con el líder directo ({mentor?.name ?? 'Sin asignar'}) por seguimiento sostenido en {alerts[0]?.cycleLabels.join(' y ')}. (Detalle confidencial visible solo para el líder directo.)
                </p>
              ))}
            </section>
          )}

          {/* Satisfacción con la experiencia: Promedios agregados por grupo (mín. 3 personas) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Satisfacción con la experiencia — Promedios agregados por grupo
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  No cuenta para desempeño. Se publica solo si respondieron al menos 3 personas en el segmento seleccionado; nunca expone respuestas individuales ni comentarios abiertos.
                </p>
              </div>
              <select
                value={satisfactionAreaFilter}
                onChange={(e) => setSatisfactionAreaFilter(e.target.value as 'all' | AreaName)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 shrink-0"
              >
                <option value="all">Toda la organización</option>
                {ALL_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {satisfactionAggregates.map((item) => (
                <div
                  key={item.group}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
                >
                  <p className="text-xs font-medium text-slate-700 leading-snug">{item.group}</p>
                  {item.isAnonymityProtected || item.average === null ? (
                    <p className="text-xs italic text-slate-500 pt-1">
                      Reservado por privacidad (menos de 3 respuestas)
                    </p>
                  ) : (
                    <p className="text-2xl font-mono font-bold text-slate-900 tabular-nums">
                      {item.average.toFixed(1)}
                      <span className="text-xs font-normal text-slate-400"> / 5</span>
                    </p>
                  )}
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.respondentCount} persona(s) respondieron
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Tendencias por área y dimensión de desempeño con regla < 3 personas */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tendencias de desempeño por área y dimensión
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Solo las 5 dimensiones de desempeño (excluye Bienestar, Satisfacción y «No aplica»). Áreas con menos de 3 personas o menos de 3 respuestas quedan reservadas por privacidad.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Área</th>
                    <th className="py-2.5 text-right font-medium">Personas</th>
                    <th className="py-2.5 text-right font-medium">Participación</th>
                    <th className="py-2.5 text-right font-medium">BDC c/ comp.</th>
                    {DIMENSION_ORDER.map((d) => (
                      <th
                        key={d}
                        className="py-2.5 text-right font-medium whitespace-nowrap pl-3"
                      >
                        {DIMENSION_LABELS[d].split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {generalStats.areaTrends.map((row) => (
                    <tr key={row.area} className="hover:bg-slate-50/70">
                      <td className="py-3 font-medium text-slate-900">{row.area}</td>
                      <td className="py-3 text-right font-mono text-slate-600">{row.memberCount}</td>
                      <td className="py-3 text-right font-mono text-slate-800">
                        {row.participationRate}%
                      </td>
                      <td className="py-3 text-right font-mono text-slate-800">
                        {row.closedWithCommitmentsRate}%
                      </td>
                      {row.isAnonymityProtected ? (
                        <td
                          colSpan={DIMENSION_ORDER.length}
                          className="py-3 text-right text-xs text-slate-500 italic"
                        >
                          Reservado por privacidad (menos de 3 personas/respuestas)
                        </td>
                      ) : (
                        DIMENSION_ORDER.map((dim) => {
                          const val = row.averagesByDimension[dim];
                          return (
                            <td
                              key={dim}
                              className="py-3 text-right font-mono font-medium text-slate-900 pl-3"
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
          </section>

          {/* Seguimiento operativo del cumplimiento (Bienestar solo Completado/Pendiente) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Estado de cumplimiento del ciclo ({selectedCycle.periodLabel})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                RR. HH. verifica cumplimiento y envía recordatorios desde este resumen. De Bienestar personal solo se visualiza si fue completado o no.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 text-left font-medium">Colaborador</th>
                    <th className="py-2 text-left font-medium">Área</th>
                    <th className="py-2 text-left font-medium">Líder directo</th>
                    <th className="py-2 text-left font-medium">Estado BDC</th>
                    <th className="py-2 text-left font-medium">Bienestar</th>
                    <th className="py-2 text-right font-medium">Recordatorio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {evaluatedCollaborators.map((u) => {
                    const mentor = getMentorOf(u.id);
                    const sa = db.selfAssessments.find(
                      (s) => s.cycleId === selectedCycle.id && s.userId === u.id
                    );
                    const lr = db.leaderReviews.find(
                      (r) => r.cycleId === selectedCycle.id && r.collaboratorId === u.id
                    );
                    const wb = db.wellbeingResponses.find(
                      (w) => w.cycleId === selectedCycle.id && w.userId === u.id
                    );
                    const status =
                      lr?.bdcStatus ??
                      (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
                    const wellbeingCompleted = Boolean(wb?.completed || sa?.wellbeingCompleted);
                    const isPending = status === 'abierto';
                    const alreadyReminded = remindedIds.includes(`${selectedCycle.id}_${u.id}`);

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 font-medium text-slate-900">{u.name}</td>
                        <td className="py-2.5 text-slate-600">{u.area ?? 'Sin área'}</td>
                        <td className="py-2.5 text-slate-600">{mentor?.name ?? '—'}</td>
                        <td className="py-2.5 text-slate-800">{BDC_STATUS_LABELS[status]}</td>
                        <td className="py-2.5 text-xs text-slate-600">
                          {wellbeingCompleted ? 'Completado' : 'Pendiente'}
                        </td>
                        <td className="py-2.5 text-right">
                          {isPending && selectedCycle.status === 'abierto' ? (
                            <button
                              type="button"
                              onClick={() => {
                                sendReminderNotification(u.id, selectedCycle.id);
                                setRemindedIds((prev) => [
                                  ...prev,
                                  `${selectedCycle.id}_${u.id}`,
                                ]);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>{alreadyReminded ? 'Enviado' : 'Recordar'}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
