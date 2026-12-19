import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileText,
  History,
  Lock,
  RotateCcw,
  Search,
  Send,
  Shield,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  AreaName,
  BdcStatus,
  ScaleAnswerValue,
  User,
} from '../types/bdc';
import {
  ALL_AREAS,
  BDC_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  DIMENSION_SHORT_LABELS,
  HrScopeReportType,
  computeAreaMetrics,
  computeHrScopeReport,
  computeSatisfactionGroupAggregates,
  detectPersistentLowRatings,
  formatShortDate,
  getSortedCycles,
} from '../utils/calculations';
import { exportHrDetailedCsv, exportHrDetailedPdf } from '../utils/exports';
import {
  canAccessHrWorkspace,
  canBeLeader,
  formatUserFunctions,
  isEvaluatedCollaborator,
  isVisiblePerson,
} from '../utils/permissions';
import { willExceedTwoRoles } from '../utils/validations';
import { DimensionLineChart } from './Charts';
import { CycleManagementPanel } from './CycleManagementPanel';
import { TemplateAdminPanel } from './TemplateAdminPanel';

export type HrTab = 'evaluations' | 'supervisors' | 'cycles' | 'forms' | 'reports';

interface HrWorkspaceViewProps {
  activeTab: HrTab;
}

const BDC_STATUS_STYLE: Record<BdcStatus, string> = {
  abierto: 'bg-slate-100 text-slate-700 border-slate-200',
  autoevaluacion_enviada: 'bg-blue-50 text-[#003f9b] border-blue-200',
  revisado_lider: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  reunion_realizada: 'bg-teal-50 text-teal-800 border-teal-200',
  cerrado: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

function formatFormSectionTitle(title: string, displayOrder: number): string {
  const cleaned = title.replace(/^Sección\s+\d+\.\s*/i, '');
  return `Sección ${displayOrder}. ${cleaned}`;
}

export const HrWorkspaceView: React.FC<HrWorkspaceViewProps> = ({ activeTab }) => {
  const {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    getMentorOf,
    getAssignedCollaborators,
    getCycleTemplate,
    reopenEvaluationByHr,
    correctEvaluationByHr,
    assignMentor,
    toggleLeaderRoleByHr,
    generateHrReportForAdmin,
  } = useBdc();

  const sortedCycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const selectedCycle =
    sortedCycles.find((c) => c.id === activeCycleId) ?? sortedCycles[sortedCycles.length - 1];

  const evaluatedCollaborators = useMemo(
    () => db.users.filter(isEvaluatedCollaborator).sort((a, b) => a.name.localeCompare(b.name)),
    [db.users]
  );
  const leadersPool = useMemo(
    () => db.users.filter(canBeLeader).sort((a, b) => a.name.localeCompare(b.name)),
    [db.users]
  );
  const visiblePeople = useMemo(
    () => db.users.filter(isVisiblePerson).sort((a, b) => a.name.localeCompare(b.name)),
    [db.users]
  );

  // Estado tab Evaluaciones
  const [evalSearch, setEvalSearch] = useState('');
  const [evalAreaFilter, setEvalAreaFilter] = useState<'all' | AreaName>('all');
  const [evalMentorFilter, setEvalMentorFilter] = useState<string>('all');
  const [evalStatusFilter, setEvalStatusFilter] = useState<
    'all' | 'pendiente' | 'enviada' | 'cerrado'
  >('all');
  const [selectedCollabId, setSelectedCollabId] = useState<string>(
    evaluatedCollaborators[0]?.id ?? ''
  );
  const [evalFeedbackMsg, setEvalFeedbackMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Modal Reabrir evaluación
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenTarget, setReopenTarget] = useState<'self_assessment' | 'leader_review' | 'both'>(
    'both'
  );
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState('');

  // Modal Corregir respuestas / feedback
  const [correctModalOpen, setCorrectModalOpen] = useState(false);
  const [correctTab, setCorrectTab] = useState<'self' | 'leader'>('self');
  const [draftScaleAnswers, setDraftScaleAnswers] = useState<Record<string, ScaleAnswerValue>>({});
  const [draftTextAnswers, setDraftTextAnswers] = useState<Record<string, string>>({});
  const [draftExampleAnswers, setDraftExampleAnswers] = useState<Record<string, string>>({});
  const [draftGeneralFeedback, setDraftGeneralFeedback] = useState('');
  const [draftMeetingNotes, setDraftMeetingNotes] = useState('');
  const [draftMeetingDate, setDraftMeetingDate] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [correctError, setCorrectError] = useState('');

  // Estado tab Supervisores
  const [supSearch, setSupSearch] = useState('');
  const [supAreaFilter, setSupAreaFilter] = useState<'all' | AreaName>('all');
  const [supFeedback, setSupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingLeaderWarningUser, setPendingLeaderWarningUser] = useState<User | null>(null);

  // Estado tab Informes RR. HH.
  const [reportScope, setReportScope] = useState<HrScopeReportType>('organization');
  const [reportTargetId, setReportTargetId] = useState<string>('');
  const [adminReportScope, setAdminReportScope] = useState<'monthly' | 'quarterly'>('monthly');
  const [adminReportNote, setAdminReportNote] = useState('');
  const [adminReportFeedback, setAdminReportFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  if (!currentUser || !canAccessHrWorkspace(currentUser)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-2">
        <div className="flex items-center gap-2 text-[#002863]">
          <Shield className="w-5 h-5 text-[#003f9b]" />
          <h1 className="text-lg font-bold">Acceso exclusivo de Recursos Humanos</h1>
        </div>
        <p className="text-sm text-slate-600">
          Esta sección está habilitada únicamente para integrantes activos del área RRHH y Operaciones.
        </p>
      </div>
    );
  }

  // Filtrado en Evaluaciones
  const filteredCollaborators = useMemo(() => {
    const q = evalSearch.trim().toLowerCase();
    return evaluatedCollaborators.filter((u) => {
      if (evalAreaFilter !== 'all' && u.area !== evalAreaFilter) return false;
      const mentor = getMentorOf(u.id);
      if (evalMentorFilter !== 'all' && mentor?.id !== evalMentorFilter) return false;

      if (selectedCycle && evalStatusFilter !== 'all') {
        const sa = db.selfAssessments.find(
          (s) => s.cycleId === selectedCycle.id && s.userId === u.id
        );
        const lr = db.leaderReviews.find(
          (r) => r.cycleId === selectedCycle.id && r.collaboratorId === u.id
        );
        const st: BdcStatus =
          lr?.bdcStatus ?? (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
        if (evalStatusFilter === 'pendiente' && st !== 'abierto') return false;
        if (evalStatusFilter === 'enviada' && sa?.status !== 'enviada') return false;
        if (evalStatusFilter === 'cerrado' && st !== 'cerrado' && st !== 'reunion_realizada') {
          return false;
        }
      }

      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.title.toLowerCase().includes(q) ||
        (u.area ?? '').toLowerCase().includes(q) ||
        (mentor?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    evaluatedCollaborators,
    evalSearch,
    evalAreaFilter,
    evalMentorFilter,
    evalStatusFilter,
    selectedCycle,
    db.selfAssessments,
    db.leaderReviews,
    getMentorOf,
  ]);

  const selectedCollab =
    filteredCollaborators.find((u) => u.id === selectedCollabId) ??
    filteredCollaborators[0] ??
    evaluatedCollaborators[0];

  const selectedTemplate = selectedCycle ? getCycleTemplate(selectedCycle.id) : db.formTemplates[0];
  const selectedSa =
    selectedCollab && selectedCycle
      ? db.selfAssessments.find(
          (s) => s.cycleId === selectedCycle.id && s.userId === selectedCollab.id
        )
      : undefined;
  const selectedLr =
    selectedCollab && selectedCycle
      ? db.leaderReviews.find(
          (r) => r.cycleId === selectedCycle.id && r.collaboratorId === selectedCollab.id
        )
      : undefined;
  const selectedWb =
    selectedCollab && selectedCycle
      ? db.wellbeingResponses.find(
          (w) => w.cycleId === selectedCycle.id && w.userId === selectedCollab.id
        )
      : undefined;
  const selectedMentor = selectedCollab ? getMentorOf(selectedCollab.id) : undefined;
  const selectedBdcStatus: BdcStatus =
    selectedLr?.bdcStatus ??
    (selectedSa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
  const selectedWellbeingDone = Boolean(selectedWb?.completed || selectedSa?.wellbeingCompleted);

  const evaluationHistoryLogs = useMemo(() => {
    if (!selectedCollab || !selectedCycle) return [];
    const expectedSaId = selectedSa?.id ?? `sa_${selectedCycle.id}_${selectedCollab.id}`;
    const expectedLrId = selectedLr?.id ?? `lr_${selectedCycle.id}_${selectedCollab.id}`;
    return db.auditLogs.filter(
      (log) =>
        log.entityId === expectedSaId ||
        log.entityId === expectedLrId ||
        ((log.entityType === 'self_assessment' || log.entityType === 'leader_review') &&
          log.summary.includes(selectedCollab.name) &&
          log.summary.includes(selectedCycle.periodLabel))
    );
  }, [db.auditLogs, selectedCollab, selectedCycle, selectedSa?.id, selectedLr?.id]);

  // Preparar modal de corrección
  const openCorrectModal = (initialTab: 'self' | 'leader') => {
    setCorrectError('');
    setCorrectReason('');
    setCorrectTab(initialTab);
    setDraftScaleAnswers({ ...(selectedSa?.scaleAnswers ?? {}) });
    setDraftTextAnswers({ ...(selectedSa?.textAnswers ?? {}) });
    setDraftExampleAnswers({ ...(selectedSa?.exampleAnswers ?? {}) });
    setDraftGeneralFeedback(selectedLr?.generalFeedback ?? '');
    setDraftMeetingNotes(selectedLr?.meetingNotes ?? '');
    setDraftMeetingDate(selectedLr?.meetingDate ?? '');
    setCorrectModalOpen(true);
  };

  const handleConfirmReopen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycle || !selectedCollab) return;
    setReopenError('');
    const res = reopenEvaluationByHr({
      cycleId: selectedCycle.id,
      collaboratorId: selectedCollab.id,
      target: reopenTarget,
      reason: reopenReason,
    });
    if (!res.ok) {
      setReopenError(res.error);
      return;
    }
    setReopenModalOpen(false);
    setReopenReason('');
    setEvalFeedbackMsg({
      ok: true,
      text: `Evaluación de ${selectedCollab.name} (${selectedCycle.periodLabel}) reabierta y registrada en el historial.`,
    });
  };

  const handleConfirmCorrection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycle || !selectedCollab) return;
    setCorrectError('');
    const res = correctEvaluationByHr({
      cycleId: selectedCycle.id,
      collaboratorId: selectedCollab.id,
      scaleAnswers: selectedSa ? draftScaleAnswers : undefined,
      textAnswers: selectedSa ? draftTextAnswers : undefined,
      exampleAnswers: selectedSa ? draftExampleAnswers : undefined,
      generalFeedback: draftGeneralFeedback,
      meetingNotes: draftMeetingNotes,
      meetingDate: draftMeetingDate,
      reason: correctReason,
    });
    if (!res.ok) {
      setCorrectError(res.error);
      return;
    }
    setCorrectModalOpen(false);
    setCorrectReason('');
    setEvalFeedbackMsg({
      ok: true,
      text: `Corrección guardada para ${selectedCollab.name} con registro completo de cambios en el historial.`,
    });
  };

  // Reportes RR. HH. (4 alcances)
  const effectiveReportTargetId = useMemo(() => {
    if (reportScope === 'individual') {
      return evaluatedCollaborators.some((u) => u.id === reportTargetId)
        ? reportTargetId
        : (evaluatedCollaborators[0]?.id ?? '');
    }
    if (reportScope === 'team') {
      return leadersPool.some((l) => l.id === reportTargetId)
        ? reportTargetId
        : (leadersPool[0]?.id ?? '');
    }
    if (reportScope === 'department') {
      return ALL_AREAS.includes(reportTargetId as AreaName) ? reportTargetId : ALL_AREAS[0];
    }
    return '';
  }, [reportScope, reportTargetId, evaluatedCollaborators, leadersPool]);

  const detailedReport = useMemo(() => {
    if (!selectedCycle) return null;
    return computeHrScopeReport({
      scope: reportScope,
      targetId: effectiveReportTargetId,
      cycleId: selectedCycle.id,
      users: db.users,
      mentorAssignments: db.mentorAssignments,
      cycles: sortedCycles,
      templates: db.formTemplates,
      selfAssessments: db.selfAssessments,
      leaderReviews: db.leaderReviews,
      objectives: db.objectives,
      commitments: db.commitments,
    });
  }, [
    reportScope,
    effectiveReportTargetId,
    selectedCycle,
    db.users,
    db.mentorAssignments,
    sortedCycles,
    db.formTemplates,
    db.selfAssessments,
    db.leaderReviews,
    db.objectives,
    db.commitments,
  ]);

  const handleSendReportToAdmin = () => {
    if (!selectedCycle) return;
    const targetCycles =
      adminReportScope === 'quarterly'
        ? sortedCycles.filter((c) => c.quarter === selectedCycle.quarter)
        : [selectedCycle];
    const totalSlots = evaluatedCollaborators.length * targetCycles.length;
    const submittedSlots = targetCycles.reduce(
      (acc, cyc) =>
        acc +
        evaluatedCollaborators.filter((u) =>
          db.selfAssessments.some(
            (sa) => sa.cycleId === cyc.id && sa.userId === u.id && sa.status === 'enviada'
          )
        ).length,
      0
    );
    const closedSlots = targetCycles.reduce(
      (acc, cyc) =>
        acc +
        evaluatedCollaborators.filter((u) => {
          const lr = db.leaderReviews.find(
            (r) =>
              r.cycleId === cyc.id &&
              r.collaboratorId === u.id &&
              (r.bdcStatus === 'reunion_realizada' || r.bdcStatus === 'cerrado')
          );
          if (!lr) return false;
          return db.commitments.some(
            (cmp) =>
              (cmp.sourceReviewId === lr.id ||
                (cmp.cycleId === cyc.id && cmp.collaboratorId === u.id)) &&
              cmp.progressStatus !== 'propuesto_colaborador'
          );
        }).length,
      0
    );

    const evalIds = new Set(evaluatedCollaborators.map((u) => u.id));
    const relObjs = db.objectives.filter((o) => evalIds.has(o.userId));
    const compObjs = relObjs.filter((o) => o.status === 'completado').length;

    const areaTrends = computeAreaMetrics(
      db.users,
      selectedCycle.id,
      db.selfAssessments,
      db.leaderReviews,
      db.commitments
    );
    const satisfactionGroups = computeSatisfactionGroupAggregates({
      cycleIds: targetCycles.map((c) => c.id),
      selfAssessments: db.selfAssessments,
      templates: db.formTemplates,
      allowedUserIds: evalIds,
      hrMetricBuckets: db.hrMetricBuckets,
    });
    const alertsCount = evaluatedCollaborators.filter(
      (u) => detectPersistentLowRatings(u.id, db.reviewCycles, db.selfAssessments).length > 0
    ).length;

    const targetPeriodLabel =
      adminReportScope === 'quarterly' ? selectedCycle.quarter : selectedCycle.periodLabel;
    const res = generateHrReportForAdmin({
      scope: adminReportScope,
      periodLabel: targetPeriodLabel,
      cycleId: selectedCycle.id,
      executiveNote: adminReportNote,
      overallParticipation: totalSlots > 0 ? Math.round((submittedSlots / totalSlots) * 100) : 0,
      bdcWithCommitmentsRate: totalSlots > 0 ? Math.round((closedSlots / totalSlots) * 100) : 0,
      objectivesCompletedRate:
        relObjs.length > 0 ? Math.round((compObjs / relObjs.length) * 100) : 0,
      totalObjectives: relObjs.length,
      completedObjectives: compObjs,
      evaluatedCount: evaluatedCollaborators.length,
      hrAlertsCount: alertsCount,
      areaTrends,
      satisfactionGroups,
    });

    if (!res.ok) {
      setAdminReportFeedback({ ok: false, text: res.error ?? 'Error al enviar reporte.' });
      return;
    }
    setAdminReportNote('');
    setAdminReportFeedback({
      ok: true,
      text: `Reporte agregado de ${targetPeriodLabel} enviado a la bandeja de Administración.`,
    });
  };

  // Supervisores filtrados
  const filteredSupCollaborators = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    return evaluatedCollaborators.filter((u) => {
      if (supAreaFilter !== 'all' && u.area !== supAreaFilter) return false;
      if (!q) return true;
      const mentor = getMentorOf(u.id);
      return (
        u.name.toLowerCase().includes(q) ||
        (u.area ?? '').toLowerCase().includes(q) ||
        (mentor?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [evaluatedCollaborators, supSearch, supAreaFilter, getMentorOf]);

  const handleToggleLeaderWithWarning = (person: User) => {
    setSupFeedback(null);
    const currentlyLeader = person.roles.includes('leader');
    if (!currentlyLeader && willExceedTwoRoles([...person.roles, 'leader'])) {
      setPendingLeaderWarningUser(person);
      return;
    }
    const res = toggleLeaderRoleByHr(person.id);
    if (!res.ok) {
      setSupFeedback({ ok: false, text: res.error });
    } else {
      setSupFeedback({
        ok: true,
        text: `${person.name} ${currentlyLeader ? 'dejó de figurar como supervisor' : 'fue habilitado/a como supervisor'}.`,
      });
    }
  };

  const TAB_TITLES: Record<HrTab, { eyebrow: string; title: string; subtitle: string }> = {
    evaluations: {
      eyebrow: 'Recursos Humanos · Ámbito de evaluaciones',
      title: 'Consulta, reapertura y corrección de evaluaciones',
      subtitle:
        'Consultá autoevaluaciones y devoluciones de supervisores. Reabrí instancias o corregí errores dejando constancia obligatoria en el historial (Bienestar personal permanece privado).',
    },
    supervisors: {
      eyebrow: 'Recursos Humanos · Responsables de evaluación',
      title: 'Supervisores y asignación de evaluadores',
      subtitle:
        'Asigná o cambiá el supervisor directo de cada colaborador y administrá quiénes están habilitados para evaluar.',
    },
    cycles: {
      eyebrow: 'Recursos Humanos · Calendario BDC',
      title: 'Ciclos de evaluación y plazos',
      subtitle:
        'Creá ciclos mensuales, definí plazos límite, abrí o cerrá períodos y generá instancias sin soporte técnico.',
    },
    forms: {
      eyebrow: 'Recursos Humanos · Plantillas y valoración',
      title: 'Preguntas, secciones y criterios de valoración',
      subtitle:
        'Editá consignas, tipos de respuesta y escalas de calificación de manera autónoma.',
    },
    reports: {
      eyebrow: 'Recursos Humanos · Analítica integral',
      title: 'Informes de desempeño por alcance',
      subtitle:
        'Generá reportes individuales, por equipo, departamento y organización con resultados, competencias, fortalezas, oportunidades de mejora y evolución.',
    },
  };

  const headerInfo = TAB_TITLES[activeTab];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#003f9b]">
            {headerInfo.eyebrow}
          </p>
          <h1 className="text-2xl font-bold text-[#002863] mt-1">{headerInfo.title}</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">{headerInfo.subtitle}</p>
        </div>

        {(activeTab === 'evaluations' || activeTab === 'reports') && selectedCycle && (
          <div className="shrink-0">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Ciclo de evaluación
            </label>
            <select
              value={selectedCycle.id}
              onChange={(e) => setActiveCycleId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            >
              {sortedCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.periodLabel} ({c.status})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: EVALUACIONES (CONSULTA, REAPERTURA Y CORRECCIÓN CON AUDITORÍA) */}
      {activeTab === 'evaluations' && selectedCycle && (
        <div className="space-y-5">
          {evalFeedbackMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl px-4 py-3 text-xs border ${
                evalFeedbackMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{evalFeedbackMsg.text}</span>
            </div>
          )}

          {/* Filtros */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={evalSearch}
                onChange={(e) => setEvalSearch(e.target.value)}
                placeholder="Buscar colaborador o supervisor..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <select
              value={evalAreaFilter}
              onChange={(e) => setEvalAreaFilter(e.target.value as 'all' | AreaName)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">Todas las áreas</option>
              {ALL_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={evalMentorFilter}
              onChange={(e) => setEvalMentorFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">Todos los supervisores</option>
              {leadersPool.map((l) => (
                <option key={l.id} value={l.id}>
                  Supervisor: {l.name}
                </option>
              ))}
            </select>

            <select
              value={evalStatusFilter}
              onChange={(e) =>
                setEvalStatusFilter(
                  e.target.value as 'all' | 'pendiente' | 'enviada' | 'cerrado'
                )
              }
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">Todos los estados</option>
              <option value="pendiente">Pendiente de autoevaluación</option>
              <option value="enviada">Autoevaluación enviada</option>
              <option value="cerrado">Reunión realizada / cerrada</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Lista izquierda de colaboradores */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#002863]">
                  Colaboradores en ámbito ({filteredCollaborators.length})
                </span>
                <span className="text-[11px] text-slate-500">{selectedCycle.shortLabel}</span>
              </div>

              <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
                {filteredCollaborators.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500">
                    No hay colaboradores que coincidan con los filtros seleccionados.
                  </p>
                ) : (
                  filteredCollaborators.map((u) => {
                    const sa = db.selfAssessments.find(
                      (s) => s.cycleId === selectedCycle.id && s.userId === u.id
                    );
                    const lr = db.leaderReviews.find(
                      (r) => r.cycleId === selectedCycle.id && r.collaboratorId === u.id
                    );
                    const mentor = getMentorOf(u.id);
                    const status: BdcStatus =
                      lr?.bdcStatus ??
                      (sa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
                    const isSelected = selectedCollab?.id === u.id;

                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setSelectedCollabId(u.id);
                          setEvalFeedbackMsg(null);
                        }}
                        className={`w-full text-left px-4 py-3.5 transition-colors space-y-1.5 ${
                          isSelected ? 'bg-[#eef3fb] ring-1 ring-inset ring-[#003f9b]/35' : 'hover:bg-[#f5f7fb]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 truncate">{u.name}</p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${BDC_STATUS_STYLE[status]}`}
                          >
                            {BDC_STATUS_LABELS[status]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {u.area ?? 'Sin área'} · Sup.: {mentor?.name ?? 'Sin asignar'}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Detalle derecho */}
            <div className="lg:col-span-8 space-y-5">
              {!selectedCollab ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
                  Seleccioná un colaborador para consultar su evaluación.
                </div>
              ) : (
                <>
                  {/* Cabecera y botones de acción RR. HH. */}
                  <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-[#002863]">{selectedCollab.name}</h2>
                          <span
                            className={`px-2 py-0.5 text-xs font-medium rounded border ${BDC_STATUS_STYLE[selectedBdcStatus]}`}
                          >
                            {BDC_STATUS_LABELS[selectedBdcStatus]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {selectedCollab.title} · {selectedCollab.area ?? 'Sin área'} · Supervisor:{' '}
                          <span className="font-medium text-slate-800">
                            {selectedMentor?.name ?? 'Sin asignar'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Autoevaluación:{' '}
                          <span className="font-medium text-slate-700">
                            {selectedSa?.status === 'enviada'
                              ? `Enviada (${formatShortDate(selectedSa.submittedAt)})`
                              : selectedSa?.status === 'borrador'
                                ? 'Borrador guardado'
                                : 'Sin iniciar'}
                          </span>{' '}
                          · Bienestar personal:{' '}
                          <span className="font-medium text-slate-700">
                            {selectedWellbeingDone ? 'Completado' : 'Pendiente'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setReopenError('');
                            setReopenReason('');
                            setReopenTarget(
                              selectedSa?.status === 'enviada' ? 'both' : 'leader_review'
                            );
                            setReopenModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reabrir evaluación</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openCorrectModal(selectedSa ? 'self' : 'leader')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Corregir respuestas / feedback</span>
                        </button>
                      </div>
                    </div>

                    {/* Promedios de competencias (5 dimensiones) */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
                      {DIMENSION_ORDER.map((dim) => {
                        const val = selectedSa?.dimensionAverages[dim];
                        return (
                          <div
                            key={dim}
                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                          >
                            <p className="text-[11px] text-slate-500 truncate">
                              {DIMENSION_SHORT_LABELS[dim]}
                            </p>
                            <p className="text-base font-mono font-bold text-[#002863] tabular-nums mt-0.5">
                              {typeof val === 'number' ? val.toFixed(1) : '—'}
                              <span className="text-[11px] font-normal text-slate-400"> / 5</span>
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Autoevaluación del colaborador */}
                  <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#002863] flex items-center gap-2">
                        <ClipboardCheck className="w-4 h-4 text-[#003f9b]" />
                        <span>Respuestas de autoevaluación ({selectedCycle.periodLabel})</span>
                      </h3>
                      {selectedSa && (
                        <span className="text-[11px] text-slate-500">
                          Plantilla v{selectedSa.formVersion}
                        </span>
                      )}
                    </div>

                    {!selectedSa ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4">
                        El colaborador todavía no cargó respuestas de autoevaluación en este período.
                      </p>
                    ) : (
                      <div className="space-y-5">
                        {selectedTemplate.sections
                          .slice()
                          .filter((sec) => sec.id !== 'sec_1')
                          .sort((a, b) => a.order - b.order)
                          .map((sec, idx) => {
                            const secQuestions = selectedTemplate.questions
                              .filter((q) => q.sectionId === sec.id && q.active)
                              .sort((a, b) => a.order - b.order);
                            if (secQuestions.length === 0) return null;

                            const displayTitle = formatFormSectionTitle(sec.title, idx + 1);
                            const isWellbeingSec =
                              sec.id === 'sec_3' ||
                              secQuestions.every((q) => q.dimension === 'Bienestar');

                            if (isWellbeingSec) {
                              return (
                                <div
                                  key={sec.id}
                                  className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-2.5 text-xs text-slate-700"
                                >
                                  <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      {displayTitle} · Estado:{' '}
                                      {selectedWellbeingDone ? 'Completado' : 'Pendiente'}
                                    </p>
                                    <p className="text-slate-500 mt-0.5">
                                      Las respuestas de bienestar personal son confidenciales entre el
                                      colaborador y su supervisor directo.
                                    </p>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={sec.id}
                                className="border border-slate-200 rounded-lg overflow-hidden"
                              >
                                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                                  <p className="text-xs font-bold text-[#002863]">{displayTitle}</p>
                                </div>
                                <div className="divide-y divide-slate-100">
                                  {secQuestions.map((q) => {
                                    const scaleVal = selectedSa.scaleAnswers[q.id];
                                    const textVal = selectedSa.textAnswers[q.id];
                                    const exampleVal = selectedSa.exampleAnswers[q.id];
                                    const scaleDef = db.scales.find((s) => s.id === q.scaleId);
                                    const scaleLabel =
                                      scaleVal === 'NA'
                                        ? 'No aplica'
                                        : typeof scaleVal === 'number'
                                          ? `${scaleVal} / 5${
                                              scaleDef?.options.find((o) => o.value === scaleVal)
                                                ? ` · ${scaleDef.options.find((o) => o.value === scaleVal)!.label}`
                                                : ''
                                            }`
                                          : 'Sin responder';

                                    return (
                                      <div key={q.id} className="px-4 py-3 text-xs space-y-1">
                                        <div className="flex items-start justify-between gap-3">
                                          <p className="text-slate-800 font-medium">{q.text}</p>
                                          {q.type === 'escala' && (
                                            <span className="px-2 py-0.5 bg-blue-50 text-[#002863] border border-blue-200 rounded font-mono font-semibold whitespace-nowrap shrink-0">
                                              {scaleLabel}
                                            </span>
                                          )}
                                        </div>
                                        {q.type !== 'escala' && (
                                          <p className="text-slate-600 bg-slate-50 border border-slate-200/80 rounded px-3 py-2 whitespace-pre-wrap">
                                            {textVal?.trim() ? textVal : 'Sin respuesta registrada.'}
                                          </p>
                                        )}
                                        {q.hasExampleField && exampleVal?.trim() && (
                                          <p className="text-[11px] text-slate-600 pl-2 border-l-2 border-blue-200">
                                            <span className="font-semibold">Ejemplo: </span>
                                            {exampleVal}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}

                        {(() => {
                          const bdcInterestQs = selectedTemplate.questions
                            .filter((q) => q.sectionId === 'sec_1' && q.active)
                            .sort((a, b) => a.order - b.order);
                          if (bdcInterestQs.length === 0) return null;
                          return (
                            <div className="border border-slate-200 rounded-lg overflow-hidden">
                              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                                <p className="text-xs font-bold text-[#002863]">
                                  Mi BDC · Intereses e iniciativas
                                </p>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {bdcInterestQs.map((q) => {
                                  const textVal = selectedSa.textAnswers[q.id];
                                  return (
                                    <div key={q.id} className="px-4 py-3 text-xs space-y-1">
                                      <p className="text-slate-800 font-medium">{q.text}</p>
                                      <p className="text-slate-600 bg-slate-50 border border-slate-200/80 rounded px-3 py-2 whitespace-pre-wrap">
                                        {textVal?.trim() ? textVal : 'Sin respuesta registrada.'}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {selectedSa.proposedObjectives.length > 0 && (
                          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                            <p className="text-xs font-bold text-[#002863]">
                              Objetivos propuestos en la autoevaluación (
                              {selectedSa.proposedObjectives.length})
                            </p>
                            <ul className="space-y-1.5 text-xs text-slate-700">
                              {selectedSa.proposedObjectives.map((po, idx) => (
                                <li
                                  key={po.id || idx}
                                  className="bg-slate-50 border border-slate-200 rounded px-3 py-2"
                                >
                                  <p className="font-medium text-slate-900">{po.description}</p>
                                  {po.expectedResult && (
                                    <p className="text-slate-600 mt-0.5">
                                      Resultado esperado: {po.expectedResult} · Plazo:{' '}
                                      {formatShortDate(po.dueDate)}
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Evaluación realizada por el supervisor */}
                  <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#002863] flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#003f9b]" />
                      <span>Evaluación y devolución del supervisor</span>
                    </h3>

                    {!selectedLr ||
                    (!selectedLr.generalFeedback &&
                      !selectedLr.meetingNotes &&
                      selectedLr.improvementPlan.length === 0) ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4">
                        El supervisor todavía no registró devolución ni notas de reunión para este ciclo.
                      </p>
                    ) : (
                      <div className="space-y-3 text-xs">
                        {selectedLr.meetingDate && (
                          <p className="text-slate-600">
                            <span className="font-semibold text-slate-800">Fecha de reunión: </span>
                            {formatShortDate(selectedLr.meetingDate)}
                          </p>
                        )}
                        <div>
                          <p className="font-semibold text-slate-800 mb-1">
                            Devolución general del supervisor
                          </p>
                          <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-wrap">
                            {selectedLr.generalFeedback || 'Sin devolución cargada.'}
                          </p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800 mb-1">
                            Acuerdos y notas de la reunión BDC
                          </p>
                          <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-wrap">
                            {selectedLr.meetingNotes || 'Sin acuerdos registrados.'}
                          </p>
                        </div>
                        {selectedLr.improvementPlan.length > 0 && (
                          <div>
                            <p className="font-semibold text-slate-800 mb-1">
                              Plan de mejora registrado ({selectedLr.improvementPlan.length})
                            </p>
                            <div className="space-y-2">
                              {selectedLr.improvementPlan.map((plan, idx) => (
                                <div
                                  key={idx}
                                  className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg space-y-0.5"
                                >
                                  <p className="font-semibold text-amber-950">
                                    {DIMENSION_LABELS[plan.dimension]} — {plan.aspectToImprove}
                                  </p>
                                  <p className="text-amber-900">
                                    Meta esperada: {plan.expectedResult} · Revisión:{' '}
                                    {formatShortDate(plan.reviewDate)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Historial de modificaciones de esta evaluación */}
                  <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#002863] flex items-center gap-2">
                        <History className="w-4 h-4 text-[#003f9b]" />
                        <span>
                          Historial de modificaciones y trazabilidad ({evaluationHistoryLogs.length})
                        </span>
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        Registro inmutable de cambios
                      </span>
                    </div>

                    {evaluationHistoryLogs.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No hay reaperturas ni correcciones registradas para esta evaluación todavía.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        {evaluationHistoryLogs.map((log) => (
                          <div key={log.id} className="px-4 py-3 text-xs space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#002863]">{log.actorName}</span>
                              <span className="text-slate-400 tabular-nums">
                                {new Date(log.timestamp).toLocaleString('es-AR', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}
                              </span>
                            </div>
                            <p className="text-slate-800">{log.summary}</p>
                            {(log.previousValue || log.newValue) && (
                              <p className="text-[11px] text-slate-500 bg-slate-50 rounded px-2.5 py-1.5">
                                <span className="font-medium">Antes:</span>{' '}
                                {log.previousValue || '—'}{' '}
                                <span className="mx-1.5 text-slate-400">→</span>{' '}
                                <span className="font-medium">Después:</span> {log.newValue || '—'}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>

          {/* Modal Reabrir evaluación */}
          {reopenModalOpen && selectedCollab && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141313]/50"
              onClick={() => setReopenModalOpen(false)}
            >
              <form
                onSubmit={handleConfirmReopen}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <h3 className="text-sm font-bold text-[#002863]">
                    Reabrir evaluación · {selectedCollab.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setReopenModalOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  {selectedCycle.status === 'cerrado' && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <span>
                        El ciclo {selectedCycle.periodLabel} figura como cerrado. Si necesitás que el
                        colaborador reenvíe, recordá también reabrir el ciclo en «Ciclos y plazos».
                      </span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-slate-800">
                      ¿Qué instancia querés reabrir?
                    </label>
                    <select
                      value={reopenTarget}
                      onChange={(e) =>
                        setReopenTarget(
                          e.target.value as 'self_assessment' | 'leader_review' | 'both'
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="both">
                        Autoevaluación + Revisión del supervisor (ambas)
                      </option>
                      <option value="self_assessment">
                        Solo autoevaluación del colaborador (vuelve a borrador)
                      </option>
                      <option value="leader_review">
                        Solo evaluación del supervisor (habilita nueva edición del líder)
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-slate-800">
                      Motivo obligatorio (queda registrado en auditoría)
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Ej. El colaborador cargó por error un período equivocado y solicitó corregir sus respuestas."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>

                  {reopenError && (
                    <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {reopenError}
                    </p>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReopenModalOpen(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
                  >
                    Confirmar reapertura
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Modal Corregir respuestas / feedback */}
          {correctModalOpen && selectedCollab && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141313]/55"
              onClick={() => setCorrectModalOpen(false)}
            >
              <form
                onSubmit={handleConfirmCorrection}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <div>
                    <h3 className="text-sm font-bold text-[#002863]">
                      Corregir evaluación · {selectedCollab.name}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Cada modificación exige un motivo y guarda valores anteriores y nuevos en el
                      historial de auditoría.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCorrectModalOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-2 bg-white">
                  <button
                    type="button"
                    onClick={() => setCorrectTab('self')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                      correctTab === 'self'
                        ? 'border-[#003f9b] text-[#002863]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Respuestas del colaborador
                  </button>
                  <button
                    type="button"
                    onClick={() => setCorrectTab('leader')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                      correctTab === 'leader'
                        ? 'border-[#003f9b] text-[#002863]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Evaluación del supervisor
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                  {correctTab === 'self' && (
                    <>
                      {!selectedSa ? (
                        <p className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                          Este colaborador todavía no tiene autoevaluación creada en el período. Podés
                          corregir la evaluación del supervisor en la otra pestaña.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {selectedTemplate.sections
                            .slice()
                            .filter((sec) => sec.id !== 'sec_1')
                            .sort((a, b) => a.order - b.order)
                            .map((sec, idx) => {
                              const secQs = selectedTemplate.questions
                                .filter(
                                  (q) =>
                                    q.sectionId === sec.id &&
                                    q.active &&
                                    q.dimension !== 'Bienestar'
                                )
                                .sort((a, b) => a.order - b.order);
                              if (secQs.length === 0) return null;
                              return (
                                <div key={sec.id} className="space-y-2">
                                  <p className="text-xs font-bold text-[#002863]">
                                    {formatFormSectionTitle(sec.title, idx + 1)}
                                  </p>
                                  {secQs.map((q) => (
                                    <div
                                      key={q.id}
                                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                                    >
                                      <p className="font-medium text-slate-900">{q.text}</p>
                                      {q.type === 'escala' ? (
                                        <select
                                          value={String(draftScaleAnswers[q.id] ?? '')}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setDraftScaleAnswers((prev) => ({
                                              ...prev,
                                              [q.id]: val === 'NA' ? 'NA' : Number(val),
                                            }));
                                          }}
                                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                                        >
                                          <option value="">Sin responder</option>
                                          {[1, 2, 3, 4, 5].map((n) => (
                                            <option key={n} value={n}>
                                              {n}
                                            </option>
                                          ))}
                                          {q.allowNotApplicable && (
                                            <option value="NA">No aplica (NA)</option>
                                          )}
                                        </select>
                                      ) : (
                                        <textarea
                                          rows={2}
                                          value={draftTextAnswers[q.id] ?? ''}
                                          onChange={(e) =>
                                            setDraftTextAnswers((prev) => ({
                                              ...prev,
                                              [q.id]: e.target.value,
                                            }))
                                          }
                                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                                        />
                                      )}
                                      {q.hasExampleField && (
                                        <input
                                          type="text"
                                          value={draftExampleAnswers[q.id] ?? ''}
                                          onChange={(e) =>
                                            setDraftExampleAnswers((prev) => ({
                                              ...prev,
                                              [q.id]: e.target.value,
                                            }))
                                          }
                                          placeholder="Ejemplo concreto (opcional)"
                                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                                        />
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })}

                          {(() => {
                            const bdcInterestQs = selectedTemplate.questions
                              .filter(
                                (q) =>
                                  q.sectionId === 'sec_1' &&
                                  q.active &&
                                  q.dimension !== 'Bienestar'
                              )
                              .sort((a, b) => a.order - b.order);
                            if (bdcInterestQs.length === 0) return null;
                            return (
                              <div className="space-y-2">
                                <p className="text-xs font-bold text-[#002863]">
                                  Mi BDC · Intereses e iniciativas
                                </p>
                                {bdcInterestQs.map((q) => (
                                  <div
                                    key={q.id}
                                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                                  >
                                    <p className="font-medium text-slate-900">{q.text}</p>
                                    <textarea
                                      rows={2}
                                      value={draftTextAnswers[q.id] ?? ''}
                                      onChange={(e) =>
                                        setDraftTextAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: e.target.value,
                                        }))
                                      }
                                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                                    />
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </>
                  )}

                  {correctTab === 'leader' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Fecha de reunión BDC
                        </label>
                        <input
                          type="date"
                          value={draftMeetingDate}
                          onChange={(e) => setDraftMeetingDate(e.target.value)}
                          className="px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Devolución general del supervisor
                        </label>
                        <textarea
                          rows={3}
                          value={draftGeneralFeedback}
                          onChange={(e) => setDraftGeneralFeedback(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Acuerdos y notas de la reunión
                        </label>
                        <textarea
                          rows={3}
                          value={draftMeetingNotes}
                          onChange={(e) => setDraftMeetingNotes(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 space-y-1.5">
                    <label className="block font-semibold text-[#002863]">
                      Motivo obligatorio de la corrección (se audita antes y después)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={correctReason}
                      onChange={(e) => setCorrectReason(e.target.value)}
                      placeholder="Ej. Corrección solicitada por el colaborador por error de tipeo en la escala."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  {correctError && (
                    <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {correctError}
                    </p>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCorrectModalOpen(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                  >
                    Guardar corrección auditada
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SUPERVISORES Y RESPONSABLES */}
      {activeTab === 'supervisors' && (
        <div className="space-y-6">
          {supFeedback && (
            <div
              className={`flex items-start gap-2 rounded-xl px-4 py-3 text-xs border ${
                supFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{supFeedback.text}</span>
            </div>
          )}

          {/* Asignación colaborador -> supervisor */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#002863]">
                  Asignación de supervisor por colaborador ({filteredSupCollaborators.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Definí qué supervisor es responsable de evaluar y acompañar a cada persona en los
                  ciclos abiertos.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={supSearch}
                    onChange={(e) => setSupSearch(e.target.value)}
                    placeholder="Buscar..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <select
                  value={supAreaFilter}
                  onChange={(e) => setSupAreaFilter(e.target.value as 'all' | AreaName)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="all">Todas las áreas</option>
                  {ALL_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Colaborador</th>
                    <th className="py-2.5 text-left font-medium">Área</th>
                    <th className="py-2.5 text-left font-medium">Cargo</th>
                    <th className="py-2.5 text-left font-medium">Supervisor responsable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSupCollaborators.map((collab) => {
                    const currentMentor = getMentorOf(collab.id);
                    return (
                      <tr key={collab.id} className="hover:bg-slate-50/70">
                        <td className="py-3 font-medium text-slate-900">{collab.name}</td>
                        <td className="py-3 text-xs text-slate-600">
                          {collab.area ?? 'Sin área'}
                        </td>
                        <td className="py-3 text-xs text-slate-600">{collab.title}</td>
                        <td className="py-3">
                          <select
                            value={currentMentor?.id ?? ''}
                            onChange={(e) => {
                              setSupFeedback(null);
                              const nextMentorId = e.target.value;
                              const res = assignMentor(collab.id, nextMentorId);
                              if (!res.ok) {
                                setSupFeedback({ ok: false, text: res.error });
                              } else {
                                const nextMentor = leadersPool.find((l) => l.id === nextMentorId);
                                setSupFeedback({
                                  ok: true,
                                  text: `${nextMentor?.name ?? 'Supervisor'} asignado como evaluador directo de ${collab.name}.`,
                                });
                              }
                            }}
                            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                          >
                            {leadersPool
                              .filter((l) => l.id !== collab.id)
                              .map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name} ({l.area ?? 'Dirección'})
                                </option>
                              ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Pool de evaluadores / supervisores habilitados */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#002863] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#003f9b]" />
                <span>Habilitación de supervisores evaluadores</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Habilitá o quitá la función de Líder evaluador sobre los integrantes del equipo. Si
                alguien tiene personas a cargo, primero reasignalas arriba antes de quitar el rol.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visiblePeople
                .filter((u) => !u.allowLeaderOnly)
                .map((person) => {
                  const isLeader = person.roles.includes('leader');
                  const assignedCount = getAssignedCollaborators(person.id).length;

                  return (
                    <div
                      key={person.id}
                      className="p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-3 bg-slate-50/40"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {person.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {person.area ?? 'Sin área'} · {assignedCount} a cargo
                        </p>
                        <p className="text-[11px] text-[#003f9b] font-medium mt-0.5 truncate">
                          {formatUserFunctions(person)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleLeaderWithWarning(person)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                          isLeader
                            ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            : 'bg-blue-50 text-[#003f9b] border-blue-200 hover:bg-blue-100'
                        }`}
                      >
                        {isLeader ? 'Quitar supervisor' : 'Habilitar supervisor'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Advertencia >2 funciones */}
          {pendingLeaderWarningUser && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141313]/50"
              onClick={() => setPendingLeaderWarningUser(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#002863]">
                      Advertencia: más de 2 funciones asignadas
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Al habilitar a{' '}
                      <span className="font-semibold text-slate-900">
                        {pendingLeaderWarningUser.name}
                      </span>{' '}
                      como supervisor, pasará a tener 3 funciones simultáneas en el sistema. ¿Querés
                      confirmar este cambio?
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingLeaderWarningUser(null)}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = pendingLeaderWarningUser;
                      setPendingLeaderWarningUser(null);
                      const res = toggleLeaderRoleByHr(target.id);
                      if (!res.ok) {
                        setSupFeedback({ ok: false, text: res.error });
                      } else {
                        setSupFeedback({
                          ok: true,
                          text: `${target.name} fue habilitado/a como supervisor.`,
                        });
                      }
                    }}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                  >
                    Confirmar igualmente
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CICLOS Y PLAZOS */}
      {activeTab === 'cycles' && <CycleManagementPanel mode="hr" />}

      {/* TAB 4: FORMULARIOS Y CRITERIOS DE VALORACIÓN */}
      {activeTab === 'forms' && <TemplateAdminPanel />}

      {/* TAB 5: INFORMES MULTINIVEL RR. HH. */}
      {activeTab === 'reports' && detailedReport && selectedCycle && (
        <div className="space-y-6">
          {/* Selector de alcance y descarga */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'individual', label: 'Individual' },
                    { id: 'team', label: 'Por equipo' },
                    { id: 'department', label: 'Por departamento' },
                    { id: 'organization', label: 'Organizacional' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setReportScope(s.id);
                      setReportTargetId('');
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      reportScope === s.id
                        ? 'bg-white text-[#002863] shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {reportScope === 'individual' && (
                <select
                  value={effectiveReportTargetId}
                  onChange={(e) => setReportTargetId(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {evaluatedCollaborators.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.area ?? 'Sin área'})
                    </option>
                  ))}
                </select>
              )}

              {reportScope === 'team' && (
                <select
                  value={effectiveReportTargetId}
                  onChange={(e) => setReportTargetId(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {leadersPool.map((l) => (
                    <option key={l.id} value={l.id}>
                      Equipo de {l.name}
                    </option>
                  ))}
                </select>
              )}

              {reportScope === 'department' && (
                <select
                  value={effectiveReportTargetId}
                  onChange={(e) => setReportTargetId(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {ALL_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => exportHrDetailedCsv(detailedReport)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() => exportHrDetailedPdf(detailedReport)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Exportar PDF</span>
              </button>
            </div>
          </div>

          {/* Banner de alcance */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#002863]">
            <div>
              <span className="font-bold">{detailedReport.scopeLabel}:</span>{' '}
              <span>{detailedReport.targetLabel}</span>
            </div>
            <span className="text-slate-600">
              Período: <strong className="text-[#002863]">{detailedReport.periodLabel}</strong>
            </span>
          </div>

          {/* 1. RESULTADOS — franja unificada Wohrx V6 */}
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
            <div aria-hidden="true" className="h-1 w-full wohrx-top-strip" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
              <div className="p-5">
                <p className="text-xs text-slate-500">Participación autoevaluaciones</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
                  {detailedReport.results.submissionRate}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {detailedReport.results.submittedCount} de {detailedReport.results.participantCount}{' '}
                  persona(s)
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs text-slate-500">Reuniones BDC cerradas</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
                  {detailedReport.results.closedRate}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {detailedReport.results.closedBdcCount} de {detailedReport.results.participantCount}{' '}
                  instancias
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs text-slate-500">Objetivos cumplidos</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#5e47df] mt-1.5">
                  {detailedReport.results.objectivesCompletedRate}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {detailedReport.results.objectivesCompleted} de{' '}
                  {detailedReport.results.objectivesTotal} objetivos
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs text-slate-500">Compromisos cumplidos</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#003f9b] mt-1.5">
                  {detailedReport.results.commitmentsCompletedRate}%
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  {detailedReport.results.commitmentsCompleted} de{' '}
                  {detailedReport.results.commitmentsTotal} acuerdos
                </p>
              </div>
            </div>
          </div>

          {/* 2. COMPETENCIAS */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#002863] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#003f9b]" />
                <span>Competencias evaluadas (escala 1 a 5 · excluye Bienestar)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Comparativa frente a {detailedReport.previousPeriodLabel ?? 'el ciclo anterior'}.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Competencia</th>
                    <th className="py-2.5 text-right font-medium">Promedio actual</th>
                    <th className="py-2.5 text-right font-medium">Período anterior</th>
                    <th className="py-2.5 text-right font-medium">Variación</th>
                    <th className="py-2.5 text-left font-medium pl-5">Nivel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {detailedReport.competencies.map((comp) => {
                    const pct = comp.average !== null ? Math.round((comp.average / 5) * 100) : 0;
                    return (
                      <tr key={comp.dimension}>
                        <td className="py-3 font-medium text-slate-900">{comp.label}</td>
                        <td className="py-3 text-right font-mono font-bold text-[#002863]">
                          {comp.average !== null ? comp.average.toFixed(1) : '—'}
                        </td>
                        <td className="py-3 text-right font-mono text-slate-500">
                          {comp.previousAverage !== null ? comp.previousAverage.toFixed(1) : '—'}
                        </td>
                        <td className="py-3 text-right font-mono text-xs">
                          {comp.delta === null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span
                              className={
                                comp.delta > 0
                                  ? 'text-emerald-700 font-semibold'
                                  : comp.delta < 0
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-slate-500'
                              }
                            >
                              {comp.delta > 0 ? `+${comp.delta.toFixed(1)}` : comp.delta.toFixed(1)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-5 w-44">
                          <div className="w-full h-2 bg-[#eef3fb] rounded-full overflow-hidden">
                            <div
                              className="h-full wohrx-progress-fill rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. FORTALEZAS Y OPORTUNIDADES DE MEJORA */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-emerald-950 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-700" />
                <span>Fortalezas identificadas</span>
              </h2>

              {detailedReport.strengths.topDimensions.length === 0 &&
              detailedReport.strengths.topQuestions.length === 0 &&
              detailedReport.strengths.leaderHighlights.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sin suficientes evaluaciones enviadas para destacar fortalezas en este alcance.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  {detailedReport.strengths.topDimensions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Competencias mejor valoradas</p>
                      <div className="flex flex-wrap gap-2">
                        {detailedReport.strengths.topDimensions.map((d) => (
                          <span
                            key={d.dimension}
                            className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg font-medium"
                          >
                            {d.label}: {d.average.toFixed(1)} / 5
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {detailedReport.strengths.topQuestions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Comportamientos destacados</p>
                      <ul className="space-y-1.5">
                        {detailedReport.strengths.topQuestions.map((q) => (
                          <li
                            key={q.questionId}
                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                          >
                            <span className="text-slate-700">{q.text}</span>
                            <span className="font-mono font-bold text-emerald-700 shrink-0">
                              {q.average.toFixed(1)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detailedReport.strengths.leaderHighlights.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Reconocimientos de supervisores</p>
                      <ul className="space-y-1.5">
                        {detailedReport.strengths.leaderHighlights.map((lh, i) => (
                          <li
                            key={i}
                            className="p-2.5 bg-emerald-50/50 border border-emerald-200/70 rounded-lg text-slate-700"
                          >
                            <span className="font-semibold text-slate-900">
                              {lh.collaboratorName}:{' '}
                            </span>
                            {lh.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-amber-950 flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-amber-700" />
                <span>Oportunidades de mejora</span>
              </h2>

              {detailedReport.improvements.lowDimensions.length === 0 &&
              detailedReport.improvements.lowQuestions.length === 0 &&
              detailedReport.improvements.improvementPlans.length === 0 &&
              detailedReport.improvements.pendingCommitments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No se detectaron oportunidades de mejora ni compromisos pendientes en este alcance.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  {detailedReport.improvements.lowDimensions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Competencias a fortalecer</p>
                      <div className="flex flex-wrap gap-2">
                        {detailedReport.improvements.lowDimensions.map((d) => (
                          <span
                            key={d.dimension}
                            className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg font-medium"
                          >
                            {d.label}: {d.average.toFixed(1)} / 5
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {detailedReport.improvements.lowQuestions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Ítems con menor puntaje</p>
                      <ul className="space-y-1.5">
                        {detailedReport.improvements.lowQuestions.map((q) => (
                          <li
                            key={q.questionId}
                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                          >
                            <span className="text-slate-700">{q.text}</span>
                            <span className="font-mono font-bold text-amber-700 shrink-0">
                              {q.average.toFixed(1)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detailedReport.improvements.improvementPlans.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">Planes de mejora activos</p>
                      <ul className="space-y-1.5">
                        {detailedReport.improvements.improvementPlans.map((pl, idx) => (
                          <li
                            key={idx}
                            className="p-2.5 bg-amber-50/60 border border-amber-200 rounded-lg text-slate-700"
                          >
                            <span className="font-semibold text-slate-900">
                              {pl.collaboratorName} ({DIMENSION_LABELS[pl.dimension]}):{' '}
                            </span>
                            {pl.aspectToImprove} → {pl.expectedResult}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detailedReport.improvements.pendingCommitments.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-700">
                        Compromisos en curso o reprogramados
                      </p>
                      <ul className="space-y-1">
                        {detailedReport.improvements.pendingCommitments.slice(0, 4).map((pc, i) => (
                          <li key={i} className="text-slate-600">
                            • <strong className="text-slate-800">{pc.collaboratorName}:</strong>{' '}
                            {pc.description} ({pc.statusLabel})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* 4. EVOLUCIÓN DEL DESEMPEÑO */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <DimensionLineChart
              title={`Evolución del desempeño por competencia (${detailedReport.targetLabel})`}
              series={detailedReport.evolution.map((ev) => ({
                periodLabel: ev.shortLabel,
                values: ev.values,
              }))}
            />
          </section>

          {/* 5. DETALLE POR INTEGRANTE */}
          {detailedReport.memberSummaries.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#002863]">
                Detalle de integrantes en el informe ({detailedReport.memberSummaries.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-left font-medium">Colaborador</th>
                      <th className="py-2 text-left font-medium">Área</th>
                      <th className="py-2 text-left font-medium">Supervisor</th>
                      <th className="py-2 text-left font-medium">Estado BDC</th>
                      <th className="py-2 text-right font-medium">Prom. competencias</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {detailedReport.memberSummaries.map((m) => (
                      <tr key={m.userId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 font-medium text-slate-900">{m.userName}</td>
                        <td className="py-2.5 text-xs text-slate-600">{m.area}</td>
                        <td className="py-2.5 text-xs text-slate-600">{m.mentorName}</td>
                        <td className="py-2.5 text-xs text-slate-700">
                          {BDC_STATUS_LABELS[m.bdcStatus]}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-[#002863]">
                          {m.overallAverage !== null ? m.overallAverage.toFixed(1) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 6. ENVIAR REPORTE EJECUTIVO A ADMINISTRACIÓN */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#002863]">
                  Enviar reporte consolidado a Administración
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Publica los indicadores agregados (sin datos individuales ni bienestar) en la
                  sección «Reportes RR. HH.» del Administrador principal.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={adminReportScope}
                  onChange={(e) =>
                    setAdminReportScope(e.target.value as 'monthly' | 'quarterly')
                  }
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="monthly">Mensual ({selectedCycle.shortLabel})</option>
                  <option value="quarterly">Trimestral ({selectedCycle.quarter})</option>
                </select>
                <button
                  type="button"
                  onClick={handleSendReportToAdmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar a Administración</span>
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              value={adminReportNote}
              onChange={(e) => {
                setAdminReportNote(e.target.value);
                if (adminReportFeedback) setAdminReportFeedback(null);
              }}
              placeholder="Nota ejecutiva o conclusiones principales de RR. HH. (opcional)..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />

            {adminReportFeedback && (
              <div
                className={`flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs border ${
                  adminReportFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{adminReportFeedback.text}</span>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
