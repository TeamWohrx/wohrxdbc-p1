import { jsPDF } from 'jspdf';
import {
  Commitment,
  LeaderReview,
  Objective,
  ReviewCycle,
  SelfAssessment,
  User,
} from '../types/bdc';
import {
  AreaDimensionTrend,
  BDC_STATUS_LABELS,
  COMMITMENT_STATUS_LABELS,
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  OBJECTIVE_STATUS_LABELS,
  SatisfactionGroupAggregate,
  formatShortDate,
} from './calculations';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = val === undefined || val === null ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exportación CSV individual (excluye estrictamente Bienestar para mantener privacidad).
 */
export function exportIndividualCsv(params: {
  user: User;
  mentor?: User;
  cycles: ReviewCycle[];
  selfAssessments: SelfAssessment[];
  leaderReviews: LeaderReview[];
  objectives: Objective[];
  commitments: Commitment[];
}) {
  const { user, mentor, cycles, selfAssessments, leaderReviews, objectives, commitments } = params;
  const rows: string[][] = [
    ['Wohrx BDC - Reporte Individual de Desempeño (Wohrx Global Internship Program)'],
    [
      'Colaborador',
      user.name,
      'Área',
      user.area ?? 'Sin área',
      'Líder directo',
      mentor?.name ?? 'Sin asignar',
    ],
    [],
    ['Evolución por Dimensión de Desempeño (1 a 5 · excluye Bienestar, Satisfacción y No aplica)'],
    ['Período', 'Versión plantilla', 'Estado BDC', 'Dimensión', 'Promedio Autoevaluación'],
  ];

  for (const cycle of cycles) {
    const sa = selfAssessments.find((s) => s.cycleId === cycle.id && s.userId === user.id);
    const lr = leaderReviews.find((r) => r.cycleId === cycle.id && r.collaboratorId === user.id);
    const statusLabel = lr ? BDC_STATUS_LABELS[lr.bdcStatus] : 'Abierto';
    for (const dim of DIMENSION_ORDER) {
      const sVal = sa?.dimensionAverages[dim];
      rows.push([
        cycle.periodLabel,
        `v${cycle.formVersion}`,
        statusLabel,
        DIMENSION_LABELS[dim],
        typeof sVal === 'number' ? sVal.toFixed(1) : '—',
      ]);
    }
  }

  rows.push([]);
  rows.push(['Objetivos']);
  rows.push(['Objetivo', 'Resultado esperado', 'Fecha límite', 'Estado', 'Acordado']);
  for (const obj of objectives.filter((o) => o.userId === user.id)) {
    rows.push([
      obj.title,
      obj.expectedResult,
      formatShortDate(obj.dueDate),
      OBJECTIVE_STATUS_LABELS[obj.status],
      obj.agreedByLeader ? 'Sí' : 'Pendiente',
    ]);
  }

  rows.push([]);
  rows.push(['Compromisos BDC']);
  rows.push(['Descripción', 'Resultado esperado', 'Fecha límite', 'Estado', 'Avance']);
  for (const cmp of commitments.filter((c) => c.collaboratorId === user.id)) {
    rows.push([
      cmp.description,
      cmp.expectedResult ?? '',
      formatShortDate(cmp.dueDate),
      COMMITMENT_STATUS_LABELS[cmp.progressStatus],
      cmp.progressNote,
    ]);
  }

  const csvContent = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Wohrx_BDC_${user.name.replace(/\s+/g, '_')}.csv`
  );
}

/**
 * Exportación PDF individual (sin datos de Bienestar).
 */
export function exportIndividualPdf(params: {
  user: User;
  mentor?: User;
  cycles: ReviewCycle[];
  selfAssessments: SelfAssessment[];
  leaderReviews: LeaderReview[];
  objectives: Objective[];
  commitments: Commitment[];
}) {
  const { user, mentor, cycles, selfAssessments, leaderReviews, objectives, commitments } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;

  const ensureSpace = (needed = 18) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Wohrx BDC — Reporte Individual', 14, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${user.name} · ${user.title} · Área: ${user.area ?? 'Sin área'} · Líder directo: ${mentor?.name ?? 'Sin asignar'}`,
    14,
    y
  );
  y += 5;
  doc.text(
    `Wohrx Global Internship Program · Generado el ${new Date().toLocaleDateString('es-AR')} (sin Bienestar personal)`,
    14,
    y
  );
  y += 9;
  doc.setTextColor(15, 23, 42);

  for (const cycle of cycles) {
    ensureSpace(45);
    const sa = selfAssessments.find((s) => s.cycleId === cycle.id && s.userId === user.id);
    const lr = leaderReviews.find((r) => r.cycleId === cycle.id && r.collaboratorId === user.id);
    const statusLabel = lr ? BDC_STATUS_LABELS[lr.bdcStatus] : 'Abierto';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${cycle.periodLabel} (v${cycle.formVersion}) — Estado: ${statusLabel}`, 14, y);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const dim of DIMENSION_ORDER) {
      const sVal = sa?.dimensionAverages[dim];
      const sText = typeof sVal === 'number' ? `${sVal.toFixed(1)} / 5` : '—';
      doc.text(`• ${DIMENSION_LABELS[dim]}: ${sText}`, 16, y);
      y += 5;
    }

    if (lr?.generalFeedback) {
      ensureSpace(14);
      const lines = doc.splitTextToSize(`Devolución del líder: ${lr.generalFeedback}`, 180);
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 2;
    }
    if (lr?.meetingNotes) {
      ensureSpace(14);
      const lines = doc.splitTextToSize(`Acuerdos de reunión: ${lr.meetingNotes}`, 180);
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 2;
    }
    y += 4;
  }

  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Objetivos registrados', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const userObjs = objectives.filter((o) => o.userId === user.id);
  if (userObjs.length === 0) {
    doc.text('Sin objetivos registrados.', 16, y);
    y += 6;
  } else {
    for (const obj of userObjs) {
      ensureSpace(12);
      const lines = doc.splitTextToSize(
        `• [${OBJECTIVE_STATUS_LABELS[obj.status]}] ${obj.title} (Fecha: ${formatShortDate(obj.dueDate)})`,
        180
      );
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 1.5;
    }
  }

  y += 4;
  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Compromisos BDC', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const userCmps = commitments.filter((c) => c.collaboratorId === user.id);
  if (userCmps.length === 0) {
    doc.text('Sin compromisos registrados.', 16, y);
  } else {
    for (const cmp of userCmps) {
      ensureSpace(12);
      const lines = doc.splitTextToSize(
        `• [${COMMITMENT_STATUS_LABELS[cmp.progressStatus]}] ${cmp.description} (Vence: ${formatShortDate(cmp.dueDate)})`,
        180
      );
      doc.text(lines, 16, y);
      y += lines.length * 4.5 + 1.5;
    }
  }

  doc.save(`Wohrx_BDC_${user.name.replace(/\s+/g, '_')}.pdf`);
}

/**
 * Exportación CSV General / Trimestral (respeta regla < 3 personas y excluye Bienestar).
 */
export function exportGeneralCsv(params: {
  title: string;
  periodLabel: string;
  areaTrends: AreaDimensionTrend[];
  satisfactionGroups?: SatisfactionGroupAggregate[];
  overallParticipation: number;
  bdcWithCommitmentsRate: number;
  objectivesCompletedRate: number;
}) {
  const {
    title,
    periodLabel,
    areaTrends,
    satisfactionGroups = [],
    overallParticipation,
    bdcWithCommitmentsRate,
    objectivesCompletedRate,
  } = params;

  const rows: string[][] = [
    [`Wohrx BDC - ${title}`],
    ['Programa', 'Wohrx Global Internship Program'],
    ['Período', periodLabel],
    ['Participación general (meta 90%)', `${overallParticipation}%`],
    ['BDC realizados con compromisos confirmados', `${bdcWithCommitmentsRate}%`],
    ['Cumplimiento de objetivos', `${objectivesCompletedRate}%`],
    [],
    [
      'Área',
      'Personas',
      'Participación',
      'BDC c/ compromisos',
      ...DIMENSION_ORDER.map((d) => DIMENSION_LABELS[d]),
    ],
  ];

  for (const area of areaTrends) {
    rows.push([
      area.area,
      String(area.memberCount),
      `${area.participationRate}%`,
      `${area.closedWithCommitmentsRate}%`,
      ...DIMENSION_ORDER.map((d) =>
        area.isAnonymityProtected
          ? 'Reservado (<3 personas/respuestas)'
          : typeof area.averagesByDimension[d] === 'number'
            ? area.averagesByDimension[d]!.toFixed(1)
            : '—'
      ),
    ]);
  }

  if (satisfactionGroups.length > 0) {
    rows.push([]);
    rows.push(['Satisfacción con la experiencia — Promedios agregados por grupo (mín. 3 personas)']);
    rows.push(['Grupo', 'Respondentes', 'Promedio (1 a 5)']);
    for (const sg of satisfactionGroups) {
      rows.push([
        sg.group,
        String(sg.respondentCount),
        sg.isAnonymityProtected || sg.average === null
          ? 'Reservado (<3 respuestas)'
          : sg.average.toFixed(1),
      ]);
    }
  }

  const csvContent = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `Wohrx_BDC_General_${periodLabel.replace(/\s+/g, '_')}.csv`
  );
}

/**
 * Exportación PDF General / Trimestral (respeta regla < 3 personas y excluye Bienestar).
 */
export function exportGeneralPdf(params: {
  title: string;
  periodLabel: string;
  areaTrends: AreaDimensionTrend[];
  satisfactionGroups?: SatisfactionGroupAggregate[];
  overallParticipation: number;
  bdcWithCommitmentsRate: number;
  objectivesCompletedRate: number;
}) {
  const {
    title,
    periodLabel,
    areaTrends,
    satisfactionGroups = [],
    overallParticipation,
    bdcWithCommitmentsRate,
    objectivesCompletedRate,
  } = params;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;

  const ensureSpace = (needed = 18) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`Wohrx BDC — ${title}`, 14, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Wohrx Global Internship Program · Período: ${periodLabel} · Generado el ${new Date().toLocaleDateString('es-AR')}`,
    14,
    y
  );
  y += 8;
  doc.setTextColor(15, 23, 42);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Indicadores generales del proceso', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`• Participación en autoevaluaciones: ${overallParticipation}% (Meta: 90%)`, 16, y);
  y += 5;
  doc.text(`• BDC cerrados con compromisos confirmados: ${bdcWithCommitmentsRate}%`, 16, y);
  y += 5;
  doc.text(`• Cumplimiento de objetivos (completados): ${objectivesCompletedRate}%`, 16, y);
  y += 9;

  if (satisfactionGroups.length > 0) {
    ensureSpace(35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Satisfacción con la experiencia — Promedios agregados (mín. 3 personas)', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const sg of satisfactionGroups) {
      const valText =
        sg.isAnonymityProtected || sg.average === null
          ? 'Reservado por privacidad (<3 respuestas)'
          : `${sg.average.toFixed(1)} / 5 (${sg.respondentCount} personas)`;
      doc.text(`• ${sg.group}: ${valText}`, 16, y);
      y += 5;
    }
    y += 5;
  }

  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Tendencias de desempeño por área y dimensión (sin puntaje global único)', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const area of areaTrends) {
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `${area.area} (${area.memberCount} personas) — Participación ${area.participationRate}% · BDC c/ compromisos ${area.closedWithCommitmentsRate}%`,
      14,
      y
    );
    y += 5;
    doc.setFont('helvetica', 'normal');
    if (area.isAnonymityProtected) {
      doc.text(
        '   Promedios por dimensión reservados por privacidad (menos de 3 personas/respuestas).',
        14,
        y
      );
      y += 6;
    } else {
      for (const dim of DIMENSION_ORDER) {
        const val = area.averagesByDimension[dim];
        doc.text(
          `   • ${DIMENSION_LABELS[dim]}: ${typeof val === 'number' ? val.toFixed(1) : '—'} / 5`,
          14,
          y
        );
        y += 4.5;
      }
      y += 3;
    }
  }

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Nota de privacidad: Bienestar personal está estrictamente excluido de reportes generales y no influye en desempeño.',
    14,
    284
  );

  doc.save(`Wohrx_BDC_General_${periodLabel.replace(/\s+/g, '_')}.pdf`);
}
