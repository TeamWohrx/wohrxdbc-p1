import {
  DimensionKey,
  FormSectionConfig,
  FormTemplate,
  QuestionDimension,
  QuestionFrequency,
  QuestionType,
  QuestionVisibility,
  ScaleDefinition,
  TemplateQuestion,
} from '../types/bdc';

export const ALL_QUESTION_DIMENSIONS: QuestionDimension[] = [
  'Resultados y calidad',
  'Responsabilidad y autonomía',
  'Colaboración y comunicación',
  'Proactividad y aprendizaje',
  'Valores y cultura',
  'Bienestar',
  'Satisfacción',
  'Narrativa',
  'Plan',
];

export const ALL_VISIBILITIES: QuestionVisibility[] = [
  'persona+líder',
  'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
  'persona+líder, RR. HH. solo ve completado/no',
];

export const ALL_QUESTION_TYPES: QuestionType[] = ['escala', 'texto_corto', 'texto_largo'];

export const ALL_FREQUENCIES: QuestionFrequency[] = ['mensual', 'trimestral'];

export const SATISFACTION_GROUPS = [
  'Autorrealización y aprendizaje',
  'Equipo',
  'Objetivos y organización',
  'Propuesta de valor del programa',
] as const;

export const DIMENSION_NAME_TO_KEY: Partial<Record<QuestionDimension, DimensionKey>> = {
  'Resultados y calidad': 'resultados_calidad',
  'Responsabilidad y autonomía': 'responsabilidad_autonomia',
  'Colaboración y comunicación': 'colaboracion_comunicacion',
  'Proactividad y aprendizaje': 'proactividad_aprendizaje',
  'Valores y cultura': 'valores_cultura',
};

export const SCALES_CATALOG_SEED: ScaleDefinition[] = [
  {
    id: 'E_ACUERDO',
    name: 'Escala de acuerdo',
    description: 'Utilizada en afirmaciones de satisfacción con la experiencia.',
    options: [
      { value: 1, label: 'Totalmente en desacuerdo' },
      { value: 2, label: 'En desacuerdo' },
      { value: 3, label: 'Ni de acuerdo ni en desacuerdo' },
      { value: 4, label: 'De acuerdo' },
      { value: 5, label: 'Totalmente de acuerdo' },
    ],
  },
  {
    id: 'E_BIENESTAR',
    name: 'Escala de bienestar',
    description: 'Escala propuesta para bienestar personal (RR. HH. puede ajustarla).',
    options: [
      { value: 1, label: 'Muy mal' },
      { value: 2, label: 'Mal' },
      { value: 3, label: 'Regular' },
      { value: 4, label: 'Bien' },
      { value: 5, label: 'Muy bien' },
    ],
  },
  {
    id: 'E_VALORES',
    name: 'Escala de valores Wohrx',
    description: 'Evalúa en qué medida se demostró cada valor durante el mes.',
    options: [
      { value: 1, label: 'No lo demostré' },
      { value: 2, label: 'Lo demostré ocasionalmente' },
      { value: 3, label: 'Cumplí con lo esperado' },
      { value: 4, label: 'Lo demostré de manera consistente' },
      { value: 5, label: 'Fui un referente para otras personas' },
    ],
  },
  {
    id: 'E_COMPROMISO',
    name: 'Escala de compromiso y participación',
    description: 'Evalúa cumplimiento de compromisos mensuales (permite No aplica).',
    options: [
      { value: 1, label: 'No cumplí' },
      { value: 2, label: 'Cumplí parcialmente' },
      { value: 3, label: 'Cumplí con lo esperado' },
      { value: 4, label: 'Superé lo esperado' },
      { value: 5, label: 'Fui un ejemplo para otras personas' },
    ],
  },
  {
    id: 'E_RESULTADOS',
    name: 'Escala de resultados',
    description: 'Evalúa desempeño y entregables concretos del período.',
    options: [
      { value: 1, label: 'Muy por debajo de lo esperado' },
      { value: 2, label: 'Por debajo de lo esperado' },
      { value: 3, label: 'Cumplí con lo esperado' },
      { value: 4, label: 'Superé lo esperado' },
      { value: 5, label: 'Resultado excepcional' },
    ],
  },
];

export const BDC_SECTIONS_V1: FormSectionConfig[] = [
  {
    id: 'sec_1',
    order: 1,
    title: 'Sección 1. Información general',
    instructions:
      'Tu nombre, área, funciones y período se completan automáticamente desde tu perfil del Wohrx Global Internship Program.',
  },
  {
    id: 'sec_2',
    order: 2,
    title: 'Sección 2. Reflexión sobre el período',
    instructions: 'Reflexioná con ejemplos concretos para aprovechar al máximo tu conversación BDC.',
  },
  {
    id: 'sec_3',
    order: 3,
    title: 'Sección 3. Bienestar personal',
    instructions: 'Esta sección no influye en ningún cálculo de desempeño.',
    privacyNotice:
      'Visibilidad estricta: solo vos y tu líder directo pueden ver estas respuestas. RR. HH. y Administración ven únicamente si se completó o no.',
  },
  {
    id: 'sec_4',
    order: 4,
    title: 'Sección 4. Satisfacción con la experiencia',
    instructions: 'Indicá cuánto estás de acuerdo con cada afirmación.',
    privacyNotice:
      'No cuenta para desempeño. Vos y tu líder directo ven tus respuestas; RR. HH. solo ve promedios agregados por grupo si respondieron al menos 3 personas.',
  },
  {
    id: 'sec_5',
    order: 5,
    title: 'Sección 5. Autoevaluación de los valores Wohrx',
    instructions: 'Evaluá en qué medida demostraste cada valor durante el último mes.',
  },
  {
    id: 'sec_6',
    order: 6,
    title: 'Sección 6. Compromiso y participación',
    instructions:
      'Evaluá tu cumplimiento durante el último mes. Si algún ítem no correspondió a tu rol este mes, marcá «No aplica».',
  },
  {
    id: 'sec_7',
    order: 7,
    title: 'Sección 7. Autoevaluación de resultados',
    instructions: 'Evaluá tus entregables, calidad, plazos e impacto durante el período.',
  },
  {
    id: 'sec_8',
    order: 8,
    title: 'Sección 8. Plan para el próximo período',
    instructions:
      'Definí entre 1 y 3 objetivos concretos para el próximo mes y cerrá tu plan de acción para la sesión BDC.',
  },
];

export const BDC_QUESTIONS_V1: TemplateQuestion[] = [
  // SECCIÓN 1: Información general
  {
    id: 'q_s1_1',
    sectionId: 'sec_1',
    order: 1,
    text: 'En qué tipo de proyectos te gustaría trabajar, o qué proyecto se te ocurre que podés implementar para el programa? Algo que te entusiasme y sobre lo que quieras aprender más.',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 2: Reflexión sobre el período (8 preguntas literales; sin preguntas sobre compañeros)
  {
    id: 'q_s2_1',
    sectionId: 'sec_2',
    order: 1,
    text: '¿Qué considerás que hiciste bien este período? Mencioná logros, avances, comportamientos o contribuciones concretas.',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_2',
    sectionId: 'sec_2',
    order: 2,
    text: '¿Cuál fue tu principal logro durante este período?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_3',
    sectionId: 'sec_2',
    order: 3,
    text: '¿Qué considerás que debés mejorar?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_4',
    sectionId: 'sec_2',
    order: 4,
    text: '¿Qué creés que deberías estar haciendo y todavía no estás haciendo?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_5',
    sectionId: 'sec_2',
    order: 5,
    text: '¿Cuál fue tu principal aprendizaje durante este período?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_6',
    sectionId: 'sec_2',
    order: 6,
    text: '¿Qué dificultad u obstáculo afectó tu desempeño? ¿Cómo intentaste resolverlo?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_7',
    sectionId: 'sec_2',
    order: 7,
    text: '¿Qué apoyo, herramienta o recurso necesitás para mejorar tu desempeño?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s2_8',
    sectionId: 'sec_2',
    order: 8,
    text: '¿Hay algún otro tema que te gustaría tratar durante la sesión BDC?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 3: Bienestar personal (E_BIENESTAR, NO cuenta para desempeño, privacidad estricta)
  {
    id: 'q_s3_1',
    sectionId: 'sec_3',
    order: 1,
    text: '¿Cómo evaluarías actualmente tu bienestar general?',
    type: 'escala',
    scaleId: 'E_BIENESTAR',
    dimension: 'Bienestar',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, RR. HH. solo ve completado/no',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s3_2',
    sectionId: 'sec_3',
    order: 2,
    subheadingBefore: '¿Cómo evaluarías cada una de las siguientes dimensiones?',
    text: 'Salud física y mental',
    type: 'escala',
    scaleId: 'E_BIENESTAR',
    dimension: 'Bienestar',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, RR. HH. solo ve completado/no',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s3_3',
    sectionId: 'sec_3',
    order: 3,
    text: 'Descanso y tiempo de ocio',
    type: 'escala',
    scaleId: 'E_BIENESTAR',
    dimension: 'Bienestar',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, RR. HH. solo ve completado/no',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s3_4',
    sectionId: 'sec_3',
    order: 4,
    text: 'Relaciones personales y sociales',
    type: 'escala',
    scaleId: 'E_BIENESTAR',
    dimension: 'Bienestar',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, RR. HH. solo ve completado/no',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s3_5',
    sectionId: 'sec_3',
    order: 5,
    text: '¿Existe alguna situación relacionada con tu bienestar que esté afectando tu participación o desempeño? Compartí únicamente aquello que te resulte cómodo comunicar.',
    type: 'texto_largo',
    dimension: 'Bienestar',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder, RR. HH. solo ve completado/no',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 4: Satisfacción con la experiencia (E_ACUERDO, NO cuenta para desempeño, 4 grupos)
  // Grupo: Autorrealización y aprendizaje
  {
    id: 'q_s4_1',
    sectionId: 'sec_4',
    order: 1,
    group: 'Autorrealización y aprendizaje',
    text: 'Me motiva la visión y el propósito de Wohrx.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_2',
    sectionId: 'sec_4',
    order: 2,
    group: 'Autorrealización y aprendizaje',
    text: 'Siento que mi participación contribuye a mi crecimiento personal y profesional.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_3',
    sectionId: 'sec_4',
    order: 3,
    group: 'Autorrealización y aprendizaje',
    text: 'Me siento realizado con las tareas y proyectos que desarrollo.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_4',
    sectionId: 'sec_4',
    order: 4,
    group: 'Autorrealización y aprendizaje',
    text: 'Estoy adquiriendo conocimientos y habilidades relevantes para mi futuro profesional.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_5',
    sectionId: 'sec_4',
    order: 5,
    group: 'Autorrealización y aprendizaje',
    text: 'Las tareas que realizo tienen sentido y generan valor.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },

  // Grupo: Equipo
  {
    id: 'q_s4_6',
    sectionId: 'sec_4',
    order: 6,
    group: 'Equipo',
    text: 'Tengo confianza en mi equipo para alcanzar nuestros objetivos.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_7',
    sectionId: 'sec_4',
    order: 7,
    group: 'Equipo',
    text: 'Trabajo de manera colaborativa y me comunico de forma clara.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_8',
    sectionId: 'sec_4',
    order: 8,
    group: 'Equipo',
    text: 'Me siento visto, escuchado y valorado dentro del equipo.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_9',
    sectionId: 'sec_4',
    order: 9,
    group: 'Equipo',
    text: 'Puedo expresar ideas, dudas y dificultades con confianza.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_10',
    sectionId: 'sec_4',
    order: 10,
    group: 'Equipo',
    text: 'Recibo apoyo cuando lo necesito.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },

  // Grupo: Objetivos y organización
  {
    id: 'q_s4_11',
    sectionId: 'sec_4',
    order: 11,
    group: 'Objetivos y organización',
    text: 'Los objetivos de Wohrx y de mi equipo son claros.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_12',
    sectionId: 'sec_4',
    order: 12,
    group: 'Objetivos y organización',
    text: 'Comprendo claramente mi rol y mis responsabilidades.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_13',
    sectionId: 'sec_4',
    order: 13,
    group: 'Objetivos y organización',
    text: 'Sé qué acciones debo realizar para contribuir a los objetivos del equipo.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_14',
    sectionId: 'sec_4',
    order: 14,
    group: 'Objetivos y organización',
    text: 'Los tiempos establecidos para cumplir los objetivos y tareas son adecuados.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_15',
    sectionId: 'sec_4',
    order: 15,
    group: 'Objetivos y organización',
    text: 'Recibo la información, el acompañamiento y los recursos necesarios para realizar mi trabajo.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },

  // Grupo: Propuesta de valor del programa
  {
    id: 'q_s4_16',
    sectionId: 'sec_4',
    order: 16,
    group: 'Propuesta de valor del programa',
    text: 'La experiencia, formación y acompañamiento recibidos son acordes con mi nivel de compromiso.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_17',
    sectionId: 'sec_4',
    order: 17,
    group: 'Propuesta de valor del programa',
    text: 'Los workshops, mentorías y proyectos contribuyen a mi desarrollo profesional.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_18',
    sectionId: 'sec_4',
    order: 18,
    group: 'Propuesta de valor del programa',
    text: 'La experiencia está cumpliendo con mis expectativas.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_19',
    sectionId: 'sec_4',
    order: 19,
    group: 'Propuesta de valor del programa',
    text: 'Recomendaría el Wohrx Global Internship Program a otra persona.',
    type: 'escala',
    scaleId: 'E_ACUERDO',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_20',
    sectionId: 'sec_4',
    order: 20,
    text: '¿Qué aspecto de la experiencia valorás más?',
    type: 'texto_largo',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s4_21',
    sectionId: 'sec_4',
    order: 21,
    text: '¿Qué aspecto del programa debería mejorar?',
    type: 'texto_largo',
    dimension: 'Satisfacción',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 5: Autoevaluación de los valores Wohrx (E_VALORES, cuenta para desempeño, ejemplo concreto opcional)
  {
    id: 'q_s5_1',
    sectionId: 'sec_5',
    order: 1,
    text: 'Givers Gain® (Quien da, gana): Ayudé a otras personas, compartí conocimientos y aporté más de lo esperado cuando el equipo lo necesitó.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_2',
    sectionId: 'sec_5',
    order: 2,
    text: 'Aprendizaje continuo: Participé activamente en los espacios de aprendizaje, solicité feedback y apliqué nuevos conocimientos en mis tareas.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_3',
    sectionId: 'sec_5',
    order: 3,
    text: 'Tradición + Innovación: Respeté los procesos que funcionan y, al mismo tiempo, propuse nuevas ideas, herramientas o formas de mejorar el trabajo.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_4',
    sectionId: 'sec_5',
    order: 4,
    text: 'Proactividad: Di un paso extra, anticipé necesidades, propuse mejoras y busqué soluciones sin esperar instrucciones permanentes.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_5',
    sectionId: 'sec_5',
    order: 5,
    text: 'Actitud positiva: Mantuve una actitud constructiva frente a las dificultades y contribuí a generar un ambiente positivo.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_6',
    sectionId: 'sec_5',
    order: 6,
    text: 'Construir relaciones: Contribuí a crear relaciones basadas en la confianza, la escucha, el respeto y el apoyo mutuo.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_7',
    sectionId: 'sec_5',
    order: 7,
    text: 'Responsabilidad: Cumplí con mi palabra, asumí la responsabilidad por mis tareas y comuniqué anticipadamente cualquier dificultad.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_8',
    sectionId: 'sec_5',
    order: 8,
    text: 'Reconocimiento: Reconocí las contribuciones de otras personas y ofrecí feedback específico, respetuoso y constructivo.',
    type: 'escala',
    scaleId: 'E_VALORES',
    dimension: 'Valores y cultura',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
    hasExampleField: true,
    exampleLabel: 'Incluí un ejemplo concreto (opcional)',
  },
  {
    id: 'q_s5_9',
    sectionId: 'sec_5',
    order: 9,
    text: '¿Qué valor de Wohrx considerás que representaste mejor este período y por qué?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s5_10',
    sectionId: 'sec_5',
    order: 10,
    text: '¿Qué valor necesitás desarrollar con mayor profundidad durante el próximo período?',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 6: Compromiso y participación (E_COMPROMISO, cuenta para desempeño, permite "No aplica")
  {
    id: 'q_s6_1',
    sectionId: 'sec_6',
    order: 1,
    text: 'Cumplí con el compromiso de dedicar las horas semanales pactadas al programa.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_2',
    sectionId: 'sec_6',
    order: 2,
    text: 'Asistí a las reuniones semanales con mi mentor y mi equipo.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_3',
    sectionId: 'sec_6',
    order: 3,
    text: 'Participé en los workshops y actividades obligatorias.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Proactividad y aprendizaje',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_4',
    sectionId: 'sec_6',
    order: 4,
    text: 'Fui puntual y comuniqué con anticipación cuando no pude asistir.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_5',
    sectionId: 'sec_6',
    order: 5,
    text: 'Participé de las reuniones con atención, respeto y presencia activa.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Colaboración y comunicación',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_6',
    sectionId: 'sec_6',
    order: 6,
    text: 'Mantuve la cámara encendida cuando la dinámica de la reunión lo requirió.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Colaboración y comunicación',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_7',
    sectionId: 'sec_6',
    order: 7,
    text: 'Realicé los entrenamientos y reflexiones correspondientes.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Proactividad y aprendizaje',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_8',
    sectionId: 'sec_6',
    order: 8,
    text: 'Mantuve actualizado mi dashboard de tareas en Notion.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_9',
    sectionId: 'sec_6',
    order: 9,
    text: 'Registré correctamente mis horas y actividades en Clockify.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_10',
    sectionId: 'sec_6',
    order: 10,
    text: 'Respondí los mensajes y solicitudes dentro de los tiempos acordados.',
    type: 'escala',
    scaleId: 'E_COMPROMISO',
    dimension: 'Colaboración y comunicación',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: true,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s6_11',
    sectionId: 'sec_6',
    order: 11,
    text: '¿Hubo algún compromiso que no pudiste cumplir? Explicá qué ocurrió y cómo lo mejorarás.',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 7: Autoevaluación de resultados (E_RESULTADOS, cuenta para desempeño)
  {
    id: 'q_s7_1',
    sectionId: 'sec_7',
    order: 1,
    text: 'Cumplí con las tareas y entregables acordados.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Resultados y calidad',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_2',
    sectionId: 'sec_7',
    order: 2,
    text: 'Entregué trabajos con el nivel de calidad esperado.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Resultados y calidad',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_3',
    sectionId: 'sec_7',
    order: 3,
    text: 'Cumplí los plazos o comuniqué anticipadamente cualquier dificultad.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Resultados y calidad',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_4',
    sectionId: 'sec_7',
    order: 4,
    text: 'Organicé y prioricé adecuadamente mis tareas.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Responsabilidad y autonomía',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_5',
    sectionId: 'sec_7',
    order: 5,
    text: 'Apliqué el feedback recibido.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Proactividad y aprendizaje',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_6',
    sectionId: 'sec_7',
    order: 6,
    text: 'Contribuí de manera concreta a los objetivos del proyecto y del equipo.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Colaboración y comunicación',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_7',
    sectionId: 'sec_7',
    order: 7,
    text: 'Propuse mejoras, soluciones o nuevas iniciativas.',
    type: 'escala',
    scaleId: 'E_RESULTADOS',
    dimension: 'Proactividad y aprendizaje',
    countsForPerformance: true,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder, agregable a RR. HH. (mínimo 3 personas)',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s7_8',
    sectionId: 'sec_7',
    order: 8,
    text: 'Describí tus principales resultados de este período. Incluí tareas completadas, proyectos, indicadores, aprendizajes o contribuciones concretas.',
    type: 'texto_largo',
    dimension: 'Narrativa',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },

  // SECCIÓN 8: Plan para el próximo período (los objetivos 1-3 se gestionan en el bloque conectado a compromisos)
  {
    id: 'q_s8_4',
    sectionId: 'sec_8',
    order: 4,
    text: '¿Qué acción concreta realizarás para mejorar tu desempeño?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s8_5',
    sectionId: 'sec_8',
    order: 5,
    text: '¿Qué hábito o comportamiento necesitás comenzar?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s8_6',
    sectionId: 'sec_8',
    order: 6,
    text: '¿Qué hábito o comportamiento necesitás dejar?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s8_7',
    sectionId: 'sec_8',
    order: 7,
    text: '¿Qué hábito o comportamiento debés continuar?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s8_8',
    sectionId: 'sec_8',
    order: 8,
    text: '¿Qué apoyo necesitás de tu mentor, líder o equipo?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: false,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
  {
    id: 'q_s8_9',
    sectionId: 'sec_8',
    order: 9,
    text: '¿Con qué compromiso concreto finalizás esta autoevaluación?',
    type: 'texto_largo',
    dimension: 'Plan',
    countsForPerformance: false,
    required: true,
    allowNotApplicable: false,
    visibility: 'persona+líder',
    frequency: 'mensual',
    active: true,
  },
];

export const FORM_TEMPLATE_V1: FormTemplate = {
  id: 'tpl_bdc_v1_0',
  type: 'autoevaluacion',
  version: '1.0',
  versionNumber: 1,
  title: 'BDC mensual v1.0',
  active: true,
  effectiveFrom: '2026-10-01',
  createdAt: '2026-09-25T10:00:00Z',
  createdBy: 'u_admin',
  sections: BDC_SECTIONS_V1,
  questions: BDC_QUESTIONS_V1,
};

/**
 * Estima el tiempo de respuesta en minutos según las preguntas activas de la plantilla.
 */
export function estimateTemplateMinutes(questions: TemplateQuestion[]): {
  min: number;
  max: number;
  activeCount: number;
} {
  const active = questions.filter((q) => q.active);
  let seconds = 90; // base de lectura + revisión de objetivos/compromisos
  for (const q of active) {
    if (q.type === 'escala') {
      seconds += q.hasExampleField ? 20 : 12;
    } else if (q.type === 'texto_corto') {
      seconds += 25;
    } else {
      seconds += q.required ? 45 : 25;
    }
  }
  const min = Math.max(5, Math.floor((seconds * 0.8) / 60));
  const max = Math.max(min + 3, Math.ceil((seconds * 1.15) / 60));
  return { min, max, activeCount: active.length };
}

// --- EXPORTACIÓN E IMPORTACIÓN CSV DE PLANTILLA ---

const CSV_HEADERS = [
  'id',
  'seccion',
  'orden',
  'grupo',
  'texto',
  'tipo',
  'escala_id',
  'dimension',
  'cuenta_para_desempeno',
  'obligatoria',
  'permite_no_aplica',
  'visibilidad',
  'frecuencia',
  'activa',
  'campo_ejemplo',
] as const;

function escapeCsvCell(val: string | number | boolean | undefined): string {
  const str = val === undefined || val === null ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeTemplateToCsv(template: FormTemplate): string {
  const sectionById = new Map(template.sections.map((s) => [s.id, s]));
  const rows: string[][] = [[...CSV_HEADERS]];

  const sortedQuestions = [...template.questions].sort((a, b) => {
    const sa = sectionById.get(a.sectionId)?.order ?? 99;
    const sb = sectionById.get(b.sectionId)?.order ?? 99;
    return sa !== sb ? sa - sb : a.order - b.order;
  });

  for (const q of sortedQuestions) {
    rows.push([
      q.id,
      q.sectionId,
      String(q.order),
      q.group ?? '',
      q.text,
      q.type,
      q.scaleId ?? '',
      q.dimension,
      q.countsForPerformance ? 'si' : 'no',
      q.required ? 'si' : 'no',
      q.allowNotApplicable ? 'si' : 'no',
      q.visibility,
      q.frequency,
      q.active ? 'si' : 'no',
      q.hasExampleField ? 'si' : 'no',
    ]);
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function parseYesNo(val: string): boolean | null {
  const norm = val
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (['si', 'yes', 'true', '1'].includes(norm)) return true;
  if (['no', 'false', '0', ''].includes(norm)) return false;
  return null;
}

export interface CsvImportValidationResult {
  ok: boolean;
  errors: string[];
  questions: TemplateQuestion[];
}

/**
 * Parsea y valida una plantilla CSV contra el catálogo de escalas y secciones válidas.
 */
export function parseAndValidateTemplateCsv(
  csvText: string,
  scales: ScaleDefinition[],
  sections: FormSectionConfig[]
): CsvImportValidationResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      ok: false,
      errors: ['El archivo CSV está vacío o no contiene filas de preguntas debajo del encabezado.'],
      questions: [],
    };
  }

  const headerMap = new Map<string, number>();
  rows[0].forEach((h, idx) => {
    const key = h
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    headerMap.set(key, idx);
  });

  const requiredCols = ['seccion', 'orden', 'texto', 'tipo', 'dimension'];
  const missingCols = requiredCols.filter((c) => !headerMap.has(c));
  if (missingCols.length > 0) {
    return {
      ok: false,
      errors: [`Faltan columnas obligatorias en el encabezado CSV: ${missingCols.join(', ')}.`],
      questions: [],
    };
  }

  const scaleIds = new Set(scales.map((s) => s.id));
  const sectionIds = new Set(sections.map((s) => s.id));
  const errors: string[] = [];
  const questions: TemplateQuestion[] = [];

  const getCol = (r: string[], name: string): string => {
    const idx = headerMap.get(name);
    return idx !== undefined ? (r[idx] ?? '').trim() : '';
  };

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const lineNum = i + 1;

    const id = getCol(r, 'id') || `q_imp_${i}`;
    const sectionId = getCol(r, 'seccion');
    const orderRaw = getCol(r, 'orden');
    const group = getCol(r, 'grupo') || undefined;
    const text = getCol(r, 'texto');
    const type = getCol(r, 'tipo') as QuestionType;
    const scaleId = getCol(r, 'escala_id');
    const dimension = getCol(r, 'dimension') as QuestionDimension;
    const countsRaw = getCol(r, 'cuenta_para_desempeno');
    const reqRaw = getCol(r, 'obligatoria');
    const naRaw = getCol(r, 'permite_no_aplica');
    const visibilityRaw = getCol(r, 'visibilidad') as QuestionVisibility;
    const freqRaw = (getCol(r, 'frecuencia') || 'mensual') as QuestionFrequency;
    const activeRaw = getCol(r, 'activa') || 'si';
    const exampleRaw = getCol(r, 'campo_ejemplo') || 'no';

    if (!sectionIds.has(sectionId)) {
      errors.push(`Fila ${lineNum}: sección inexistente "${sectionId}".`);
    }

    const order = Number(orderRaw);
    if (!Number.isFinite(order) || order < 1) {
      errors.push(`Fila ${lineNum}: orden inválido "${orderRaw}".`);
    }

    if (!text) {
      errors.push(`Fila ${lineNum}: el texto de la pregunta no puede estar vacío.`);
    }

    if (!ALL_QUESTION_TYPES.includes(type)) {
      errors.push(
        `Fila ${lineNum}: tipo incorrecto "${type}". Valores permitidos: ${ALL_QUESTION_TYPES.join(', ')}.`
      );
    }

    if (type === 'escala') {
      if (!scaleId || !scaleIds.has(scaleId)) {
        errors.push(
          `Fila ${lineNum}: escala inexistente "${scaleId || '(vacía)'}". Escalas válidas: ${Array.from(scaleIds).join(', ')}.`
        );
      }
    } else if (scaleId && !scaleIds.has(scaleId)) {
      errors.push(
        `Fila ${lineNum}: escala inexistente "${scaleId}" en pregunta de texto.`
      );
    }

    if (!ALL_QUESTION_DIMENSIONS.includes(dimension)) {
      errors.push(
        `Fila ${lineNum}: dimensión inválida "${dimension}". Valores válidos: ${ALL_QUESTION_DIMENSIONS.join(', ')}.`
      );
    }

    const countsForPerformance = parseYesNo(countsRaw);
    if (countsForPerformance === null) {
      errors.push(`Fila ${lineNum}: valor inválido en cuenta_para_desempeno ("${countsRaw}"). Usá si/no.`);
    } else if (countsForPerformance && (dimension === 'Bienestar' || dimension === 'Satisfacción')) {
      errors.push(
        `Fila ${lineNum}: las preguntas de ${dimension} nunca pueden contar para desempeño (cuenta_para_desempeno debe ser "no").`
      );
    }

    const required = parseYesNo(reqRaw) ?? false;
    const allowNotApplicable = parseYesNo(naRaw) ?? false;
    const active = parseYesNo(activeRaw) ?? true;
    const hasExampleField = parseYesNo(exampleRaw) ?? false;

    const visibility: QuestionVisibility =
      visibilityRaw && ALL_VISIBILITIES.includes(visibilityRaw)
        ? visibilityRaw
        : dimension === 'Bienestar'
          ? 'persona+líder, RR. HH. solo ve completado/no'
          : 'persona+líder';

    if (visibilityRaw && !ALL_VISIBILITIES.includes(visibilityRaw)) {
      errors.push(`Fila ${lineNum}: visibilidad inválida "${visibilityRaw}".`);
    }

    if (!ALL_FREQUENCIES.includes(freqRaw)) {
      errors.push(`Fila ${lineNum}: frecuencia inválida "${freqRaw}". Usá mensual o trimestral.`);
    }

    if (errors.length === 0 || (sectionIds.has(sectionId) && ALL_QUESTION_TYPES.includes(type) && ALL_QUESTION_DIMENSIONS.includes(dimension))) {
      questions.push({
        id,
        sectionId,
        order: Number.isFinite(order) ? order : i,
        group,
        text,
        type,
        scaleId: type === 'escala' ? scaleId : undefined,
        dimension,
        countsForPerformance: Boolean(countsForPerformance),
        required,
        allowNotApplicable,
        visibility,
        frequency: ALL_FREQUENCIES.includes(freqRaw) ? freqRaw : 'mensual',
        active,
        hasExampleField,
        exampleLabel: hasExampleField ? 'Incluí un ejemplo concreto (opcional)' : undefined,
      });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    questions,
  };
}
