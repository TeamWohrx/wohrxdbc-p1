import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Filter,
  MessageSquare,
  Search,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { AreaName, BdcStatus, User } from '../types/bdc';
import {
  ALL_AREAS,
  BDC_STATUS_LABELS,
  getSortedCycles,
} from '../utils/calculations';
import {
  hasHrPermissions,
  isEvaluatedCollaborator,
  isPrimaryAdmin,
  isVisiblePerson,
} from '../utils/permissions';

interface PersonGeneralRow {
  user: User;
  mentorName: string | null;
  isCollaborator: boolean;
  isLeader: boolean;
  isHr: boolean;
  // Avance y formulario en el período seleccionado
  periodFormStatus: 'sent' | 'draft' | 'pending' | 'not_applicable';
  periodWellbeingDone: boolean;
  periodBdcStatus: BdcStatus | null;
  periodLeaderReviewDone: boolean;
  // Conteos históricos de formularios
  totalFormsSent: number;
  totalCyclesCount: number;
  // Reportes (para líderes: revisiones de equipo; para RR. HH.: reportes enviados a Admin)
  periodTeamTotal: number;
  periodTeamReviewed: number;
  totalTeamReviewsDone: number;
  periodHrReportsSent: number;
  totalHrReportsSent: number;
  // Faltas (solo conteos operativos, sin contenido confidencial)
  missedCyclesCount: number;
  overdueLeaderReviewsCount: number;
  overdueItemsCount: number;
  totalFaults: number;
  // Feedbacks
  periodFeedbacksReceived: number;
  totalFeedbacksReceived: number;
  periodFeedbacksGiven: number;
  totalFeedbacksGiven: number;
}

const BDC_STATUS_BADGE: Record<BdcStatus, string> = {
  abierto: 'bg-slate-100 text-slate-700 border-slate-200',
  autoevaluacion_enviada: 'bg-blue-50 text-[#003f9b] border-blue-200',
  revisado_lider: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  reunion_realizada: 'bg-amber-50 text-amber-800 border-amber-200',
  cerrado: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

function hasLeaderFeedback(review: {
  generalFeedback: string;
  reviewedAt?: string;
  bdcStatus: BdcStatus;
}): boolean {
  return (
    review.generalFeedback.trim().length > 0 ||
    Boolean(review.reviewedAt) ||
    review.bdcStatus === 'revisado_lider' ||
    review.bdcStatus === 'reunion_realizada' ||
    review.bdcStatus === 'cerrado'
  );
}

export const AdminGeneralView: React.FC = () => {
  const { db, currentUser, getMentorOf, getAssignedCollaborators } = useBdc();

  const sortedCycles = useMemo(() => getSortedCycles(db.reviewCycles), [db.reviewCycles]);
  const defaultCycleId = useMemo(
    () =>
      sortedCycles.find((c) => c.status === 'abierto')?.id ??
      sortedCycles[sortedCycles.length - 1]?.id ??
      '',
    [sortedCycles]
  );

  const [selectedCycleId, setSelectedCycleId] = useState<string>(defaultCycleId);
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<'all' | 'no_area' | AreaName>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'collaborator' | 'leader' | 'hr'>('all');
  const [situationFilter, setSituationFilter] = useState<
    'all' | 'ok' | 'with_faults' | 'form_pending' | 'form_sent'
  >('all');

  const activeCycle = useMemo(
    () =>
      sortedCycles.find((c) => c.id === selectedCycleId) ??
      sortedCycles.find((c) => c.status === 'abierto') ??
      sortedCycles[sortedCycles.length - 1],
    [sortedCycles, selectedCycleId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const visiblePeople = useMemo(() => db.users.filter(isVisiblePerson), [db.users]);

  const hrReportsByUser = useMemo(() => {
    const map = new Map<string, Array<{ cycleId?: string }>>();
    const seenIds = new Set<string>();

    for (const notif of db.notifications) {
      if (notif.type !== 'hr_report') continue;
      seenIds.add(notif.id);
      if (notif.relatedUserId) {
        const list = map.get(notif.relatedUserId) ?? [];
        list.push({ cycleId: notif.relatedCycleId });
        map.set(notif.relatedUserId, list);
      }
    }

    for (const log of db.auditLogs) {
      if (log.entityType !== 'hr_report' || seenIds.has(log.entityId)) continue;
      const list = map.get(log.actorId) ?? [];
      list.push({});
      map.set(log.actorId, list);
    }

    return map;
  }, [db.notifications, db.auditLogs]);

  const rows: PersonGeneralRow[] = useMemo(() => {
    if (!activeCycle) return [];
    const cycleId = activeCycle.id;
    const closedOrOverdueCycles = sortedCycles.filter(
      (c) => c.status === 'cerrado' || c.dueDate < todayIso
    );

    return visiblePeople.map((u) => {
      const mentor = getMentorOf(u.id);
      const isCollaborator = isEvaluatedCollaborator(u);
      const isLeader = u.roles.includes('leader');
      const isHr = hasHrPermissions(u);

      const periodSa = db.selfAssessments.find(
        (s) => s.cycleId === cycleId && s.userId === u.id
      );
      const periodWb = db.wellbeingResponses.find(
        (w) => w.cycleId === cycleId && w.userId === u.id
      );
      const periodLr = db.leaderReviews.find(
        (r) => r.cycleId === cycleId && r.collaboratorId === u.id
      );

      let periodFormStatus: PersonGeneralRow['periodFormStatus'] = 'not_applicable';
      let periodBdcStatus: BdcStatus | null = null;
      if (isCollaborator) {
        if (periodSa?.status === 'enviada') {
          periodFormStatus = 'sent';
        } else if (periodSa?.status === 'borrador') {
          periodFormStatus = 'draft';
        } else {
          periodFormStatus = 'pending';
        }
        periodBdcStatus =
          periodLr?.bdcStatus ??
          (periodSa?.status === 'enviada' ? 'autoevaluacion_enviada' : 'abierto');
      }

      const periodWellbeingDone = Boolean(periodWb?.completed || periodSa?.wellbeingCompleted);
      const periodLeaderReviewDone = Boolean(periodLr && hasLeaderFeedback(periodLr));

      // Formularios enviados en toda la historia
      const totalFormsSent = isCollaborator
        ? db.selfAssessments.filter((s) => s.userId === u.id && s.status === 'enviada').length
        : 0;
      const totalCyclesCount = isCollaborator ? sortedCycles.length : 0;

      // Reportes / revisiones de equipo como Líder
      const directTeam = isLeader ? getAssignedCollaborators(u.id) : [];
      const periodTeamReviews = isLeader
        ? db.leaderReviews.filter(
            (r) =>
              r.cycleId === cycleId &&
              r.mentorId === u.id &&
              directTeam.some((m) => m.id === r.collaboratorId)
          )
        : [];
      const periodTeamReviewed = periodTeamReviews.filter(hasLeaderFeedback).length;
      const totalTeamReviewsDone = isLeader
        ? db.leaderReviews.filter((r) => r.mentorId === u.id && hasLeaderFeedback(r)).length
        : 0;

      // Reportes generados por integrantes de RR. HH.
      const userHrReports = hrReportsByUser.get(u.id) ?? [];
      const periodHrReportsSent = userHrReports.filter((r) => r.cycleId === cycleId).length;
      const totalHrReportsSent = userHrReports.length;

      // Faltas operativas (sin contenido confidencial)
      let missedCyclesCount = 0;
      if (isCollaborator) {
        for (const cyc of closedOrOverdueCycles) {
          const sent = db.selfAssessments.some(
            (s) => s.cycleId === cyc.id && s.userId === u.id && s.status === 'enviada'
          );
          if (!sent) missedCyclesCount += 1;
        }
      }

      let overdueLeaderReviewsCount = 0;
      if (isLeader) {
        for (const cyc of closedOrOverdueCycles) {
          const pendingForLeader = db.leaderReviews.filter(
            (r) =>
              r.cycleId === cyc.id &&
              r.mentorId === u.id &&
              (r.bdcStatus === 'abierto' || r.bdcStatus === 'autoevaluacion_enviada') &&
              db.selfAssessments.some(
                (s) =>
                  s.cycleId === cyc.id &&
                  s.userId === r.collaboratorId &&
                  s.status === 'enviada'
              )
          ).length;
          overdueLeaderReviewsCount += pendingForLeader;
        }
      }

      const overdueCommitments = db.commitments.filter(
        (c) =>
          c.collaboratorId === u.id &&
          c.dueDate < todayIso &&
          c.progressStatus !== 'cumplido'
      ).length;
      const overdueObjectives = db.objectives.filter(
        (o) => o.userId === u.id && o.dueDate < todayIso && o.status !== 'completado'
      ).length;
      const overdueItemsCount = overdueCommitments + overdueObjectives;

      const totalFaults =
        missedCyclesCount + overdueLeaderReviewsCount + overdueItemsCount;

      // Feedbacks recibidos y dados
      const periodFeedbacksReceived =
        isCollaborator && periodLr && hasLeaderFeedback(periodLr) ? 1 : 0;
      const totalFeedbacksReceived = isCollaborator
        ? db.leaderReviews.filter((r) => r.collaboratorId === u.id && hasLeaderFeedback(r))
            .length
        : 0;
      const periodFeedbacksGiven = periodTeamReviewed;
      const totalFeedbacksGiven = totalTeamReviewsDone;

      return {
        user: u,
        mentorName: mentor?.name ?? null,
        isCollaborator,
        isLeader,
        isHr,
        periodFormStatus,
        periodWellbeingDone,
        periodBdcStatus,
        periodLeaderReviewDone,
        totalFormsSent,
        totalCyclesCount,
        periodTeamTotal: directTeam.length,
        periodTeamReviewed,
        totalTeamReviewsDone,
        periodHrReportsSent,
        totalHrReportsSent,
        missedCyclesCount,
        overdueLeaderReviewsCount,
        overdueItemsCount,
        totalFaults,
        periodFeedbacksReceived,
        totalFeedbacksReceived,
        periodFeedbacksGiven,
        totalFeedbacksGiven,
      };
    });
  }, [
    activeCycle,
    sortedCycles,
    todayIso,
    visiblePeople,
    getMentorOf,
    getAssignedCollaborators,
    db.selfAssessments,
    db.wellbeingResponses,
    db.leaderReviews,
    db.commitments,
    db.objectives,
    hrReportsByUser,
  ]);

  const summary = useMemo(() => {
    const collabRows = rows.filter((r) => r.isCollaborator);
    const formsSent = collabRows.filter((r) => r.periodFormStatus === 'sent').length;
    const formsRate =
      collabRows.length > 0 ? Math.round((formsSent / collabRows.length) * 100) : 0;

    const leaderReviewsInPeriod = collabRows.filter((r) => r.periodLeaderReviewDone).length;
    const totalHrReportsInPeriod = activeCycle
      ? db.notifications.filter(
          (n) => n.type === 'hr_report' && n.relatedCycleId === activeCycle.id
        ).length
      : 0;
    const totalHrReportsAll = db.notifications.filter((n) => n.type === 'hr_report').length;

    const peopleWithFaults = rows.filter((r) => r.totalFaults > 0).length;
    const totalFaultsSum = rows.reduce((acc, r) => acc + r.totalFaults, 0);

    const periodFeedbacks = collabRows.reduce(
      (acc, r) => acc + r.periodFeedbacksReceived,
      0
    );
    const totalFeedbacks = collabRows.reduce(
      (acc, r) => acc + r.totalFeedbacksReceived,
      0
    );

    return {
      totalCollaborators: collabRows.length,
      formsSent,
      formsRate,
      leaderReviewsInPeriod,
      totalHrReportsInPeriod,
      totalHrReportsAll,
      peopleWithFaults,
      totalFaultsSum,
      periodFeedbacks,
      totalFeedbacks,
    };
  }, [rows, activeCycle, db.notifications]);

  const areaSummaries = useMemo(() => {
    return ALL_AREAS.map((area) => {
      const areaRows = rows.filter((r) => r.user.area === area && r.isCollaborator);
      const sent = areaRows.filter((r) => r.periodFormStatus === 'sent').length;
      const feedbacks = areaRows.reduce((acc, r) => acc + r.periodFeedbacksReceived, 0);
      const faults = areaRows.reduce((acc, r) => acc + r.totalFaults, 0);
      const pct = areaRows.length > 0 ? Math.round((sent / areaRows.length) * 100) : 0;
      return {
        area,
        count: areaRows.length,
        sent,
        pct,
        feedbacks,
        faults,
      };
    });
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (areaFilter === 'no_area') {
        if (row.user.area !== null) return false;
      } else if (areaFilter !== 'all') {
        if (row.user.area !== areaFilter) return false;
      }

      if (roleFilter === 'collaborator' && !row.isCollaborator) return false;
      if (roleFilter === 'leader' && !row.isLeader) return false;
      if (roleFilter === 'hr' && !row.isHr) return false;

      if (situationFilter === 'ok' && row.totalFaults > 0) return false;
      if (situationFilter === 'with_faults' && row.totalFaults === 0) return false;
      if (
        situationFilter === 'form_pending' &&
        row.periodFormStatus !== 'pending' &&
        row.periodFormStatus !== 'draft'
      ) {
        return false;
      }
      if (situationFilter === 'form_sent' && row.periodFormStatus !== 'sent') return false;

      if (!q) return true;
      return (
        row.user.name.toLowerCase().includes(q) ||
        (row.user.legajo ?? '').toLowerCase().includes(q) ||
        row.user.title.toLowerCase().includes(q) ||
        (row.user.area ?? '').toLowerCase().includes(q) ||
        (row.mentorName ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, areaFilter, roleFilter, situationFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    areaFilter !== 'all' ||
    roleFilter !== 'all' ||
    situationFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setAreaFilter('all');
    setRoleFilter('all');
    setSituationFilter('all');
  };

  if (!currentUser || !isPrimaryAdmin(currentUser)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
        <div className="flex items-center gap-2 text-[#002863]">
          <Shield className="w-5 h-5 text-[#003f9b]" />
          <h2 className="text-base font-semibold">Sección exclusiva del Administrador principal</h2>
        </div>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          El tablero general de avances, faltas, formularios y feedbacks está reservado al Administrador principal.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado + selector de período */}
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-[#002863] text-white border border-[#002863]">
            <ShieldCheck className="w-3.5 h-3.5 text-pink-400" />
            <span>Administrador principal · Vista general</span>
          </span>
          <h1 className="text-2xl font-bold text-[#002863] mt-2">
            General · Avances del equipo
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Panorama consolidado por persona: formularios realizados, reportes generados, faltas y cantidad de feedbacks (sin mostrar contenido confidencial).
          </p>
        </div>

        {activeCycle && (
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="admin-general-cycle" className="text-xs font-medium text-slate-600">
              Período:
            </label>
            <select
              id="admin-general-cycle"
              value={activeCycle.id}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 font-medium"
            >
              {sortedCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.periodLabel} ({c.status === 'abierto' ? 'Abierto' : 'Cerrado'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* KPIs Generales — franja unificada editorial Wohrx V6 */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        <div aria-hidden="true" className="h-1 w-full wohrx-top-strip" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Formularios completados</p>
              <ClipboardCheck className="w-4 h-4 text-[#003f9b]" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
              {summary.formsSent} / {summary.totalCollaborators}
              <span className="ml-2 text-xs font-semibold text-[#003f9b]">
                ({summary.formsRate}%)
              </span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              En {activeCycle?.periodLabel ?? 'el período actual'}
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Reportes y revisiones</p>
              <FileText className="w-4 h-4 text-[#5e47df]" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
              {summary.leaderReviewsInPeriod} / {summary.totalCollaborators}
            </p>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              Revisiones de líderes · {summary.totalHrReportsInPeriod} reporte(s) RR. HH. en período ({summary.totalHrReportsAll} totales)
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Feedbacks registrados</p>
              <MessageSquare className="w-4 h-4 text-[#5e47df]" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
              {summary.periodFeedbacks}
              <span className="ml-2 text-xs font-normal text-slate-500">
                en período
              </span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {summary.totalFeedbacks} devoluciones acumuladas en total
            </p>
          </div>

          <div
            className={`p-5 ${
              summary.totalFaultsSum > 0 ? 'bg-amber-50/40' : 'bg-emerald-50/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">Faltas / vencimientos</p>
              {summary.totalFaultsSum > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              )}
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#002863] mt-1.5">
              {summary.totalFaultsSum}
            </p>
            <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
              {summary.peopleWithFaults} persona(s) con formularios o acuerdos vencidos
            </p>
          </div>
        </div>
      </div>

      {/* Avance resumido por área */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#003f9b]" />
          <h2 className="text-sm font-semibold text-[#002863]">
            Avance general por área ({activeCycle?.periodLabel})
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {areaSummaries.map((item) => (
            <div
              key={item.area}
              className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2"
            >
              <p className="text-xs font-semibold text-[#002863] leading-snug line-clamp-2 min-h-[2rem]">
                {item.area}
              </p>
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-600">
                  Formularios: <strong className="text-slate-900">{item.sent}/{item.count}</strong>
                </span>
                <span className="font-mono font-semibold text-[#003f9b]">{item.pct}%</span>
              </div>
              <div className="w-full h-1.5 bg-[#eef3fb] rounded-full overflow-hidden">
                <div
                  className="h-full wohrx-progress-fill rounded-full transition-all"
                  style={{ width: `${item.pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums pt-0.5">
                <span>{item.feedbacks} feedback(s)</span>
                <span className={item.faults > 0 ? 'font-semibold text-amber-700' : ''}>
                  {item.faults} falta(s)
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Buscador y filtros */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar persona por nombre, legajo, puesto, área o supervisor..."
                aria-label="Buscar en vista general"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#003f9b]/30 focus:border-[#003f9b]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
              <select
                aria-label="Filtrar por área"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value as 'all' | 'no_area' | AreaName)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="all">Todas las áreas</option>
                {ALL_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
                <option value="no_area">Sin área</option>
              </select>

              <select
                aria-label="Filtrar por rol"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'all' | 'collaborator' | 'leader' | 'hr')
                }
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="all">Todos los roles</option>
                <option value="collaborator">Colaboradores</option>
                <option value="leader">Líderes</option>
                <option value="hr">RR. HH.</option>
              </select>

              <select
                aria-label="Filtrar por estado o faltas"
                value={situationFilter}
                onChange={(e) =>
                  setSituationFilter(
                    e.target.value as 'all' | 'ok' | 'with_faults' | 'form_pending' | 'form_sent'
                  )
                }
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="all">Cualquier estado</option>
                <option value="form_sent">Formulario enviado</option>
                <option value="form_pending">Formulario pendiente / borrador</option>
                <option value="with_faults">Con faltas</option>
                <option value="ok">Al día (0 faltas)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <p className="tabular-nums">
              Mostrando <span className="font-semibold text-[#002863]">{filteredRows.length}</span> de{' '}
              {rows.length} integrantes activos · Las faltas suman ciclos cerrados/vencidos sin envío y acuerdos vencidos sin cerrar.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-[#002863] bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-3.5 h-3.5" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Tabla general por persona */}
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Search className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-[#002863]">
              No hay personas que coincidan con los filtros aplicados
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[#003f9b] hover:underline"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-semibold">Persona / Área</th>
                  <th className="py-3 px-4 text-left font-semibold">Avance BDC</th>
                  <th className="py-3 px-4 text-left font-semibold">Formulario</th>
                  <th className="py-3 px-4 text-left font-semibold">Reportes / Revisiones</th>
                  <th className="py-3 px-4 text-left font-semibold">Faltas</th>
                  <th className="py-3 px-4 text-left font-semibold">Feedbacks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr key={row.user.id} className="hover:bg-slate-50/60 align-top">
                    {/* Persona */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{row.user.name}</span>
                          {row.user.legajo && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {row.user.legajo}
                            </span>
                          )}
                          {row.isLeader && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                              Líder
                            </span>
                          )}
                          {row.isHr && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#003f9b] border border-blue-200">
                              RR. HH.
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {row.user.area ?? 'Sin área'}
                          {row.mentorName ? ` · Líder: ${row.mentorName}` : ''}
                        </p>
                      </div>
                    </td>

                    {/* Avance BDC */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {row.periodBdcStatus ? (
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded border ${
                            BDC_STATUS_BADGE[row.periodBdcStatus]
                          }`}
                        >
                          {BDC_STATUS_LABELS[row.periodBdcStatus]}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Solo Líder</span>
                      )}
                    </td>

                    {/* Formulario */}
                    <td className="py-3.5 px-4">
                      {row.isCollaborator ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            {row.periodFormStatus === 'sent' && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                Completado
                              </span>
                            )}
                            {row.periodFormStatus === 'draft' && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                En borrador
                              </span>
                            )}
                            {row.periodFormStatus === 'pending' && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                                Pendiente
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Total: {row.totalFormsSent} / {row.totalCyclesCount} enviado(s)
                            {row.periodWellbeingDone ? ' · Bienestar OK' : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No aplica</span>
                      )}
                    </td>

                    {/* Reportes */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1 text-xs">
                        {row.isLeader && (
                          <p className="text-slate-800 tabular-nums">
                            <span className="font-semibold">Equipo:</span>{' '}
                            {row.periodTeamReviewed}/{row.periodTeamTotal} en período{' '}
                            <span className="text-slate-500">
                              ({row.totalTeamReviewsDone} totales)
                            </span>
                          </p>
                        )}
                        {row.isHr && (
                          <p className="text-[#003f9b] tabular-nums">
                            <span className="font-semibold">RR. HH.:</span>{' '}
                            {row.periodHrReportsSent} en período{' '}
                            <span className="text-slate-500">
                              ({row.totalHrReportsSent} totales)
                            </span>
                          </p>
                        )}
                        {!row.isLeader && !row.isHr && (
                          <p className="text-slate-600">
                            BDC del período:{' '}
                            <span
                              className={
                                row.periodLeaderReviewDone
                                  ? 'font-semibold text-emerald-700'
                                  : 'text-slate-500'
                              }
                            >
                              {row.periodLeaderReviewDone ? 'Con reporte del líder' : 'Sin reporte aún'}
                            </span>
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Faltas */}
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <span
                          className={`inline-block text-[11px] font-semibold font-mono tabular-nums px-2 py-0.5 rounded border ${
                            row.totalFaults === 0
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {row.totalFaults} {row.totalFaults === 1 ? 'falta' : 'faltas'}
                        </span>
                        {row.totalFaults > 0 && (
                          <p className="text-[11px] text-slate-500 tabular-nums leading-snug">
                            {[
                              row.missedCyclesCount > 0
                                ? `${row.missedCyclesCount} form. vencido(s)`
                                : '',
                              row.overdueLeaderReviewsCount > 0
                                ? `${row.overdueLeaderReviewsCount} rev. vencida(s)`
                                : '',
                              row.overdueItemsCount > 0
                                ? `${row.overdueItemsCount} acuerdo(s) vencido(s)`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Feedbacks */}
                    <td className="py-3.5 px-4 text-xs tabular-nums">
                      <div className="space-y-1">
                        {row.isCollaborator && (
                          <p className="text-slate-800">
                            Recibidos:{' '}
                            <strong className="text-[#002863]">
                              {row.periodFeedbacksReceived}
                            </strong>{' '}
                            <span className="text-slate-500">
                              ({row.totalFeedbacksReceived} totales)
                            </span>
                          </p>
                        )}
                        {row.isLeader && (
                          <p className="text-indigo-800">
                            Dados:{' '}
                            <strong>{row.periodFeedbacksGiven}</strong>{' '}
                            <span className="text-slate-500">
                              ({row.totalFeedbacksGiven} totales)
                            </span>
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
