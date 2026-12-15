import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Lightbulb,
  Lock,
  MessageSquare,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  ProposedObjectiveDraft,
  ScaleAnswerValue,
  ScaleDefinition,
  TemplateQuestion,
} from '../types/bdc';
import {
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  computeDimensionAverages,
  formatShortDate,
  formatTimeOnly,
} from '../utils/calculations';
import { isEvaluatedCollaborator } from '../utils/permissions';
import { estimateTemplateMinutes } from '../utils/templateCatalog';

const PROJECT_TOPIC_CHIPS = [
  'Automatización e IA',
  'Mejora de procesos',
  'Producto y diseño',
  'Datos y métricas',
  'Iniciativa nueva',
];

const SECTION_SHORT_LABELS: Record<string, string> = {
  sec_1: 'General',
  sec_2: 'Reflexión',
  sec_3: 'Bienestar',
  sec_4: 'Satisfacción',
  sec_5: 'Valores',
  sec_6: 'Compromiso',
  sec_7: 'Resultados',
  sec_8: 'Plan',
};

function defaultNextMonthDate(dueDate: string): string {
  const d = new Date(`${dueDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '2027-01-20';
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function formatFormSectionTitle(title: string, displayOrder: number): string {
  const cleaned = title.replace(/^Sección\s+\d+\.\s*/i, '');
  return `Sección ${displayOrder}. ${cleaned}`;
}

export interface SelfAssessmentViewProps {
  mode?: 'general' | 'autoevaluacion';
  formOpen?: boolean;
  onOpenForm?: () => void;
  onCloseForm?: () => void;
  onGoToAssessment?: () => void;
  onGoToGeneral?: () => void;
}

export const SelfAssessmentView: React.FC<SelfAssessmentViewProps> = ({
  mode = 'general',
  formOpen = false,
  onOpenForm,
  onCloseForm,
  onGoToAssessment,
  onGoToGeneral,
}) => {
  const {
    db,
    currentUser,
    activeCycleId,
    setActiveCycleId,
    getMentorOf,
    getCycleTemplate,
    saveSelfAssessmentDraft,
    saveWellbeingResponse,
  } = useBdc();

  if (!currentUser || !isEvaluatedCollaborator(currentUser)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
        <h2 className="text-base font-semibold text-slate-900">Sin autoevaluación asignada</h2>
        <p className="text-sm text-slate-600 mt-1">
          Esta cuenta no tiene función Colaborador y no completa el formulario BDC mensual.
        </p>
      </div>
    );
  }

  const cycle =
    db.reviewCycles.find((c) => c.id === activeCycleId) ??
    db.reviewCycles[db.reviewCycles.length - 1];
  const template = getCycleTemplate(cycle.id);
  const mentor = getMentorOf(currentUser.id);

  const scalesById = useMemo(() => {
    const map = new Map<string, ScaleDefinition>();
    for (const s of db.scales) map.set(s.id, s);
    return map;
  }, [db.scales]);

  const orderedSections = useMemo(
    () => [...template.sections].sort((a, b) => a.order - b.order),
    [template.sections]
  );

  const generalSection = useMemo(
    () => orderedSections.find((s) => s.id === 'sec_1'),
    [orderedSections]
  );

  const formSections = useMemo(
    () => orderedSections.filter((s) => s.id !== 'sec_1'),
    [orderedSections]
  );

  const activeQuestions = useMemo(
    () => template.questions.filter((q) => q.active),
    [template.questions]
  );

  const questionsBySection = useMemo(() => {
    const map = new Map<string, TemplateQuestion[]>();
    for (const sec of orderedSections) {
      map.set(
        sec.id,
        activeQuestions
          .filter((q) => q.sectionId === sec.id)
          .sort((a, b) => a.order - b.order)
      );
    }
    return map;
  }, [activeQuestions, orderedSections]);

  const timeEstimate = useMemo(
    () => estimateTemplateMinutes(template.questions),
    [template.questions]
  );

  const existingSa = db.selfAssessments.find(
    (s) => s.cycleId === cycle.id && s.userId === currentUser.id
  );
  const existingWb = db.wellbeingResponses.find(
    (w) => w.cycleId === cycle.id && w.userId === currentUser.id
  );
  const existingLeaderReview = db.leaderReviews.find(
    (lr) => lr.cycleId === cycle.id && lr.collaboratorId === currentUser.id
  );

  const makeInitialProposedObjectives = (
    saObjectives?: ProposedObjectiveDraft[]
  ): ProposedObjectiveDraft[] => {
    if (saObjectives && saObjectives.length > 0) return saObjectives;
    return [
      {
        id: `pobj_${cycle.id}_${currentUser.id}_1`,
        description: '',
        expectedResult: '',
        dueDate: defaultNextMonthDate(cycle.dueDate),
      },
    ];
  };

  const [stepIndex, setStepIndex] = useState<number>(0); // 0..orderedSections.length (last = resumen)
  const [scaleAnswers, setScaleAnswers] = useState<Record<string, ScaleAnswerValue>>(
    () => existingSa?.scaleAnswers ?? {}
  );
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>(
    () => existingSa?.textAnswers ?? {}
  );
  const [exampleAnswers, setExampleAnswers] = useState<Record<string, string>>(
    () => existingSa?.exampleAnswers ?? {}
  );
  const [proposedObjectives, setProposedObjectives] = useState<ProposedObjectiveDraft[]>(() =>
    makeInitialProposedObjectives(existingSa?.proposedObjectives)
  );
  const [wellbeingScores, setWellbeingScores] = useState<Record<string, number>>(
    () => existingWb?.scores ?? {}
  );
  const [wellbeingText, setWellbeingText] = useState<Record<string, string>>(
    () => existingWb?.textAnswers ?? {}
  );
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string>(existingSa?.updatedAt ?? '');
  const [submitBanner, setSubmitBanner] = useState<string>('');
  const [validationErrors, setValidationErrors] = useState<
    Array<{ sectionIdx: number; sectionTitle: string; message: string }>
  >([]);

  // Sincronizar al cambiar de usuario o período
  useEffect(() => {
    const sa = db.selfAssessments.find(
      (s) => s.cycleId === cycle.id && s.userId === currentUser.id
    );
    const wb = db.wellbeingResponses.find(
      (w) => w.cycleId === cycle.id && w.userId === currentUser.id
    );
    setScaleAnswers(sa?.scaleAnswers ?? {});
    setTextAnswers(sa?.textAnswers ?? {});
    setExampleAnswers(sa?.exampleAnswers ?? {});
    setProposedObjectives(makeInitialProposedObjectives(sa?.proposedObjectives));
    setWellbeingScores(wb?.scores ?? {});
    setWellbeingText(wb?.textAnswers ?? {});
    setLastAutoSavedAt(sa?.updatedAt ?? '');
    setSubmitBanner('');
    setValidationErrors([]);
    setStepIndex(0);
  }, [cycle.id, currentUser.id]);

  const isCycleClosed =
    cycle.status === 'cerrado' || existingLeaderReview?.bdcStatus === 'cerrado';
  const isSubmitted = existingSa?.status === 'enviada';
  const hasLeaderFeedback = Boolean(
    existingLeaderReview &&
      (existingLeaderReview.generalFeedback.trim().length > 0 ||
        existingLeaderReview.meetingNotes.trim().length > 0 ||
        existingLeaderReview.bdcStatus === 'revisado_lider' ||
        existingLeaderReview.bdcStatus === 'reunion_realizada' ||
        existingLeaderReview.bdcStatus === 'cerrado')
  );

  const wellbeingScaleQuestions = useMemo(
    () => activeQuestions.filter((q) => q.dimension === 'Bienestar' && q.type === 'escala'),
    [activeQuestions]
  );

  const isWellbeingCompleted = useMemo(() => {
    const reqWb = wellbeingScaleQuestions.filter((q) => q.required);
    if (reqWb.length === 0) return Object.keys(wellbeingScores).length > 0;
    return reqWb.every((q) => typeof wellbeingScores[q.id] === 'number');
  }, [wellbeingScaleQuestions, wellbeingScores]);

  // Progreso real sobre preguntas obligatorias + al menos 1 objetivo en Sec 8
  const progressStats = useMemo(() => {
    const reqQuestions = activeQuestions.filter((q) => q.required);
    let answered = 0;
    for (const q of reqQuestions) {
      if (q.dimension === 'Bienestar') {
        if (q.type === 'escala' && typeof wellbeingScores[q.id] === 'number') answered++;
        else if (q.type !== 'escala' && (wellbeingText[q.id] ?? '').trim().length > 0) answered++;
      } else if (q.type === 'escala') {
        const val = scaleAnswers[q.id];
        if (val === 'NA' || typeof val === 'number') answered++;
      } else {
        if ((textAnswers[q.id] ?? '').trim().length > 0) answered++;
      }
    }
    const hasObjective = proposedObjectives.some((o) => o.description.trim().length > 0);
    const total = reqQuestions.length + 1;
    const completed = answered + (hasObjective ? 1 : 0);
    return {
      completed,
      total,
      percent: Math.round((completed / Math.max(1, total)) * 100),
    };
  }, [activeQuestions, scaleAnswers, textAnswers, wellbeingScores, wellbeingText, proposedObjectives]);

  const isSectionComplete = (secId: string): boolean => {
    const qs = (questionsBySection.get(secId) ?? []).filter((q) => q.required);
    for (const q of qs) {
      if (q.dimension === 'Bienestar') {
        if (q.type === 'escala' && typeof wellbeingScores[q.id] !== 'number') return false;
        if (q.type !== 'escala' && !(wellbeingText[q.id] ?? '').trim()) return false;
      } else if (q.type === 'escala') {
        const v = scaleAnswers[q.id];
        if (v !== 'NA' && typeof v !== 'number') return false;
      } else if (!(textAnswers[q.id] ?? '').trim()) {
        return false;
      }
    }
    if (secId === 'sec_8') {
      return proposedObjectives.some((o) => o.description.trim().length > 0);
    }
    return true;
  };

  const liveAverages = useMemo(
    () => computeDimensionAverages(scaleAnswers, template),
    [scaleAnswers, template]
  );

  // Autoguardado suave (650ms) de autoevaluación (excluye Bienestar)
  useEffect(() => {
    if (isCycleClosed) return;
    const hasInput =
      Object.keys(scaleAnswers).length > 0 ||
      Object.values(textAnswers).some((v) => v.trim().length > 0) ||
      Object.values(exampleAnswers).some((v) => v.trim().length > 0) ||
      proposedObjectives.some((o) => o.description.trim().length > 0);

    if (!hasInput) return;

    const timer = window.setTimeout(() => {
      saveSelfAssessmentDraft({
        cycleId: cycle.id,
        userId: currentUser.id,
        scaleAnswers,
        textAnswers,
        exampleAnswers,
        proposedObjectives,
        wellbeingCompleted: isWellbeingCompleted,
        submit: false,
      });
      setLastAutoSavedAt(new Date().toISOString());
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    scaleAnswers,
    textAnswers,
    exampleAnswers,
    proposedObjectives,
    isWellbeingCompleted,
    cycle.id,
    currentUser.id,
    isCycleClosed,
    saveSelfAssessmentDraft,
  ]);

  // Autoguardado estrictamente separado para Sección 3 (Bienestar personal)
  useEffect(() => {
    if (isCycleClosed) return;
    const hasWb =
      Object.keys(wellbeingScores).length > 0 ||
      Object.values(wellbeingText).some((v) => v.trim().length > 0);
    if (!hasWb) return;

    const timer = window.setTimeout(() => {
      saveWellbeingResponse({
        cycleId: cycle.id,
        userId: currentUser.id,
        scores: wellbeingScores,
        textAnswers: wellbeingText,
        completed: isWellbeingCompleted,
      });
      setLastAutoSavedAt(new Date().toISOString());
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    wellbeingScores,
    wellbeingText,
    isWellbeingCompleted,
    cycle.id,
    currentUser.id,
    isCycleClosed,
    saveWellbeingResponse,
  ]);

  const validateAllBeforeSubmit = () => {
    const errs: Array<{ sectionIdx: number; sectionTitle: string; message: string }> = [];
    if (generalSection) {
      const gqs = (questionsBySection.get(generalSection.id) ?? []).filter((q) => q.required);
      let gMissing = 0;
      for (const q of gqs) {
        if (q.type === 'escala') {
          const val = scaleAnswers[q.id];
          if (val !== 'NA' && typeof val !== 'number') gMissing++;
        } else if (!(textAnswers[q.id] ?? '').trim()) {
          gMissing++;
        }
      }
      if (gMissing > 0) {
        errs.push({
          sectionIdx: -1,
          sectionTitle: generalSection.title,
          message: `Faltan ${gMissing} respuesta(s) obligatoria(s) en Mi BDC.`,
        });
      }
    }

    formSections.forEach((sec, idx) => {
      const displayTitle = formatFormSectionTitle(sec.title, idx + 1);
      const qs = (questionsBySection.get(sec.id) ?? []).filter((q) => q.required);
      let missing = 0;
      for (const q of qs) {
        if (q.dimension === 'Bienestar') {
          if (q.type === 'escala' && typeof wellbeingScores[q.id] !== 'number') missing++;
          if (q.type !== 'escala' && !(wellbeingText[q.id] ?? '').trim()) missing++;
        } else if (q.type === 'escala') {
          const val = scaleAnswers[q.id];
          if (val !== 'NA' && typeof val !== 'number') missing++;
        } else if (!(textAnswers[q.id] ?? '').trim()) {
          missing++;
        }
      }
      if (missing > 0) {
        errs.push({
          sectionIdx: idx,
          sectionTitle: displayTitle,
          message: `Faltan ${missing} respuesta(s) obligatoria(s).`,
        });
      }
      if (sec.id === 'sec_8') {
        const validObjs = proposedObjectives.filter((o) => o.description.trim().length > 0);
        if (validObjs.length < 1) {
          errs.push({
            sectionIdx: idx,
            sectionTitle: displayTitle,
            message: 'Ingresá al menos 1 objetivo principal para el próximo mes (hasta 3).',
          });
        }
      }
    });
    return errs;
  };

  const handleConfirmSubmit = () => {
    const errs = validateAllBeforeSubmit();
    if (errs.length > 0) {
      setValidationErrors(errs);
      return;
    }
    setValidationErrors([]);

    saveWellbeingResponse({
      cycleId: cycle.id,
      userId: currentUser.id,
      scores: wellbeingScores,
      textAnswers: wellbeingText,
      completed: isWellbeingCompleted,
    });

    saveSelfAssessmentDraft({
      cycleId: cycle.id,
      userId: currentUser.id,
      scaleAnswers,
      textAnswers,
      exampleAnswers,
      proposedObjectives,
      wellbeingCompleted: isWellbeingCompleted,
      submit: true,
    });

    setLastAutoSavedAt(new Date().toISOString());
    setSubmitBanner(
      `Autoevaluación enviada (v${template.version}). ${mentor?.name ?? 'Tu líder'} recibió el aviso y tus objetivos propuestos quedaron listos para confirmar en la reunión BDC.`
    );
  };

  const addProposedObjective = () => {
    if (proposedObjectives.length >= 3) return;
    setProposedObjectives((prev) => [
      ...prev,
      {
        id: `pobj_${cycle.id}_${currentUser.id}_${Date.now().toString(36)}`,
        description: '',
        expectedResult: '',
        dueDate: defaultNextMonthDate(cycle.dueDate),
      },
    ]);
  };

  const updateProposedObjective = (
    idx: number,
    patch: Partial<ProposedObjectiveDraft>
  ) => {
    setProposedObjectives((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const removeProposedObjective = (idx: number) => {
    if (proposedObjectives.length <= 1) return;
    setProposedObjectives((prev) => prev.filter((_, i) => i !== idx));
  };

  const renderScaleLegend = (scaleId?: string) => {
    if (!scaleId) return null;
    const scale = scalesById.get(scaleId);
    if (!scale) return null;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
        {scale.options.map((opt) => (
          <div key={opt.value} className="flex sm:flex-col gap-1.5 sm:gap-0.5">
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{opt.value}</span>
            <span className="text-slate-600 leading-snug">{opt.label}</span>
          </div>
        ))}
      </div>
    );
  };

  const renderQuestionBlock = (q: TemplateQuestion) => {
    const isWellbeing = q.dimension === 'Bienestar';
    const scale = q.scaleId ? scalesById.get(q.scaleId) : undefined;

    if (q.type === 'escala') {
      const currentVal = isWellbeing ? wellbeingScores[q.id] : scaleAnswers[q.id];
      return (
        <div key={q.id} className="py-4 space-y-2.5">
          {q.subheadingBefore && (
            <p className="text-xs font-semibold text-slate-700 pb-1">{q.subheadingBefore}</p>
          )}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex-1 pr-2">
              <p className="text-sm text-slate-900 leading-relaxed">
                {q.text}
                {q.required && <span className="text-teal-700 ml-1">*</span>}
              </p>
              {currentVal === 'NA' && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Marcada como «No aplica» (no entra en el promedio de la dimensión).
                </p>
              )}
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5 shrink-0"
              role="radiogroup"
              aria-label={q.text}
            >
              {(scale?.options ?? [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }))).map(
                (opt) => {
                  const selected = currentVal === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isCycleClosed}
                      onClick={() => {
                        if (isWellbeing) {
                          setWellbeingScores((prev) => ({ ...prev, [q.id]: opt.value }));
                        } else {
                          setScaleAnswers((prev) => ({ ...prev, [q.id]: opt.value }));
                        }
                      }}
                      title={`${opt.value} — ${opt.label}`}
                      className={`w-10 h-10 rounded-lg text-sm font-mono font-semibold tabular-nums border transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60 ${
                        selected
                          ? isWellbeing
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.value}
                    </button>
                  );
                }
              )}

              {!isWellbeing && q.allowNotApplicable && (
                <button
                  type="button"
                  disabled={isCycleClosed}
                  onClick={() => setScaleAnswers((prev) => ({ ...prev, [q.id]: 'NA' }))}
                  className={`px-3 h-10 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60 ${
                    currentVal === 'NA'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  No aplica
                </button>
              )}
            </div>
          </div>

          {q.hasExampleField && !isWellbeing && (
            <div className="pt-1">
              <input
                type="text"
                disabled={isCycleClosed}
                value={exampleAnswers[q.id] ?? ''}
                onChange={(e) =>
                  setExampleAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                placeholder={q.exampleLabel ?? 'Incluí un ejemplo concreto (opcional)'}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60"
              />
            </div>
          )}
        </div>
      );
    }

    const textVal = isWellbeing ? wellbeingText[q.id] ?? '' : textAnswers[q.id] ?? '';
    return (
      <div key={q.id} className="py-4 space-y-1.5">
        <label className="block text-sm font-medium text-slate-900 leading-relaxed">
          {q.text}
          {q.required && <span className="text-teal-700 ml-1">*</span>}
          {!q.required && <span className="text-xs font-normal text-slate-400 ml-1.5">(opcional)</span>}
        </label>
        {q.type === 'texto_corto' ? (
          <input
            type="text"
            disabled={isCycleClosed}
            value={textVal}
            onChange={(e) => {
              if (isWellbeing) {
                setWellbeingText((prev) => ({ ...prev, [q.id]: e.target.value }));
              } else {
                setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
              }
            }}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
          />
        ) : (
          <textarea
            rows={3}
            disabled={isCycleClosed}
            value={textVal}
            onChange={(e) => {
              if (isWellbeing) {
                setWellbeingText((prev) => ({ ...prev, [q.id]: e.target.value }));
              } else {
                setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
              }
            }}
            placeholder="Escribí tu respuesta..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
          />
        )}
      </div>
    );
  };

  const clampedStepIndex = Math.min(stepIndex, formSections.length);
  const isSummaryStep = clampedStepIndex === formSections.length;
  const activeSection = !isSummaryStep ? formSections[clampedStepIndex] : undefined;
  const activeSectionQuestions = activeSection
    ? questionsBySection.get(activeSection.id) ?? []
    : [];
  const generalQuestions = generalSection ? questionsBySection.get(generalSection.id) ?? [] : [];

  // Para la Sección 4 agrupamos visualmente por `q.group`
  const section4Groups = useMemo(() => {
    if (activeSection?.id !== 'sec_4') return [];
    const grouped: Array<{ group: string | null; items: TemplateQuestion[] }> = [];
    for (const q of activeSectionQuestions) {
      const g = q.group ?? null;
      const last = grouped[grouped.length - 1];
      if (last && last.group === g) {
        last.items.push(q);
      } else {
        grouped.push({ group: g, items: [q] });
      }
    }
    return grouped;
  }, [activeSection?.id, activeSectionQuestions]);

  // Escala principal de la sección actual (para mostrar la leyenda una sola vez arriba)
  const primarySectionScaleId = useMemo(() => {
    const firstScaleQ = activeSectionQuestions.find((q) => q.type === 'escala' && q.scaleId);
    return firstScaleQ?.scaleId;
  }, [activeSectionQuestions]);

  const cycleSelector = (
    <div className="flex items-center gap-3 shrink-0">
      <label htmlFor="sa-cycle-select" className="text-xs font-medium text-slate-600">
        Período
      </label>
      <select
        id="sa-cycle-select"
        value={cycle.id}
        onChange={(e) => setActiveCycleId(e.target.value)}
        className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
      >
        {db.reviewCycles.map((c) => (
          <option key={c.id} value={c.id}>
            {c.periodLabel} ({c.status === 'abierto' ? 'Abierto' : 'Cerrado'})
          </option>
        ))}
      </select>
    </div>
  );

  // ============================================================================
  // VISTA 1: MI BDC (GENERAL)
  // ============================================================================
  if (mode === 'general') {
    const hasDraftProgress = existingSa?.status === 'borrador' || progressStats.completed > 0;

    return (
      <div className="space-y-6 max-w-4xl">
        {/* Encabezado y selector de período */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
              Wohrx Global Internship Program · {template.title} (~{timeEstimate.min} a {timeEstimate.max} min)
            </p>
            <h1 className="text-2xl font-bold text-[#0f2a5c] mt-1">
              Mi BDC · {cycle.periodLabel}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Líder directo: <span className="font-medium text-slate-900">{mentor?.name ?? 'Sin asignar'}</span>
              {' · '}Plantilla v{template.version}
              {' · '}Cierre: <span className="tabular-nums">{formatShortDate(cycle.dueDate)}</span>
            </p>
          </div>

          {cycleSelector}
        </div>

        {/* Estado de la autoevaluación + feedback del líder + acceso al formulario */}
        <section className="bg-white border border-slate-200 border-l-4 border-l-[#e11d74] rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-[#0f2a5c]">
                  Estado de tu autoevaluación
                </h2>
                {isSubmitted ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Realizada</span>
                  </span>
                ) : hasDraftProgress ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                    <span>En progreso ({progressStats.percent}%)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    <span>Pendiente</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600">
                {isSubmitted
                  ? `Autoevaluación enviada${existingSa?.submittedAt ? ` el ${formatShortDate(existingSa.submittedAt)}` : ''}.`
                  : hasDraftProgress
                    ? `Llevás ${progressStats.completed} de ${progressStats.total} ítems obligatorios completados.`
                    : `Todavía no completaste tu autoevaluación de ${cycle.periodLabel}.`}
              </p>
            </div>

            {onGoToAssessment && (
              <button
                type="button"
                onClick={onGoToAssessment}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors shrink-0"
              >
                <span>
                  {isCycleClosed
                    ? 'Ver autoevaluación'
                    : isSubmitted
                      ? 'Ver o actualizar autoevaluación'
                      : 'Ir a realizar autoevaluación'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Barra de progreso */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>Avance del formulario: {progressStats.percent}%</span>
              <span>{progressStats.completed}/{progressStats.total} ítems obligatorios</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-700 transition-all duration-200"
                style={{ width: `${progressStats.percent}%` }}
              />
            </div>
          </div>

          {/* Estado del feedback del líder (visible cuando la autoevaluación ya fue realizada) */}
          {isSubmitted && (
            <div
              className={`rounded-xl p-4 border space-y-2 ${
                hasLeaderFeedback
                  ? 'bg-teal-50/60 border-teal-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare
                    className={`w-4 h-4 shrink-0 ${
                      hasLeaderFeedback ? 'text-teal-700' : 'text-slate-400'
                    }`}
                  />
                  <p className="text-xs font-semibold text-slate-900">
                    Feedback de tu líder ({mentor?.name ?? 'Sin asignar'})
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                    hasLeaderFeedback
                      ? 'bg-white text-teal-800 border-teal-200'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {hasLeaderFeedback ? 'Feedback recibido' : 'Sin feedback todavía'}
                </span>
              </div>

              {hasLeaderFeedback ? (
                <div className="space-y-1.5 text-sm text-slate-800 leading-relaxed">
                  {existingLeaderReview?.meetingDate && (
                    <p className="text-xs text-slate-600 tabular-nums">
                      Reunión BDC: {formatShortDate(existingLeaderReview.meetingDate)}
                    </p>
                  )}
                  {existingLeaderReview?.generalFeedback?.trim() ? (
                    <p>
                      <span className="font-medium text-slate-900">Devolución: </span>
                      {existingLeaderReview.generalFeedback}
                    </p>
                  ) : null}
                  {existingLeaderReview?.meetingNotes?.trim() ? (
                    <p>
                      <span className="font-medium text-slate-900">Notas y acuerdos: </span>
                      {existingLeaderReview.meetingNotes}
                    </p>
                  ) : null}
                  {!existingLeaderReview?.generalFeedback?.trim() &&
                    !existingLeaderReview?.meetingNotes?.trim() && (
                      <p className="text-xs text-slate-600">
                        Tu líder ya registró la revisión de tu autoevaluación.
                      </p>
                    )}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Tu autoevaluación ya fue enviada. Tu líder todavía no registró feedback para este período.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Proyectos e intereses del mes */}
        {generalQuestions.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#eef4ff] text-[#0b4da2] border border-blue-200/70 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
                    Ideas y proyectos del mes
                  </p>
                  <h2 className="text-base font-bold text-[#0f2a5c] mt-0.5">
                    Intereses e iniciativas
                  </h2>
                </div>
              </div>

              {!isSubmitted && lastAutoSavedAt && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                  <Save className="w-3.5 h-3.5 text-[#0b4da2]" />
                  <span>Autoguardado · {formatTimeOnly(lastAutoSavedAt)}</span>
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {generalQuestions.map((q) => {
                const value = textAnswers[q.id] ?? '';
                const handleAppendTopic = (topic: string) => {
                  if (isCycleClosed) return;
                  setTextAnswers((prev) => {
                    const current = prev[q.id] ?? '';
                    if (current.toLowerCase().includes(topic.toLowerCase())) return prev;
                    const separator = current.trim().length === 0 ? '' : '\n';
                    return {
                      ...prev,
                      [q.id]: `${current}${separator}• ${topic}: `,
                    };
                  });
                };

                return (
                  <div key={q.id} className="space-y-3 pt-1">
                    <label
                      htmlFor={`general-q-${q.id}`}
                      className="block text-sm font-medium text-slate-900 leading-relaxed"
                    >
                      {q.text}
                      {q.required && <span className="text-[#e11d74] ml-1">*</span>}
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500 mr-1">
                        Ideas rápidas:
                      </span>
                      {PROJECT_TOPIC_CHIPS.map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          disabled={isCycleClosed}
                          onClick={() => handleAppendTopic(topic)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[#eef2fa] text-[#0f2a5c] border border-blue-200/70 hover:bg-[#e1e9f8] transition-colors disabled:opacity-50"
                        >
                          <Plus className="w-3 h-3 text-[#0b4da2]" />
                          <span>{topic}</span>
                        </button>
                      ))}
                    </div>

                    {q.type === 'texto_corto' ? (
                      <input
                        id={`general-q-${q.id}`}
                        type="text"
                        disabled={isCycleClosed}
                        value={value}
                        onChange={(e) =>
                          setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Contá qué proyecto o desafío te entusiasmaría sumar..."
                        className="w-full px-3.5 py-2.5 text-sm bg-[#f8faff] border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2] disabled:bg-slate-50"
                      />
                    ) : (
                      <textarea
                        id={`general-q-${q.id}`}
                        rows={4}
                        disabled={isCycleClosed}
                        value={value}
                        onChange={(e) =>
                          setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Contá en qué tipo de proyectos te gustaría participar o qué iniciativa propondrías implementar..."
                        className="w-full px-3.5 py-2.5 text-sm bg-[#f8faff] border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b4da2] disabled:bg-slate-50"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 pt-1 border-t border-slate-100">
              Se guarda automáticamente en tu BDC del período y se conversa con tu líder en la reunión 1:1.
            </p>
          </section>
        )}
      </div>
    );
  }

  // ============================================================================
  // VISTA 2: AUTOEVALUACIÓN (PORTADA CON BOTÓN + FORMULARIO POR SECCIONES)
  // ============================================================================
  if (!formOpen) {
    return (
      <div className="space-y-6 max-w-4xl">
        {/* Banner Wohrx para el formulario */}
        <div className="overflow-hidden rounded-xl border border-slate-200 shadow-xs bg-[#0f2a5c]">
          <img
            src="/assets/aistudio/Banner-formulario-Wohrx_ec2305ad.png"
            alt="Wohrx BDC"
            className="w-full h-24 sm:h-28 object-cover"
          />
        </div>

        {/* Encabezado y selector de período */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
              Wohrx Global Internship Program · {template.title} (~{timeEstimate.min} a {timeEstimate.max} min)
            </p>
            <h1 className="text-2xl font-bold text-[#0f2a5c] mt-1">
              Autoevaluación · {cycle.periodLabel}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Líder directo: <span className="font-medium text-slate-900">{mentor?.name ?? 'Sin asignar'}</span>
              {' · '}Plantilla v{template.version}
              {' · '}Cierre: <span className="tabular-nums">{formatShortDate(cycle.dueDate)}</span>
            </p>
          </div>

          {cycleSelector}
        </div>

        {/* Portada de Autoevaluación con el botón "Realizar autoevaluación" */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0f2a5c]">
                Formulario de autoevaluación mensual
              </h2>
              <p className="text-xs text-slate-600">
                {isCycleClosed
                  ? 'Este período se encuentra cerrado. Podés revisar tus respuestas enviadas.'
                  : isSubmitted
                    ? `Autoevaluación enviada${existingSa?.submittedAt ? ` el ${formatShortDate(existingSa.submittedAt)}` : ''}. Podés revisarla o actualizarla mientras el período siga abierto.`
                    : existingSa?.status === 'borrador' || progressStats.completed > 0
                      ? `Tenés un borrador guardado con ${progressStats.percent}% de avance.`
                      : `Completá las ${formSections.length} secciones de preguntas y enviá tu resumen final.`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenForm?.()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors shrink-0"
            >
              <span>{isCycleClosed ? 'Ver autoevaluación' : 'Realizar autoevaluación'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>Progreso: {progressStats.percent}%</span>
              <span>{progressStats.completed}/{progressStats.total} ítems obligatorios completados</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-700 transition-all duration-200"
                style={{ width: `${progressStats.percent}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {formSections.map((sec, idx) => {
              const complete = isSectionComplete(sec.id);
              const displayTitle = formatFormSectionTitle(sec.title, idx + 1);
              return (
                <div key={sec.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {complete ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span className="text-sm text-slate-800 truncate">{displayTitle}</span>
                  </div>
                  <span className="text-xs text-slate-500 shrink-0">
                    {complete ? 'Completa' : 'Pendiente'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Banner Wohrx para el formulario */}
      <div className="overflow-hidden rounded-xl border border-slate-200 shadow-xs bg-[#0f2a5c]">
        <img
          src="/assets/aistudio/Banner-formulario-Wohrx_ec2305ad.png"
          alt="Wohrx BDC"
          className="w-full h-24 sm:h-28 object-cover"
        />
      </div>

      {/* Encabezado y selector de período */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-3">
            {onCloseForm && (
              <button
                type="button"
                onClick={onCloseForm}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0b4da2] hover:text-[#083c82]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>
            )}
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b4da2]">
              Wohrx Global Internship Program · {template.title} (~{timeEstimate.min} a {timeEstimate.max} min)
            </p>
          </div>
          <h1 className="text-2xl font-bold text-[#0f2a5c] mt-1">
            Autoevaluación BDC · {cycle.periodLabel}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Líder directo: <span className="font-medium text-slate-900">{mentor?.name ?? 'Sin asignar'}</span>
            {' · '}Plantilla v{template.version}
            {' · '}Cierre: <span className="tabular-nums">{formatShortDate(cycle.dueDate)}</span>
          </p>
        </div>

        {cycleSelector}
      </div>

      {/* Barra de progreso + estado de autoguardado */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              Progreso: {progressStats.percent}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {progressStats.completed}/{progressStats.total} ítems obligatorios completados
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            {isSubmitted ? (
              <span className="inline-flex items-center gap-1.5 text-teal-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  Enviada {existingSa?.submittedAt ? `· ${formatShortDate(existingSa.submittedAt)}` : ''}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {lastAutoSavedAt
                    ? `Autoguardado · ${formatTimeOnly(lastAutoSavedAt)}`
                    : 'Autoguardado activo (podés retomar cuando quieras)'}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-700 transition-all duration-200"
            style={{ width: `${progressStats.percent}%` }}
          />
        </div>

        {/* Navegador de las secciones del formulario + Resumen final */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {formSections.map((sec, idx) => {
            const active = clampedStepIndex === idx;
            const complete = isSectionComplete(sec.id);
            const displayOrder = idx + 1;
            const shortName = SECTION_SHORT_LABELS[sec.id] ?? `S${displayOrder}`;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700'
                    : complete
                      ? 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono tabular-nums">{displayOrder}.</span>
                <span>{shortName}</span>
                {complete && !active && <Check className="w-3 h-3 text-teal-700" />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setStepIndex(formSections.length)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
              isSummaryStep
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span>{formSections.length + 1}. Resumen y envío</span>
          </button>
        </div>
      </div>

      {submitBanner && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 text-sm text-teal-900 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{submitBanner}</span>
        </div>
      )}

      {/* SECCIONES DEL FORMULARIO (1 A N) */}
      {!isSummaryStep && activeSection && (
        <div className="space-y-6">
            <section
              className={`rounded-xl p-6 space-y-5 border ${
                activeSection.id === 'sec_3'
                  ? 'bg-slate-50 border-slate-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    {activeSection.id === 'sec_3' && (
                      <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                    )}
                    <h2 className="text-base font-semibold text-slate-900">
                      {formatFormSectionTitle(activeSection.title, clampedStepIndex + 1)}
                    </h2>
                  </div>
                  {activeSection.instructions && (
                    <p className="text-xs text-slate-600 mt-1">{activeSection.instructions}</p>
                  )}
                  {activeSection.privacyNotice && (
                    <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 mt-3 leading-relaxed">
                      {activeSection.privacyNotice}
                    </p>
                  )}
                </div>
                {activeSection.id === 'sec_3' && (
                  <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                )}
              </div>

              {primarySectionScaleId && renderScaleLegend(primarySectionScaleId)}

              {/* Sección 4 agrupada en sus 4 grupos */}
              {activeSection.id === 'sec_4' ? (
                <div className="space-y-6">
                  {section4Groups.map((blk, gIdx) => (
                    <div
                      key={`${blk.group ?? 'open'}_${gIdx}`}
                      className="border border-slate-200 rounded-xl p-4 bg-white"
                    >
                      {blk.group && (
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-teal-800 pb-2 border-b border-slate-100">
                          {blk.group}
                        </h3>
                      )}
                      <div className="divide-y divide-slate-100">
                        {blk.items.map((q) => renderQuestionBlock(q))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : activeSection.id === 'sec_8' ? (
                <div className="space-y-6">
                  {/* Bloque interactivo: 1 a 3 objetivos principales conectados a compromisos */}
                  <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          ¿Cuáles serán tus tres objetivos principales para el próximo mes?{' '}
                          <span className="text-teal-700">*</span>
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Cargá entre 1 y 3 objetivos concretos. Al enviar la autoevaluación pasarán al módulo de compromisos como «Propuesto por colaborador» para confirmarlos o ajustarlos junto a tu líder en la reunión BDC.
                        </p>
                      </div>
                      {!isCycleClosed && proposedObjectives.length < 3 && (
                        <button
                          type="button"
                          onClick={addProposedObjective}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-300 hover:bg-teal-50 rounded-lg whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar objetivo ({proposedObjectives.length}/3)</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {proposedObjectives.map((obj, idx) => (
                        <div
                          key={obj.id}
                          className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 tabular-nums">
                              Objetivo #{idx + 1}
                            </span>
                            {!isCycleClosed && proposedObjectives.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeProposedObjective(idx)}
                                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Quitar</span>
                              </button>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Descripción del objetivo
                            </label>
                            <input
                              type="text"
                              disabled={isCycleClosed}
                              value={obj.description}
                              onChange={(e) =>
                                updateProposedObjective(idx, { description: e.target.value })
                              }
                              placeholder="Ej: Documentar los entregables del proyecto y validar con el equipo"
                              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Resultado esperado (cómo sabremos que se cumplió)
                              </label>
                              <input
                                type="text"
                                disabled={isCycleClosed}
                                value={obj.expectedResult}
                                onChange={(e) =>
                                  updateProposedObjective(idx, { expectedResult: e.target.value })
                                }
                                placeholder="Ej: Documento aprobado y sin pendientes"
                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Fecha estimada
                              </label>
                              <input
                                type="date"
                                disabled={isCycleClosed}
                                value={obj.dueDate}
                                onChange={(e) =>
                                  updateProposedObjective(idx, { dueDate: e.target.value })
                                }
                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Resto de preguntas de Plan */}
                  <div className="divide-y divide-slate-100">
                    {activeSectionQuestions.map((q) => renderQuestionBlock(q))}
                  </div>
                </div>
              ) : (
                <div
                  className={`divide-y ${
                    activeSection.id === 'sec_3'
                      ? 'divide-slate-200 bg-white border border-slate-200 rounded-lg px-4'
                      : 'divide-slate-100'
                  }`}
                >
                  {activeSectionQuestions.map((q) => renderQuestionBlock(q))}
                </div>
              )}
            </section>

          {/* Botones Anterior / Siguiente */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={clampedStepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sección anterior</span>
            </button>

            <span className="text-xs text-slate-500 tabular-nums">
              Sección {clampedStepIndex + 1} de {formSections.length}
            </span>

            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(formSections.length, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              <span>
                {clampedStepIndex === formSections.length - 1
                  ? 'Ir al resumen final'
                  : 'Siguiente sección'}
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* PASO 9: RESUMEN EDITABLE Y CONFIRMACIÓN DE ENVÍO */}
      {isSummaryStep && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Resumen de tu autoevaluación · {cycle.periodLabel}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Revisá tus respuestas antes de confirmar el envío. Podés volver a editar cualquier sección.
              </p>
            </div>

            {/* Promedios de las 5 dimensiones de desempeño */}
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Promedios por dimensión de desempeño (excluye Bienestar, Satisfacción y «No aplica»)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {DIMENSION_ORDER.map((dim) => {
                  const val = liveAverages[dim];
                  return (
                    <div key={dim} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-xs text-slate-600 leading-snug">{DIMENSION_LABELS[dim]}</p>
                      <p className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-1">
                        {typeof val === 'number' ? val.toFixed(1) : '—'}
                        <span className="text-xs font-normal text-slate-400"> / 5</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Revisión rápida por sección con botón Editar */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {formSections.map((sec, idx) => {
                const qs = questionsBySection.get(sec.id) ?? [];
                const complete = isSectionComplete(sec.id);
                const naCount = qs.filter((q) => scaleAnswers[q.id] === 'NA').length;
                const displayTitle = formatFormSectionTitle(sec.title, idx + 1);
                return (
                  <div
                    key={sec.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        {complete ? (
                          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                        <p className="text-sm font-medium text-slate-900">{displayTitle}</p>
                      </div>
                      <p className="text-xs text-slate-500 pl-6">
                        {sec.id === 'sec_3'
                          ? isWellbeingCompleted
                            ? 'Bienestar personal completado (privado: solo vos y tu líder directo).'
                            : 'Faltan respuestas obligatorias en Bienestar personal.'
                          : sec.id === 'sec_8'
                            ? `${proposedObjectives.filter((o) => o.description.trim()).length} objetivo(s) propuesto(s) para el próximo mes + plan de acción.`
                            : `${qs.length} pregunta(s) activa(s)${naCount > 0 ? ` · ${naCount} marcada(s) como «No aplica»` : ''}.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shrink-0 self-start sm:self-center"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar sección</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Objetivos propuestos que pasan a compromisos */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Objetivos propuestos para el próximo mes (se conectan a compromisos)
              </p>
              {proposedObjectives.filter((o) => o.description.trim()).length === 0 ? (
                <p className="text-xs text-amber-700">
                  Todavía no cargaste objetivos en la Sección {formSections.length}.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {proposedObjectives
                    .filter((o) => o.description.trim())
                    .map((o, i) => (
                      <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-2">
                        <span>
                          <span className="font-mono font-semibold text-slate-900">{i + 1}.</span>{' '}
                          {o.description}
                          {o.expectedResult ? ` — ${o.expectedResult}` : ''}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {formatShortDate(o.dueDate)}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            {validationErrors.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-red-800">
                  Completá los puntos pendientes antes de enviar:
                </p>
                <ul className="space-y-1">
                  {validationErrors.map((err, i) => (
                    <li key={i} className="text-xs text-red-700 flex items-center justify-between gap-2">
                      <span>
                        <span className="font-medium">{err.sectionTitle}:</span> {err.message}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (err.sectionIdx < 0) {
                            onGoToGeneral?.();
                          } else {
                            setStepIndex(err.sectionIdx);
                          }
                        }}
                        className="underline font-medium hover:text-red-900 shrink-0"
                      >
                        Ir a sección
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Acuerdos registrados por el líder si ya hubo reunión */}
            {existingLeaderReview &&
              (existingLeaderReview.bdcStatus === 'reunion_realizada' ||
                existingLeaderReview.bdcStatus === 'cerrado') && (
                <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-teal-900">
                    Acuerdos registrados en la reunión BDC ({formatShortDate(existingLeaderReview.meetingDate)})
                  </p>
                  {existingLeaderReview.generalFeedback && (
                    <p className="text-sm text-slate-800 leading-relaxed">
                      <span className="font-medium text-slate-900">Devolución de tu líder: </span>
                      {existingLeaderReview.generalFeedback}
                    </p>
                  )}
                  {existingLeaderReview.meetingNotes && (
                    <p className="text-sm text-slate-800 leading-relaxed">
                      <span className="font-medium text-slate-900">Notas y acuerdos: </span>
                      {existingLeaderReview.meetingNotes}
                    </p>
                  )}
                </div>
              )}

            {/* Acciones finales */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStepIndex(Math.max(0, formSections.length - 1))}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Volver a Sección {formSections.length}</span>
              </button>

              {!isCycleClosed && (
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isSubmitted ? 'Actualizar autoevaluación enviada' : 'Confirmar y enviar autoevaluación'}
                  </span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
