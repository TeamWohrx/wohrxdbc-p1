import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  HeartHandshake,
  ListChecks,
  Lock,
  MessageSquareText,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import {
  FormSectionConfig,
  QuestionDimension,
  QuestionFrequency,
  QuestionType,
  QuestionVisibility,
  ScaleDefinition,
  TemplateQuestion,
} from '../types/bdc';
import {
  ALL_FREQUENCIES,
  ALL_QUESTION_DIMENSIONS,
  ALL_QUESTION_TYPES,
  ALL_VISIBILITIES,
  CsvImportValidationResult,
  SATISFACTION_GROUPS,
  estimateTemplateMinutes,
  parseAndValidateTemplateCsv,
  serializeTemplateToCsv,
} from '../utils/templateCatalog';

type PanelSubTab = 'questions' | 'scales' | 'csv' | 'preview';
type QuestionPresetId =
  | 'performance_scale'
  | 'satisfaction_scale'
  | 'wellbeing_scale'
  | 'open_reflection'
  | 'short_task';

const PERFORMANCE_DIMENSIONS: QuestionDimension[] = [
  'Resultados y calidad',
  'Responsabilidad y autonomía',
  'Colaboración y comunicación',
  'Proactividad y aprendizaje',
  'Valores y cultura',
];

const QUESTION_TYPE_META: Record<
  QuestionType,
  { label: string; shortLabel: string; hint: string }
> = {
  escala: {
    label: 'Calificación con escala (1 a 5)',
    shortLabel: 'Escala 1–5',
    hint: 'El colaborador elige un nivel del 1 al 5 (desempeño, satisfacción o bienestar).',
  },
  texto_largo: {
    label: 'Consigna abierta / reflexión',
    shortLabel: 'Reflexión abierta',
    hint: 'Cuadro amplio para reflexiones, aprendizaje, ideas de proyectos o acuerdos.',
  },
  texto_corto: {
    label: 'Campo breve / tarea puntual',
    shortLabel: 'Campo breve / tarea',
    hint: 'Una línea para definir un entregable, proyecto o tarea puntual.',
  },
};

const VISIBILITY_LABELS: Record<QuestionVisibility, string> = {
  'persona+líder': 'Colaborador + Líder directo (confidencial)',
  'persona+líder, RR. HH. solo ve completado/no':
    'Privado (Colaborador + Líder; RR. HH. solo ve si completó)',
  'persona+líder, agregable a RR. HH. (mínimo 3 personas)':
    'Colaborador + Líder + RR. HH. agregado (mín. 3 personas)',
};

const FREQUENCY_LABELS: Record<QuestionFrequency, string> = {
  mensual: 'Mensual (cada período)',
  trimestral: 'Trimestral',
};

const QUESTION_PRESETS: Array<{
  id: QuestionPresetId;
  title: string;
  subtitle: string;
  badge: string;
  Icon: React.ElementType;
  defaultSectionId: string;
}> = [
  {
    id: 'performance_scale',
    title: 'Desempeño (Escala 1–5)',
    subtitle: 'Suma al promedio de la dimensión elegida.',
    badge: 'Impacta desempeño',
    Icon: ListChecks,
    defaultSectionId: 'sec_5',
  },
  {
    id: 'satisfaction_scale',
    title: 'Satisfacción / clima (Escala 1–5)',
    subtitle: 'Visible para RR. HH. solo en promedios agregados.',
    badge: 'Clima agregado',
    Icon: Sparkles,
    defaultSectionId: 'sec_4',
  },
  {
    id: 'wellbeing_scale',
    title: 'Bienestar privado (Escala 1–5)',
    subtitle: 'Check-in personal. RR. HH. solo ve si se completó.',
    badge: 'Privado',
    Icon: HeartHandshake,
    defaultSectionId: 'sec_3',
  },
  {
    id: 'open_reflection',
    title: 'Reflexión abierta (Texto amplio)',
    subtitle: 'Para preguntas de logros, aprendizajes o proyectos.',
    badge: 'Narrativa',
    Icon: MessageSquareText,
    defaultSectionId: 'sec_2',
  },
  {
    id: 'short_task',
    title: 'Tarea o campo breve (1 línea)',
    subtitle: 'Para entregables puntuales o consignas cortas.',
    badge: 'Tarea puntual',
    Icon: FileSpreadsheet,
    defaultSectionId: 'sec_8',
  },
];

export const TemplateAdminPanel: React.FC = () => {
  const { db, createFormTemplateVersion, updateScale } = useBdc();

  const activeTpl = useMemo(
    () =>
      db.formTemplates.find((t) => t.active && t.type === 'autoevaluacion') ??
      db.formTemplates[db.formTemplates.length - 1],
    [db.formTemplates]
  );

  const [subTab, setSubTab] = useState<PanelSubTab>('questions');
  const [draftTitle, setDraftTitle] = useState(activeTpl.title);
  const [draftSections, setDraftSections] = useState<FormSectionConfig[]>(() =>
    JSON.parse(JSON.stringify(activeTpl.sections))
  );
  const [draftQuestions, setDraftQuestions] = useState<TemplateQuestion[]>(() =>
    JSON.parse(JSON.stringify(activeTpl.questions))
  );
  const [sectionFilter, setSectionFilter] = useState<string>('sec_1');
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState<string>('');
  const [draftError, setDraftError] = useState<string>('');
  const [publishFeedback, setPublishFeedback] = useState('');

  // Creador intuitivo de nueva pregunta / consigna
  const [showNewQuestionForm, setShowNewQuestionForm] = useState(false);
  const [newPreset, setNewPreset] = useState<QuestionPresetId>('performance_scale');
  const [newSectionId, setNewSectionId] = useState<string>('sec_5');
  const [newDimension, setNewDimension] = useState<QuestionDimension>('Resultados y calidad');
  const [newGroup, setNewGroup] = useState<string>(SATISFACTION_GROUPS[0]);
  const [newText, setNewText] = useState<string>('');
  const [newRequired, setNewRequired] = useState<boolean>(true);
  const [newAllowNa, setNewAllowNa] = useState<boolean>(false);

  // Catálogo de escalas y criterios de valoración
  const [editingScaleId, setEditingScaleId] = useState<string>(db.scales[0]?.id ?? 'E_ACUERDO');
  const [scaleDraft, setScaleDraft] = useState<ScaleDefinition | null>(() =>
    db.scales[0] ? JSON.parse(JSON.stringify(db.scales[0])) : null
  );
  const [isCreatingScale, setIsCreatingScale] = useState(false);
  const [scaleFeedback, setScaleFeedback] = useState('');
  const [scaleError, setScaleError] = useState('');

  // Importar CSV
  const [csvInput, setCsvInput] = useState('');
  const [csvValidation, setCsvValidation] = useState<CsvImportValidationResult | null>(null);

  useEffect(() => {
    setDraftTitle(`BDC mensual v1.${activeTpl.versionNumber}`);
    setDraftSections(JSON.parse(JSON.stringify(activeTpl.sections)));
    setDraftQuestions(JSON.parse(JSON.stringify(activeTpl.questions)));
    setConfirmDeleteId(null);
  }, [activeTpl.id]);

  useEffect(() => {
    if (isCreatingScale) return;
    const found = db.scales.find((s) => s.id === editingScaleId);
    if (found) setScaleDraft(JSON.parse(JSON.stringify(found)));
  }, [editingScaleId, db.scales, isCreatingScale]);

  const orderedSections = useMemo(
    () => [...draftSections].sort((a, b) => a.order - b.order),
    [draftSections]
  );

  const selectedSectionObj = useMemo(
    () => orderedSections.find((s) => s.id === sectionFilter) ?? null,
    [orderedSections, sectionFilter]
  );

  const updateSectionMeta = (sectionId: string, patch: Partial<FormSectionConfig>) => {
    setDraftSections((prev) =>
      prev.map((sec) => (sec.id === sectionId ? { ...sec, ...patch } : sec))
    );
  };

  const sectionTitleById = useMemo(
    () => new Map(orderedSections.map((s) => [s.id, s.title])),
    [orderedSections]
  );

  const estimate = useMemo(() => estimateTemplateMinutes(draftQuestions), [draftQuestions]);

  const filteredQuestions = useMemo(() => {
    const list =
      sectionFilter === 'all'
        ? draftQuestions
        : draftQuestions.filter((q) => q.sectionId === sectionFilter);
    const secOrder = new Map(orderedSections.map((s) => [s.id, s.order]));
    return [...list].sort((a, b) => {
      const sa = secOrder.get(a.sectionId) ?? 99;
      const sb = secOrder.get(b.sectionId) ?? 99;
      return sa !== sb ? sa - sb : a.order - b.order;
    });
  }, [draftQuestions, sectionFilter, orderedSections]);

  const nextVersionLabel = `1.${activeTpl.versionNumber}`;

  const updateQuestion = (id: string, patch: Partial<TemplateQuestion>) => {
    setDraftError('');
    const current = draftQuestions.find((q) => q.id === id);
    if (!current) return;

    const movingSection =
      typeof patch.sectionId === 'string' && patch.sectionId !== current.sectionId;
    const targetSectionId = patch.sectionId ?? current.sectionId;

    setDraftQuestions((prev) => {
      const targetMaxOrder = prev
        .filter((item) => item.sectionId === targetSectionId && item.id !== id)
        .reduce((max, item) => Math.max(max, item.order), 0);

      const updated = prev.map((q) => {
        if (q.id !== id) return q;
        const merged: TemplateQuestion = {
          ...q,
          ...patch,
          order: movingSection ? targetMaxOrder + 1 : patch.order ?? q.order,
        };
        if (
          merged.dimension === 'Bienestar' ||
          merged.dimension === 'Satisfacción' ||
          merged.dimension === 'Narrativa' ||
          merged.dimension === 'Plan' ||
          merged.type !== 'escala'
        ) {
          merged.countsForPerformance = false;
        }
        if (merged.type !== 'escala') {
          merged.scaleId = undefined;
        } else if (!merged.scaleId) {
          merged.scaleId = db.scales[0]?.id ?? 'E_ACUERDO';
        }
        return merged;
      });

      if (!movingSection) return updated;

      // Reordenar prolijamente la sección de origen
      const oldSiblings = updated
        .filter((x) => x.sectionId === current.sectionId)
        .sort((a, b) => a.order - b.order);
      const oldOrderMap = new Map(oldSiblings.map((item, idx) => [item.id, idx + 1]));
      return updated.map((item) =>
        oldOrderMap.has(item.id) ? { ...item, order: oldOrderMap.get(item.id)! } : item
      );
    });

    if (movingSection) {
      if (sectionFilter !== 'all') {
        setSectionFilter(targetSectionId);
      }
      setExpandedQuestionId(id);
      const destName = sectionTitleById.get(targetSectionId) ?? targetSectionId;
      setDraftNotice(
        `Pregunta movida a «${destName}» sin perder tus cambios. Recordá publicar la versión al finalizar.`
      );
    }
  };

  const deleteQuestion = (id: string) => {
    setDraftError('');
    setDraftNotice('');
    if (draftQuestions.length <= 1) {
      setDraftError('La plantilla debe conservar al menos una pregunta activa o inactiva.');
      setConfirmDeleteId(null);
      return;
    }

    const target = draftQuestions.find((q) => q.id === id);
    setDraftQuestions((prev) => {
      const remaining = prev.filter((q) => q.id !== id);
      if (!target) return remaining;
      const siblings = remaining
        .filter((x) => x.sectionId === target.sectionId)
        .sort((a, b) => a.order - b.order);
      const orderMap = new Map(siblings.map((item, idx) => [item.id, idx + 1]));
      return remaining.map((item) =>
        orderMap.has(item.id) ? { ...item, order: orderMap.get(item.id)! } : item
      );
    });

    if (expandedQuestionId === id) {
      setExpandedQuestionId(null);
    }
    setConfirmDeleteId(null);
    setDraftNotice(
      'Pregunta eliminada del borrador. Publicá una nueva versión para aplicar el cambio en próximos ciclos.'
    );
  };

  const moveQuestionInSection = (q: TemplateQuestion, dir: -1 | 1) => {
    const siblings = draftQuestions
      .filter((x) => x.sectionId === q.sectionId)
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex((x) => x.id === q.id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;
    const swapped = [...siblings];
    const tmp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    const newOrders = new Map(swapped.map((item, i) => [item.id, i + 1]));
    setDraftQuestions((prev) =>
      prev.map((item) =>
        newOrders.has(item.id) ? { ...item, order: newOrders.get(item.id)! } : item
      )
    );
  };

  const openCreatorWithDefaults = () => {
    const nextOpen = !showNewQuestionForm;
    setShowNewQuestionForm(nextOpen);
    if (nextOpen) {
      setDraftError('');
      const initialSection = sectionFilter === 'all' ? 'sec_5' : sectionFilter;
      setNewSectionId(initialSection);
      if (initialSection === 'sec_3') {
        setNewPreset('wellbeing_scale');
      } else if (initialSection === 'sec_4') {
        setNewPreset('satisfaction_scale');
      } else if (initialSection === 'sec_1' || initialSection === 'sec_2') {
        setNewPreset('open_reflection');
      } else if (initialSection === 'sec_8') {
        setNewPreset('short_task');
      } else {
        setNewPreset('performance_scale');
      }
      setNewText('');
    }
  };

  const handleSelectPreset = (presetId: QuestionPresetId) => {
    setNewPreset(presetId);
    const presetMeta = QUESTION_PRESETS.find((p) => p.id === presetId);
    if (presetMeta && sectionFilter === 'all') {
      setNewSectionId(presetMeta.defaultSectionId);
    }
    if (presetId === 'satisfaction_scale') {
      setNewSectionId('sec_4');
      setNewAllowNa(false);
    } else if (presetId === 'wellbeing_scale') {
      setNewSectionId('sec_3');
      setNewAllowNa(false);
    } else if (presetId === 'performance_scale') {
      if (newSectionId === 'sec_3' || newSectionId === 'sec_4') {
        setNewSectionId('sec_5');
      }
    }
  };

  const handleCreateQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    setDraftError('');
    const trimmed = newText.trim();
    if (!trimmed) {
      setDraftError('Escribí el enunciado de la pregunta o consigna antes de agregarla.');
      return;
    }

    const secQuestions = draftQuestions.filter((q) => q.sectionId === newSectionId);
    const nextOrder = secQuestions.reduce((acc, q) => Math.max(acc, q.order), 0) + 1;
    const newId = `q_custom_${Date.now().toString(36).slice(-5)}`;

    let created: TemplateQuestion;
    if (newPreset === 'performance_scale') {
      created = {
        id: newId,
        sectionId: newSectionId,
        order: nextOrder,
        text: trimmed,
        type: 'escala',
        scaleId: 'E_RESULTADOS',
        dimension: newDimension,
        countsForPerformance: true,
        required: newRequired,
        allowNotApplicable: newAllowNa,
        visibility: 'persona+líder',
        frequency: 'mensual',
        active: true,
      };
    } else if (newPreset === 'satisfaction_scale') {
      created = {
        id: newId,
        sectionId: newSectionId,
        order: nextOrder,
        group: newGroup,
        text: trimmed,
        type: 'escala',
        scaleId: 'E_ACUERDO',
        dimension: 'Satisfacción',
        countsForPerformance: false,
        required: newRequired,
        allowNotApplicable: false,
        visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
        frequency: 'mensual',
        active: true,
      };
    } else if (newPreset === 'wellbeing_scale') {
      created = {
        id: newId,
        sectionId: newSectionId,
        order: nextOrder,
        text: trimmed,
        type: 'escala',
        scaleId: 'E_BIENESTAR',
        dimension: 'Bienestar',
        countsForPerformance: false,
        required: newRequired,
        allowNotApplicable: false,
        visibility: 'persona+líder, RR. HH. solo ve completado/no',
        frequency: 'mensual',
        active: true,
      };
    } else if (newPreset === 'short_task') {
      created = {
        id: newId,
        sectionId: newSectionId,
        order: nextOrder,
        text: trimmed,
        type: 'texto_corto',
        dimension: newSectionId === 'sec_8' ? 'Plan' : 'Narrativa',
        countsForPerformance: false,
        required: newRequired,
        allowNotApplicable: false,
        visibility: 'persona+líder',
        frequency: 'mensual',
        active: true,
      };
    } else {
      created = {
        id: newId,
        sectionId: newSectionId,
        order: nextOrder,
        text: trimmed,
        type: 'texto_largo',
        dimension: newSectionId === 'sec_8' ? 'Plan' : 'Narrativa',
        countsForPerformance: false,
        required: newRequired,
        allowNotApplicable: false,
        visibility:
          newSectionId === 'sec_3'
            ? 'persona+líder, RR. HH. solo ve completado/no'
            : 'persona+líder',
        frequency: 'mensual',
        active: true,
      };
    }

    setDraftQuestions((prev) => [...prev, created]);
    if (sectionFilter !== 'all') {
      setSectionFilter(newSectionId);
    }
    setExpandedQuestionId(newId);
    setShowNewQuestionForm(false);
    setNewText('');
    setDraftNotice(
      `Se agregó la nueva consigna en «${sectionTitleById.get(newSectionId) ?? newSectionId}». Publicá una nueva versión cuando quieras activarla.`
    );
  };

  const handlePublishVersion = () => {
    setDraftError('');
    if (draftQuestions.length === 0) {
      setDraftError('No se puede publicar una plantilla vacía.');
      return;
    }
    const created = createFormTemplateVersion({
      title: draftTitle,
      sections: draftSections,
      questions: draftQuestions,
      changeSummary: 'Edición de secciones y preguntas desde configuración.',
    });
    setDraftNotice('');
    setPublishFeedback(
      `Se publicó la versión v${created.version} (${created.title}). Los períodos históricos conservan intacta su versión congelada.`
    );
  };

  const handleExportCsv = () => {
    const csv = serializeTemplateToCsv({
      ...activeTpl,
      sections: draftSections,
      questions: draftQuestions,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Wohrx_BDC_Plantilla_v${activeTpl.version}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setCsvInput(content);
      setCsvValidation(parseAndValidateTemplateCsv(content, db.scales, draftSections));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleValidateCsv = () => {
    setCsvValidation(parseAndValidateTemplateCsv(csvInput, db.scales, draftSections));
  };

  const handleApplyCsvImport = () => {
    if (!csvValidation || !csvValidation.ok) return;
    const created = createFormTemplateVersion({
      title: `BDC mensual v${nextVersionLabel} (Importada CSV)`,
      sections: draftSections,
      questions: csvValidation.questions,
      changeSummary: `Importación CSV (${csvValidation.questions.length} preguntas).`,
    });
    setPublishFeedback(
      `Importación CSV aplicada: se publicó la versión v${created.version} y quedó registrada en auditoría.`
    );
    setCsvValidation(null);
    setSubTab('questions');
  };

  const startCreateNewScale = () => {
    const newId = `E_CRITERIO_${Date.now().toString(36).slice(-4).toUpperCase()}`;
    setScaleError('');
    setScaleFeedback('');
    setIsCreatingScale(true);
    setEditingScaleId(newId);
    setScaleDraft({
      id: newId,
      name: 'Nuevo criterio de valoración',
      description: 'Criterio configurado por RR. HH. (niveles 1 a 5).',
      options: [
        { value: 1, label: 'Inicial / Muy por debajo de lo esperado' },
        { value: 2, label: 'En desarrollo' },
        { value: 3, label: 'Cumple lo esperado' },
        { value: 4, label: 'Supera lo esperado' },
        { value: 5, label: 'Referente / Sobresaliente' },
      ],
    });
  };

  const handleSaveScale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scaleDraft) return;
    setScaleError('');
    const cleanId = scaleDraft.id.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    const cleanName = scaleDraft.name.trim();
    if (!cleanId || !cleanName) {
      setScaleError('Completá el código identificador y el nombre del criterio.');
      return;
    }
    if (scaleDraft.options.some((o) => !o.label.trim())) {
      setScaleError('Todos los niveles (1 a 5) deben tener una descripción.');
      return;
    }
    const cleanScale: ScaleDefinition = {
      ...scaleDraft,
      id: cleanId,
      name: cleanName,
      description: scaleDraft.description?.trim() ?? '',
      options: scaleDraft.options.map((o) => ({ ...o, label: o.label.trim() })),
    };
    updateScale(cleanScale);
    setIsCreatingScale(false);
    setEditingScaleId(cleanScale.id);
    setScaleFeedback(
      `Criterio / escala ${cleanScale.id} guardado y registrado en auditoría.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de plantilla + historial de versiones */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#002863]">
              Plantilla BDC activa: {activeTpl.title} (v{activeTpl.version})
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Editá, reordená, mové entre secciones o eliminá preguntas del borrador. Al publicar se crea la versión{' '}
              <span className="font-mono font-semibold text-[#002863]">v{nextVersionLabel}</span> sin alterar ciclos anteriores.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 shrink-0 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#003f9b] shrink-0" />
            <span>
              {estimate.activeCount} preguntas activas · ~{estimate.min} a {estimate.max} min
            </span>
          </div>
        </div>

        {/* Versiones publicadas y ciclos congelados */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium">Versiones:</span>
          {db.formTemplates.map((tpl) => {
            const linkedCycles = db.reviewCycles.filter((c) => c.formTemplateId === tpl.id);
            return (
              <span
                key={tpl.id}
                className={`px-2.5 py-1 rounded-md border tabular-nums ${
                  tpl.active
                    ? 'bg-blue-50 border-blue-200 text-[#002863] font-medium'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                v{tpl.version} {tpl.active ? '(Activa)' : '(Histórica)'}
                {linkedCycles.length > 0
                  ? ` · Usada en ${linkedCycles.map((c) => c.shortLabel).join(', ')}`
                  : ''}
              </span>
            );
          })}
        </div>

        {/* Sub-navegación */}
        <div className="flex flex-wrap gap-1.5 pt-2">
          {[
            { id: 'questions', label: 'Preguntas y secciones', Icon: FileSpreadsheet },
            { id: 'scales', label: `Escalas y criterios de valoración (${db.scales.length})`, Icon: Sliders },
            { id: 'csv', label: 'Importar / Exportar CSV', Icon: Upload },
            { id: 'preview', label: 'Vista previa colaborador', Icon: Eye },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id as PanelSubTab);
                setPublishFeedback('');
                setScaleFeedback('');
              }}
              className={`no-gradient-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                subTab === id
                  ? 'bg-[#002863] text-white border-[#002863]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {publishFeedback && (
        <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl px-4 py-3 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{publishFeedback}</span>
        </div>
      )}

      {draftNotice && (
        <div className="flex items-start justify-between gap-3 bg-blue-50 border border-blue-200 text-[#002863] rounded-xl px-4 py-3 text-xs">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#003f9b] shrink-0 mt-0.5" />
            <span>{draftNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDraftNotice('')}
            className="text-[#003f9b] hover:underline shrink-0 font-medium"
          >
            Ocultar
          </button>
        </div>
      )}

      {draftError && (
        <div
          role="alert"
          className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{draftError}</span>
        </div>
      )}

      {/* SUB-TAB 1: PREGUNTAS POR SECCIÓN */}
      {subTab === 'questions' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título al publicar nueva versión (v{nextVersionLabel})
              </label>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sección mostrada
              </label>
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">Todas las secciones ({draftQuestions.length})</option>
                {orderedSections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title} ({draftQuestions.filter((q) => q.sectionId === sec.id).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={openCreatorWithDefaults}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showNewQuestionForm ? 'Cerrar asistente' : 'Nueva pregunta / tarea'}</span>
              </button>
            </div>
          </div>

          {selectedSectionObj && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Nombre de esta sección en el borrador
                </label>
                <input
                  type="text"
                  value={selectedSectionObj.title}
                  onChange={(e) =>
                    updateSectionMeta(selectedSectionObj.id, { title: e.target.value })
                  }
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Consigna o guía introductoria de la sección (opcional)
                </label>
                <input
                  type="text"
                  value={selectedSectionObj.instructions ?? ''}
                  onChange={(e) =>
                    updateSectionMeta(selectedSectionObj.id, {
                      instructions: e.target.value || undefined,
                    })
                  }
                  placeholder="Indicaciones visibles para el colaborador en esta sección..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          )}

          {/* Asistente intuitivo para crear pregunta, encuesta o tarea */}
          {showNewQuestionForm && (
            <form
              onSubmit={handleCreateQuestion}
              className="border border-blue-200 bg-blue-50/40 rounded-xl p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold text-[#002863]">
                  ¿Qué tipo de consigna querés sumar?
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Elegí una categoría según su propósito: el sistema configura automáticamente escala, visibilidad y si impacta en desempeño.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {QUESTION_PRESETS.map(({ id, title, subtitle, badge, Icon }) => {
                  const selected = newPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectPreset(id)}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                        selected
                          ? 'bg-white border-[#003f9b] ring-2 ring-blue-100 shadow-xs'
                          : 'bg-white/80 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <Icon
                            className={`w-4 h-4 ${
                              selected ? 'text-[#003f9b]' : 'text-slate-500'
                            }`}
                          />
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                              selected
                                ? 'bg-blue-50 text-[#003f9b]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {badge}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {title}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-snug">{subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <div className="md:col-span-6">
                  <label className="block font-medium text-slate-700 mb-1">
                    Sección donde aparecerá
                  </label>
                  <select
                    value={newSectionId}
                    onChange={(e) => setNewSectionId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    {orderedSections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                {newPreset === 'performance_scale' && (
                  <div className="md:col-span-6">
                    <label className="block font-medium text-slate-700 mb-1">
                      Dimensión de desempeño
                    </label>
                    <select
                      value={newDimension}
                      onChange={(e) => setNewDimension(e.target.value as QuestionDimension)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      {PERFORMANCE_DIMENSIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {newPreset === 'satisfaction_scale' && (
                  <div className="md:col-span-6">
                    <label className="block font-medium text-slate-700 mb-1">
                      Grupo de satisfacción (para promedios RR. HH.)
                    </label>
                    <select
                      value={newGroup}
                      onChange={(e) => setNewGroup(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900"
                    >
                      {SATISFACTION_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="md:col-span-12">
                  <label className="block font-medium text-slate-700 mb-1">
                    Enunciado de la pregunta, encuesta o tarea
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={newText}
                    onChange={(e) => setNewText(e.target.value)}
                    placeholder={
                      newPreset === 'short_task'
                        ? 'Ej. Definí un entregable concreto o iniciativa que quieras completar este mes.'
                        : newPreset === 'open_reflection'
                          ? 'Ej. ¿Qué aprendizaje clave te llevás del proyecto actual?'
                          : 'Escribí la afirmación o pregunta que responderá el colaborador...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>

                <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-slate-700">
                      <input
                        type="checkbox"
                        checked={newRequired}
                        onChange={(e) => setNewRequired(e.target.checked)}
                      />
                      <span>Respuesta obligatoria</span>
                    </label>
                    {newPreset === 'performance_scale' && (
                      <label className="inline-flex items-center gap-1.5 text-slate-700">
                        <input
                          type="checkbox"
                          checked={newAllowNa}
                          onChange={(e) => setNewAllowNa(e.target.checked)}
                        />
                        <span>Permitir «No aplica»</span>
                      </label>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewQuestionForm(false)}
                      className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
                    >
                      Agregar al borrador
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* Listado de preguntas editables */}
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
            {filteredQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay preguntas en esta sección todavía. Usá «Nueva pregunta / tarea» para agregar una.
              </div>
            ) : (
              filteredQuestions.map((q) => {
                const isExpanded = expandedQuestionId === q.id;
                const isConfirmingDelete = confirmDeleteId === q.id;
                const lockPerformanceOff =
                  q.dimension === 'Bienestar' ||
                  q.dimension === 'Satisfacción' ||
                  q.dimension === 'Narrativa' ||
                  q.dimension === 'Plan' ||
                  q.type !== 'escala';
                const typeInfo = QUESTION_TYPE_META[q.type];
                const scaleObj = q.scaleId ? db.scales.find((s) => s.id === q.scaleId) : undefined;

                return (
                  <div
                    key={q.id}
                    className={`p-4 space-y-3 transition-colors ${
                      q.active ? 'bg-white' : 'bg-slate-50/80 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#002863] bg-slate-100 px-1.5 py-0.5 rounded">
                            {q.sectionId.replace('sec_', 'S')}.{q.order}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#003f9b] font-medium">
                            {typeInfo.shortLabel}
                          </span>
                          <span className="font-medium text-slate-700">{q.dimension}</span>
                          {scaleObj && (
                            <span className="text-slate-500">· {scaleObj.name}</span>
                          )}
                          {q.countsForPerformance ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-medium">
                              Cuenta p/ desempeño
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              No suma a desempeño
                            </span>
                          )}
                          {q.allowNotApplicable && <span>· Permite «No aplica»</span>}
                          {!q.active && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                              Inactiva
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-900 leading-snug">{q.text}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveQuestionInSection(q, -1)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md"
                          title="Subir orden"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQuestionInSection(q, 1)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md"
                          title="Bajar orden"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQuestion(q.id, { active: !q.active })}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                            q.active
                              ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              : 'bg-blue-50 text-[#003f9b] border-blue-200'
                          }`}
                        >
                          {q.active ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setExpandedQuestionId(isExpanded ? null : q.id);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#003f9b] bg-blue-50 hover:bg-blue-100 rounded-md"
                        >
                          {isExpanded ? 'Cerrar' : 'Editar'}
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-md px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => deleteQuestion(q.id)}
                              className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                            >
                              Confirmar borrado
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-0.5 text-[11px] text-slate-600 hover:text-slate-900"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(q.id)}
                            disabled={draftQuestions.length <= 1}
                            title="Eliminar pregunta del borrador"
                            className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 border border-slate-200 rounded-md disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                        <div className="md:col-span-12">
                          <label className="block font-medium text-slate-600 mb-1">
                            Texto de la pregunta o consigna
                          </label>
                          <textarea
                            rows={2}
                            value={q.text}
                            onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label className="block font-medium text-slate-600 mb-1">
                            Sección (mover conserva el texto)
                          </label>
                          <select
                            value={q.sectionId}
                            onChange={(e) => updateQuestion(q.id, { sectionId: e.target.value })}
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {orderedSections.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block font-medium text-slate-600 mb-1">
                            Formato de respuesta
                          </label>
                          <select
                            value={q.type}
                            onChange={(e) =>
                              updateQuestion(q.id, { type: e.target.value as QuestionType })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {ALL_QUESTION_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {QUESTION_TYPE_META[t].label}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-slate-400 mt-1">{typeInfo.hint}</p>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block font-medium text-slate-600 mb-1">
                            Dimensión / categoría
                          </label>
                          <select
                            value={q.dimension}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                dimension: e.target.value as QuestionDimension,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {ALL_QUESTION_DIMENSIONS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-4">
                          <label className="block font-medium text-slate-600 mb-1">
                            Escala de puntuación
                          </label>
                          <select
                            disabled={q.type !== 'escala'}
                            value={q.scaleId ?? ''}
                            onChange={(e) => updateQuestion(q.id, { scaleId: e.target.value })}
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white disabled:bg-slate-100"
                          >
                            <option value="">(Solo para formato escala)</option>
                            {db.scales.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.id})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-5">
                          <label className="block font-medium text-slate-600 mb-1">
                            Quién puede ver esta respuesta
                          </label>
                          <select
                            value={q.visibility}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                visibility: e.target.value as QuestionVisibility,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {ALL_VISIBILITIES.map((v) => (
                              <option key={v} value={v}>
                                {VISIBILITY_LABELS[v]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-3">
                          <label className="block font-medium text-slate-600 mb-1">
                            Frecuencia
                          </label>
                          <select
                            value={q.frequency}
                            onChange={(e) =>
                              updateQuestion(q.id, {
                                frequency: e.target.value as QuestionFrequency,
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {ALL_FREQUENCIES.map((f) => (
                              <option key={f} value={f}>
                                {FREQUENCY_LABELS[f]}
                              </option>
                            ))}
                          </select>
                        </div>

                        {q.dimension === 'Satisfacción' && (
                          <div className="md:col-span-6">
                            <label className="block font-medium text-slate-600 mb-1">
                              Grupo de satisfacción (para promedios agregados)
                            </label>
                            <select
                              value={q.group ?? SATISFACTION_GROUPS[0]}
                              onChange={(e) =>
                                updateQuestion(q.id, { group: e.target.value || undefined })
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                            >
                              {SATISFACTION_GROUPS.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="md:col-span-12 flex flex-wrap gap-5 pt-1">
                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <input
                              type="checkbox"
                              disabled={lockPerformanceOff}
                              checked={q.countsForPerformance}
                              onChange={(e) =>
                                updateQuestion(q.id, { countsForPerformance: e.target.checked })
                              }
                            />
                            <span>
                              Cuenta para promedio de desempeño{' '}
                              {lockPerformanceOff ? '(desactivado para esta categoría/formato)' : ''}
                            </span>
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <input
                              type="checkbox"
                              checked={q.required}
                              onChange={(e) => updateQuestion(q.id, { required: e.target.checked })}
                            />
                            <span>Obligatoria</span>
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <input
                              type="checkbox"
                              checked={q.allowNotApplicable}
                              onChange={(e) =>
                                updateQuestion(q.id, { allowNotApplicable: e.target.checked })
                              }
                            />
                            <span>Permite «No aplica»</span>
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <input
                              type="checkbox"
                              checked={Boolean(q.hasExampleField)}
                              onChange={(e) =>
                                updateQuestion(q.id, { hasExampleField: e.target.checked })
                              }
                            />
                            <span>Incluir campo opcional de ejemplo concreto</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <p className="text-xs text-slate-500">
              Al publicar se crea la nueva versión (v{nextVersionLabel}) y queda registrada en auditoría.
            </p>
            <button
              type="button"
              onClick={handlePublishVersion}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg whitespace-nowrap"
            >
              Publicar nueva versión (v{nextVersionLabel})
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ESCALAS Y CRITERIOS DE VALORACIÓN */}
      {subTab === 'scales' && scaleDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={startCreateNewScale}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-xl"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva escala / criterio</span>
            </button>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {db.scales.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setIsCreatingScale(false);
                    setEditingScaleId(sc.id);
                    setScaleFeedback('');
                    setScaleError('');
                  }}
                  className={`w-full px-4 py-3.5 text-left transition-colors ${
                    !isCreatingScale && sc.id === editingScaleId
                      ? 'bg-blue-50/80'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-mono font-semibold text-[#003f9b]">{sc.id}</p>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{sc.name}</p>
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveScale}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#002863]">
                {isCreatingScale ? (
                  <>Crear nueva escala / criterio de valoración</>
                ) : (
                  <>
                    Editar criterio{' '}
                    <span className="font-mono text-[#003f9b]">{scaleDraft.id}</span>
                  </>
                )}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Definí las etiquetas de valoración del 1 al 5 que luego podrás asignar a cualquier pregunta de escala.
              </p>
            </div>

            {scaleError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2 text-xs">
                {scaleError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isCreatingScale && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Código identificador (sin espacios)
                  </label>
                  <input
                    type="text"
                    required
                    value={scaleDraft.id}
                    onChange={(e) => setScaleDraft({ ...scaleDraft, id: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={scaleDraft.name}
                  onChange={(e) => setScaleDraft({ ...scaleDraft, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
                <input
                  type="text"
                  value={scaleDraft.description ?? ''}
                  onChange={(e) => setScaleDraft({ ...scaleDraft, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700">Etiquetas de los 5 niveles</p>
              {scaleDraft.options.map((opt, idx) => (
                <div key={opt.value} className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-mono text-xs font-semibold text-slate-800 shrink-0">
                    {opt.value}
                  </span>
                  <input
                    type="text"
                    required
                    value={opt.label}
                    onChange={(e) =>
                      setScaleDraft({
                        ...scaleDraft,
                        options: scaleDraft.options.map((o, i) =>
                          i === idx ? { ...o, label: e.target.value } : o
                        ),
                      })
                    }
                    className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>

            {scaleFeedback && (
              <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {scaleFeedback}
              </p>
            )}

            <div className="flex justify-end gap-2">
              {isCreatingScale && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingScale(false);
                    setEditingScaleId(db.scales[0]?.id ?? 'E_ACUERDO');
                  }}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg"
              >
                {isCreatingScale ? 'Crear criterio de valoración' : 'Guardar cambios de escala'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-TAB 3: IMPORTAR / EXPORTAR CSV CON VALIDACIÓN Y VISTA PREVIA */}
      {subTab === 'csv' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-[#002863]">
                Exportación e importación CSV de la plantilla
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Incluye todos los campos: id, seccion, orden, grupo, texto, tipo, escala_id, dimension, cuenta_para_desempeno, obligatoria, permite_no_aplica, visibilidad, frecuencia, activa, campo_ejemplo.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar plantilla actual (CSV)</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                Importar CSV (subir archivo o pegar contenido)
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#003f9b] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Seleccionar archivo .csv</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={7}
              value={csvInput}
              onChange={(e) => {
                setCsvInput(e.target.value);
                setCsvValidation(null);
              }}
              placeholder="id,seccion,orden,grupo,texto,tipo,escala_id,dimension,cuenta_para_desempeno,obligatoria,permite_no_aplica,visibilidad,frecuencia,activa,campo_ejemplo"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#003f9b]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const sample = serializeTemplateToCsv(activeTpl);
                  setCsvInput(sample);
                  setCsvValidation(parseAndValidateTemplateCsv(sample, db.scales, activeTpl.sections));
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Cargar CSV actual como base
              </button>
              <button
                type="button"
                onClick={handleValidateCsv}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#002863] hover:bg-[#141313] rounded-lg"
              >
                Validar y previsualizar CSV
              </button>
            </div>
          </div>

          {csvValidation && !csvValidation.ok && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-red-800 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Se encontraron {csvValidation.errors.length} error(es) de validación en el CSV:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-red-700">
                {csvValidation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {csvValidation && csvValidation.ok && (
            <div className="space-y-4 border border-blue-200 bg-blue-50/40 rounded-xl p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[#002863]">
                  <p className="font-semibold">
                    Vista previa válida: {csvValidation.questions.length} preguntas listas para importar
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    Al aplicar se publicará la versión v{nextVersionLabel} sin modificar ciclos históricos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApplyCsvImport}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#003f9b] hover:bg-[#003078] rounded-lg whitespace-nowrap shrink-0"
                >
                  Aplicar y publicar versión v{nextVersionLabel}
                </button>
              </div>

              <div className="overflow-x-auto max-h-64 bg-white border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="py-2 px-3 text-left">Sección</th>
                      <th className="py-2 px-3 text-left">Pregunta</th>
                      <th className="py-2 px-3 text-left">Formato / Escala</th>
                      <th className="py-2 px-3 text-left">Dimensión</th>
                      <th className="py-2 px-3 text-center">Desempeño</th>
                      <th className="py-2 px-3 text-center">Activa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {csvValidation.questions.slice(0, 20).map((q) => (
                      <tr key={q.id}>
                        <td className="py-2 px-3 font-mono">{q.sectionId}</td>
                        <td className="py-2 px-3 max-w-xs truncate">{q.text}</td>
                        <td className="py-2 px-3">
                          {QUESTION_TYPE_META[q.type].shortLabel}
                          {q.scaleId ? ` (${q.scaleId})` : ''}
                        </td>
                        <td className="py-2 px-3">{q.dimension}</td>
                        <td className="py-2 px-3 text-center">
                          {q.countsForPerformance ? 'Sí' : 'No'}
                        </td>
                        <td className="py-2 px-3 text-center">{q.active ? 'Sí' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {csvValidation.questions.length > 20 && (
                <p className="text-[11px] text-slate-500">
                  Mostrando las primeras 20 filas de {csvValidation.questions.length}.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: VISTA PREVIA COMO COLABORADOR + TIEMPO ESTIMADO */}
      {subTab === 'preview' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-[#002863]">
                Vista previa como colaborador · {draftTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Simulación de lectura del formulario activo del Wohrx Global Internship Program (solo preguntas activas).
              </p>
            </div>
            <div className="text-xs font-medium text-[#002863] bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5 tabular-nums">
              Tiempo estimado de respuesta: ~{estimate.min} a {estimate.max} minutos ({estimate.activeCount} preguntas activas)
            </div>
          </div>

          <div className="space-y-6">
            {orderedSections.map((sec) => {
              const secQs = draftQuestions
                .filter((q) => q.sectionId === sec.id && q.active)
                .sort((a, b) => a.order - b.order);

              return (
                <div
                  key={sec.id}
                  className={`border rounded-xl p-5 space-y-3 ${
                    sec.id === 'sec_3'
                      ? 'bg-slate-50 border-slate-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#002863]">{sec.title}</h4>
                    {sec.id === 'sec_3' && <Lock className="w-3.5 h-3.5 text-slate-500" />}
                  </div>
                  {sec.privacyNotice && (
                    <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2">
                      {sec.privacyNotice}
                    </p>
                  )}

                  {sec.id === 'sec_8' && (
                    <div className="p-3 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-xs text-slate-700">
                      Bloque interactivo: «¿Cuáles serán tus tres objetivos principales para el próximo mes?» (1 a 3 objetivos conectados al módulo de compromisos).
                    </div>
                  )}

                  <ol className="space-y-2.5 text-xs text-slate-800">
                    {secQs.map((q, idx) => (
                      <li key={q.id} className="pb-2 border-b border-slate-100 last:border-b-0">
                        <p className="font-medium text-slate-900">
                          {idx + 1}. {q.text}
                          {q.required && <span className="text-pink-600 ml-1">*</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {q.type === 'escala'
                            ? `${QUESTION_TYPE_META.escala.shortLabel} (${q.scaleId})${q.allowNotApplicable ? ' + No aplica' : ''}${q.hasExampleField ? ' + Ejemplo opcional' : ''}`
                            : QUESTION_TYPE_META[q.type].label}
                          {' · '}Dimensión: {q.dimension}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
