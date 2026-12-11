import {
  AppNotification,
  AuditLog,
  BdcStatus,
  Commitment,
  DimensionKey,
  FormTemplate,
  LeaderReview,
  MentorAssignment,
  Objective,
  ProposedObjectiveDraft,
  ReviewCycle,
  RoleDefinition,
  ScaleAnswerValue,
  SelfAssessment,
  User,
  WellbeingResponse,
  WohrxDatabaseState,
} from '../types/bdc';
import { computeDimensionAverages } from '../utils/calculations';
import {
  DIMENSION_NAME_TO_KEY,
  FORM_TEMPLATE_V1,
  SCALES_CATALOG_SEED,
} from '../utils/templateCatalog';

export const ROLES_SEED: RoleDefinition[] = [
  {
    id: 'collaborator',
    name: 'Colaborador',
    description:
      'Completa su autoevaluación mensual (BDC mensual v1.0), consulta su historial, gestiona objetivos y actualiza compromisos.',
  },
  {
    id: 'leader',
    name: 'Líder',
    description:
      'Lee la autoevaluación de sus colaboradores directos, ve su bienestar privado, prepara la reunión BDC y confirma acuerdos y compromisos.',
  },
  {
    id: 'admin',
    name: 'Administrador',
    description:
      'Función exclusiva de la cuenta de sistema: crea usuarios, gestiona permisos, asigna líderes y administra plantillas y períodos. Sin acceso a contenido confidencial.',
  },
];

export const USERS_SEED: User[] = [
  // Cuenta de sistema anónima (sin área, sin nombre de persona, no aparece en listados/organigramas/reportes)
  {
    id: 'u_admin',
    name: 'Administrador',
    email: 'administrador@wohrx.com',
    title: 'Cuenta de sistema',
    area: null,
    roles: ['admin'],
    projects: [],
    active: true,
    isSystemAccount: true,
    avatarInitials: 'AD',
  },

  // Mario: única persona que es solo Líder (sin área, sin autoevaluación, nadie lo evalúa)
  {
    id: 'u_mario',
    name: 'Mario',
    email: 'mario@wohrx.com',
    title: 'Líder',
    area: null,
    roles: ['leader'],
    projects: ['Dirección General', 'Gobierno Corporativo'],
    active: true,
    allowLeaderOnly: true,
    avatarInitials: 'MA',
  },

  // Marketing y Business Development (3 personas)
  {
    id: 'u_alvaro',
    name: 'Álvaro Vargas',
    email: 'alvaro.vargas@wohrx.com',
    title: 'Coordinador general',
    area: 'Marketing y Business Development',
    roles: ['collaborator', 'leader'],
    projects: ['Adquisición B2B', 'Coordinación Operativa'],
    active: true,
    avatarInitials: 'AV',
  },
  {
    id: 'u_martin',
    name: 'Martín Wunkhaus',
    email: 'martin.wunkhaus@wohrx.com',
    title: 'Especialista en Marketing y Business Development',
    area: 'Marketing y Business Development',
    roles: ['collaborator', 'leader'],
    projects: ['Lanzamiento Q4', 'Adquisición B2B'],
    active: true,
    avatarInitials: 'MW',
  },
  {
    id: 'u_sofia',
    name: 'Sofía Caiguara',
    email: 'sofia.caiguara@wohrx.com',
    title: 'Especialista en Growth y Contenidos',
    area: 'Marketing y Business Development',
    roles: ['collaborator'],
    projects: ['Lanzamiento Q4', 'Marca Empleadora'],
    active: true,
    avatarInitials: 'SC',
  },

  // Legal, Compliance, Risk & Governance (2 personas -> protección de anonimato < 3)
  {
    id: 'u_betiana',
    name: 'Betiana Garnero',
    email: 'betiana.garnero@wohrx.com',
    title: 'Especialista en Legal, Compliance & Governance',
    area: 'Legal, Compliance, Risk & Governance',
    roles: ['collaborator'],
    projects: ['Gobierno Corporativo', 'Compliance 2027'],
    active: true,
    avatarInitials: 'BG',
  },
  {
    id: 'u_leandro',
    name: 'Leandro Yannelli',
    email: 'leandro.yannelli@wohrx.com',
    title: 'Analista de Legal y Riesgos',
    area: 'Legal, Compliance, Risk & Governance',
    roles: ['collaborator'],
    projects: ['Gobierno Corporativo', 'Contratos B2B'],
    active: true,
    avatarInitials: 'LY',
  },

  // Diseño e Identidad (2 personas -> protección de anonimato < 3)
  {
    id: 'u_camila',
    name: 'Camila Correa',
    email: 'camila.correa@wohrx.com',
    title: 'Referente de Diseño e Identidad',
    area: 'Diseño e Identidad',
    roles: ['collaborator', 'leader'],
    projects: ['Sistema de Marca', 'Portal Clientes'],
    active: true,
    avatarInitials: 'CC',
  },
  {
    id: 'u_fiama',
    name: 'Fiama Mesa',
    email: 'fiama.mesa@wohrx.com',
    title: 'Diseñadora Visual y UX/UI',
    area: 'Diseño e Identidad',
    roles: ['collaborator'],
    projects: ['Sistema de Marca', 'Rediseño Web'],
    active: true,
    avatarInitials: 'FM',
  },

  // RRHH y Operaciones (5 personas -> permiso RR. HH. automático por área)
  {
    id: 'u_zoe',
    name: 'Zoe Padilla',
    email: 'zoe.padilla@wohrx.com',
    title: 'Analista de Operaciones',
    area: 'RRHH y Operaciones',
    roles: ['collaborator'],
    projects: ['Operaciones Internas', 'Procesos Q4'],
    active: true,
    avatarInitials: 'ZP',
  },
  {
    id: 'u_malena',
    name: 'Malena Duarte',
    email: 'malena.duarte@wohrx.com',
    title: 'Especialista en Talento y Clima',
    area: 'RRHH y Operaciones',
    roles: ['collaborator'],
    projects: ['Cultura Wohrx', 'Onboarding 2026'],
    active: true,
    avatarInitials: 'MD',
  },
  {
    id: 'u_valentin',
    name: 'Valentin Fleitas',
    email: 'valentin.fleitas@wohrx.com',
    title: 'Coordinador de RRHH y Operaciones',
    area: 'RRHH y Operaciones',
    roles: ['collaborator', 'leader'],
    projects: ['Operaciones Internas', 'Cultura Wohrx'],
    active: true,
    avatarInitials: 'VF',
  },
  {
    id: 'u_elizabet',
    name: 'Elizabet Castellanos',
    email: 'elizabet.castellanos@wohrx.com',
    title: 'Especialista en RRHH y Operaciones',
    area: 'RRHH y Operaciones',
    roles: ['collaborator'],
    projects: ['Cultura Wohrx', 'Operaciones Internas'],
    active: true,
    avatarInitials: 'EC',
  },
  {
    id: 'u_luz',
    name: 'Luz Torres',
    email: 'luz.torres@wohrx.com',
    title: 'People Partner & Operaciones',
    area: 'RRHH y Operaciones',
    roles: ['collaborator'],
    projects: ['Cultura Wohrx', 'Onboarding 2026'],
    active: true,
    avatarInitials: 'LT',
  },

  // Tecnología y Proyectos Digitales (5 personas)
  {
    id: 'u_nahir',
    name: 'Nahir Mendoza',
    email: 'nahir.mendoza@wohrx.com',
    title: 'Referente de Tecnología y Proyectos Digitales',
    area: 'Tecnología y Proyectos Digitales',
    roles: ['collaborator', 'leader'],
    projects: ['Plataforma Core', 'Infraestructura'],
    active: true,
    avatarInitials: 'NM',
  },
  {
    id: 'u_eduardo',
    name: 'Eduardo Donaire',
    email: 'eduardo.donaire@wohrx.com',
    title: 'Ingeniero de Software & QA',
    area: 'Tecnología y Proyectos Digitales',
    roles: ['collaborator'],
    projects: ['Plataforma Core', 'Automatización'],
    active: true,
    avatarInitials: 'ED',
  },
  {
    id: 'u_valeria',
    name: 'Valeria Fernández',
    email: 'valeria.fernandez@wohrx.com',
    title: 'Especialista en Tecnología y Proyectos Digitales',
    area: 'Tecnología y Proyectos Digitales',
    roles: ['collaborator'],
    projects: ['Plataforma Core', 'Portal Clientes'],
    active: true,
    avatarInitials: 'VF',
  },
  {
    id: 'u_ivan',
    name: 'Ivan Ales',
    email: 'ivan.ales@wohrx.com',
    title: 'Desarrollador Full-Stack',
    area: 'Tecnología y Proyectos Digitales',
    roles: ['collaborator'],
    projects: ['Plataforma Core', 'Portal Clientes'],
    active: true,
    avatarInitials: 'IA',
  },
  {
    id: 'u_jennifer',
    name: 'Jennifer Pintos',
    email: 'jennifer.pintos@wohrx.com',
    title: 'Project Manager Digital',
    area: 'Tecnología y Proyectos Digitales',
    roles: ['collaborator'],
    projects: ['Portal Clientes', 'Implementación Q4'],
    active: true,
    avatarInitials: 'JP',
  },
];

/**
 * 17 asignaciones directas exactas (una por cada Colaborador):
 * - Mario -> Betiana, Leandro, Álvaro (3)
 * - Álvaro -> Camila, Martín, Zoe, Malena, Valentin, Nahir, Eduardo (7)
 * - Camila -> Fiama (1)
 * - Martín -> Sofía (1)
 * - Valentin -> Elizabet, Luz (2)
 * - Nahir -> Valeria, Ivan, Jennifer (3)
 */
export const MENTOR_ASSIGNMENTS_SEED: MentorAssignment[] = [
  { id: 'ma_1', collaboratorId: 'u_alvaro', mentorId: 'u_mario', assignedAt: '2026-09-01', active: true },
  { id: 'ma_2', collaboratorId: 'u_betiana', mentorId: 'u_mario', assignedAt: '2026-09-01', active: true },
  { id: 'ma_3', collaboratorId: 'u_leandro', mentorId: 'u_mario', assignedAt: '2026-09-01', active: true },

  { id: 'ma_4', collaboratorId: 'u_camila', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_5', collaboratorId: 'u_martin', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_6', collaboratorId: 'u_zoe', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_7', collaboratorId: 'u_malena', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_8', collaboratorId: 'u_valentin', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_9', collaboratorId: 'u_nahir', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },
  { id: 'ma_10', collaboratorId: 'u_eduardo', mentorId: 'u_alvaro', assignedAt: '2026-09-01', active: true },

  { id: 'ma_11', collaboratorId: 'u_fiama', mentorId: 'u_camila', assignedAt: '2026-09-01', active: true },
  { id: 'ma_12', collaboratorId: 'u_sofia', mentorId: 'u_martin', assignedAt: '2026-09-01', active: true },
  { id: 'ma_13', collaboratorId: 'u_elizabet', mentorId: 'u_valentin', assignedAt: '2026-09-01', active: true },
  { id: 'ma_14', collaboratorId: 'u_luz', mentorId: 'u_valentin', assignedAt: '2026-09-01', active: true },

  { id: 'ma_15', collaboratorId: 'u_valeria', mentorId: 'u_nahir', assignedAt: '2026-09-01', active: true },
  { id: 'ma_16', collaboratorId: 'u_ivan', mentorId: 'u_nahir', assignedAt: '2026-09-01', active: true },
  { id: 'ma_17', collaboratorId: 'u_jennifer', mentorId: 'u_nahir', assignedAt: '2026-09-01', active: true },
];

export const FORM_TEMPLATES_SEED: FormTemplate[] = [FORM_TEMPLATE_V1];

export const REVIEW_CYCLES_SEED: ReviewCycle[] = [
  {
    id: 'cyc_2026_10',
    periodLabel: 'Octubre 2026',
    shortLabel: 'Oct 2026',
    year: 2026,
    month: 10,
    quarter: 'Q4 2026',
    status: 'cerrado',
    dueDate: '2026-10-30',
    formTemplateId: FORM_TEMPLATE_V1.id,
    formVersion: FORM_TEMPLATE_V1.version,
  },
  {
    id: 'cyc_2026_11',
    periodLabel: 'Noviembre 2026',
    shortLabel: 'Nov 2026',
    year: 2026,
    month: 11,
    quarter: 'Q4 2026',
    status: 'cerrado',
    dueDate: '2026-11-30',
    formTemplateId: FORM_TEMPLATE_V1.id,
    formVersion: FORM_TEMPLATE_V1.version,
  },
  {
    id: 'cyc_2026_12',
    periodLabel: 'Diciembre 2026',
    shortLabel: 'Dic 2026',
    year: 2026,
    month: 12,
    quarter: 'Q4 2026',
    status: 'abierto',
    dueDate: '2026-12-22',
    formTemplateId: FORM_TEMPLATE_V1.id,
    formVersion: FORM_TEMPLATE_V1.version,
  },
];

function clampScore(n: number): number {
  return Math.max(1, Math.min(5, Math.round(n)));
}

/**
 * Construye respuestas realistas de escala para la plantilla BDC mensual v1.0
 * (Sección 4 Satisfacción + Secciones 5, 6 y 7 Desempeño), respetando ítems 'NA' en Sección 6.
 */
function buildScaleAnswersForTemplate(params: {
  uid: string;
  monthOffset: number; // 0=oct, 1=nov, 2=dec
  perfBase: Record<DimensionKey, number>;
  satBase: { autorrealizacion: number; equipo: number; objetivos: number; propuesta: number };
  naQuestionIds?: string[];
  overrides?: Record<string, ScaleAnswerValue>;
}): Record<string, ScaleAnswerValue> {
  const { uid, monthOffset, perfBase, satBase, naQuestionIds = [], overrides = {} } = params;
  const naSet = new Set(naQuestionIds);
  const out: Record<string, ScaleAnswerValue> = {};
  const seedHash = uid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  for (const q of FORM_TEMPLATE_V1.questions) {
    if (!q.active || q.type !== 'escala') continue;
    if (q.dimension === 'Bienestar') continue; // Bienestar va estrictamente aislado

    if (overrides[q.id] !== undefined) {
      out[q.id] = overrides[q.id];
      continue;
    }

    if (q.allowNotApplicable && naSet.has(q.id)) {
      out[q.id] = 'NA';
      continue;
    }

    if (q.dimension === 'Satisfacción') {
      const grp = q.group ?? '';
      let base = satBase.autorrealizacion;
      if (grp === 'Equipo') base = satBase.equipo;
      else if (grp === 'Objetivos y organización') base = satBase.objetivos;
      else if (grp === 'Propuesta de valor del programa') base = satBase.propuesta;
      const jitter = (seedHash + q.order + monthOffset) % 5 === 0 ? -1 : 0;
      out[q.id] = clampScore(base + jitter);
      continue;
    }

    const dimKey = DIMENSION_NAME_TO_KEY[q.dimension];
    if (dimKey) {
      const base = perfBase[dimKey];
      // Variación sutil por pregunta para promedios realistas (ej. 4.3, 4.7)
      const mod = (seedHash + q.order * 3 + monthOffset) % 6;
      const delta = base <= 2 ? 0 : mod === 0 && base < 5 ? 1 : mod === 5 && base > 3 ? -1 : 0;
      out[q.id] = clampScore(base + delta);
    }
  }

  return out;
}

function buildTextAnswers(uid: string, monthLabel: string): Record<string, string> {
  const isValeria = uid === 'u_valeria';
  const isSofia = uid === 'u_sofia';
  const isFiama = uid === 'u_fiama';
  const isAlvaro = uid === 'u_alvaro';

  return {
    q_s1_1: isValeria
      ? 'Me entusiasmaría liderar una iniciativa de observabilidad y automatización de despliegues para los proyectos del Wohrx Global Internship Program.'
      : isFiama
        ? 'Me gustaría armar un kit de prototipos interactivos y guías de accesibilidad para todos los equipos del programa.'
        : isAlvaro
          ? 'Impulsar un tablero ágil de articulación entre Marketing, Tecnología y Operaciones para dar mayor visibilidad de metas.'
          : 'Participar en proyectos cross-área que combinen práctica real con mentoría técnica y aprendizaje entre equipos.',
    q_s2_1: isValeria
      ? `Durante ${monthLabel} cerramos los entregables clave del Portal Clientes con buena calidad técnica y sin incidentes en producción.`
      : isSofia
        ? `Pude avanzar con la creatividad de las piezas de ${monthLabel} y sostener el intercambio con Diseño.`
        : isFiama
          ? `Renové los componentes base del Sistema de Marca y acompañé revisiones visuales con otros equipos durante ${monthLabel}.`
          : `Sostuve la cadencia semanal de entregas de ${monthLabel} y mantuve una comunicación clara con mi líder y equipo.`,
    q_s2_2: isValeria
      ? 'Reducir los tiempos de despliegue y dejar cubierta la suite principal de pruebas de integración.'
      : isSofia
        ? 'Publicar el calendario editorial del mes con foco en marca empleadora.'
        : isFiama
          ? 'Publicar la guía visual unificada para redes y Portal Clientes.'
          : `Cumplir el hito principal del área en ${monthLabel} sin retrabajos mayores.`,
    q_s2_3: isSofia
      ? 'Planificar mejor mi semana para no acumular entregas en los últimos dos días y actualizar Notion/Clockify al día.'
      : 'Documentar acuerdos y criterios de cierre con mayor anticipación antes de iniciar cada tarea.',
    q_s2_4: isSofia
      ? 'Debería reservar bloques fijos de foco los lunes y miércoles para revisar avances antes de las reuniones.'
      : 'Compartir aprendizajes cortos con el resto del programa después de cerrar cada proyecto.',
    q_s2_5: isValeria
      ? 'A balancear velocidad de entrega con documentación mínima viable que ayude al resto del equipo.'
      : 'A pedir feedback temprano antes de iterar demasiado tiempo en solitario.',
    q_s2_6: isSofia
      ? 'Se superpusieron cambios de briefs de última hora con entregas semanales; intenté reorganizar prioridades con Martín.'
      : 'Hubo picos de demanda entre proyectos simultáneos; lo resolví repriorizando junto a mi líder.',
    q_s2_7: isSofia
      ? 'Un chequeo breve a mitad de semana para validar prioridades reales y destrabar dependencias.'
      : 'Mantener el espacio 1:1 de seguimiento y claridad temprana sobre prioridades del próximo mes.',
    q_s2_8: isValeria
      ? 'Revisar mi proyección de responsabilidades técnicas para el primer trimestre de 2027.'
      : 'Repasar expectativas y carga estimada para el mes siguiente.',
    q_s4_20: 'La cercanía del equipo, el acompañamiento en las mentorías y el espacio real para aprender haciendo.',
    q_s4_21: 'Alinear con más anticipación las fechas de actividades cross-área para evitar superposiciones.',
    q_s5_9: isValeria
      ? 'Givers Gain® y Aprendizaje continuo: acompañé a pares con revisiones de código y documenté soluciones reutilizables.'
      : 'Construir relaciones y Responsabilidad: cuidé el trato respetuoso y avisé a tiempo cada vez que surgió un desvío.',
    q_s5_10: isSofia
      ? 'Responsabilidad: sostener consistencia en la gestión semanal de tareas y tiempos.'
      : 'Proactividad: proponer mejoras de procesos antes de que aparezcan cuellos de botella.',
    q_s6_11: isSofia
      ? 'Me atrasé una semana con la actualización de Clockify y el dashboard de Notion; ya configuré un recordatorio diario al cierre.'
      : 'Cumplí los compromisos generales; solo reprogramé una sesión avisando con anticipación.',
    q_s7_8: isValeria
      ? 'Release del Portal Clientes completado dentro de SLA, refactor de integraciones y cobertura de tests por encima del 80%.'
      : isFiama
        ? 'Sistema de componentes actualizado en Figma, piezas de campaña entregadas en fecha y revisión UX completa.'
        : `Entregables del período ${monthLabel} cerrados en tiempo y forma con feedback positivo del equipo.`,
    q_s8_4: isSofia
      ? 'Implementar una rutina de planificación los lunes y un check intermedio los miércoles antes de las 16 hs.'
      : 'Definir hitos intermedios visibles al inicio del mes y revisar avances semanalmente.',
    q_s8_5: 'Dejar notas breves de cierre al terminar cada bloque de trabajo importante.',
    q_s8_6: 'Postergar la actualización del tablero de tareas para el último día de la semana.',
    q_s8_7: 'La comunicación transparente con mi líder y la disposición para ayudar a compañeros.',
    q_s8_8: 'Feedback puntual sobre prioridades y espacio para validar enfoques antes de ejecutar.',
    q_s8_9: isSofia
      ? 'Cumplir el 100% de los checks de miércoles y cerrar el mes con tablero y horas al día.'
      : 'Cerrar mis objetivos acordados del próximo mes con seguimiento continuo en la BDC.',
  };
}

function buildExampleAnswers(uid: string): Record<string, string> {
  if (uid === 'u_valeria') {
    return {
      q_s5_1: 'Acompañé a Ivan en la migración de endpoints de reportes compartiendo scripts de prueba.',
      q_s5_2: 'Apliqué patrones de testing aprendidos en el workshop técnico dentro del Portal Clientes.',
      q_s5_4: 'Propuse automatizar los chequeos previos a release para evitar errores repetitivos.',
    };
  }
  if (uid === 'u_fiama') {
    return {
      q_s5_1: 'Armé plantillas editables para que Marketing pueda iterar piezas sin bloqueos.',
      q_s5_3: 'Mantuve la identidad base de Wohrx incorporando tokens modernos de contraste.',
    };
  }
  return {
    q_s5_1: 'Compartí notas y plantillas útiles con compañeros del área para agilizar entregas.',
    q_s5_7: 'Avisé con 48 horas de margen cuando una dependencia externa cambió la fecha estimada.',
  };
}

function buildProposedObjectivesForDec(uid: string): ProposedObjectiveDraft[] {
  if (uid === 'u_valeria') {
    return [
      {
        id: `pobj_dec_${uid}_1`,
        description: 'Documentar arquitectura y guía de despliegue del Portal Clientes.',
        expectedResult: 'Guía publicada en Notion y validada por Nahir e Ivan.',
        dueDate: '2027-01-15',
      },
      {
        id: `pobj_dec_${uid}_2`,
        description: 'Automatizar alertas básicas de latencia y errores en entornos de prueba.',
        expectedResult: 'Monitoreo activo con reporte semanal para el equipo.',
        dueDate: '2027-01-22',
      },
    ];
  }
  if (uid === 'u_sofia') {
    return [
      {
        id: `pobj_dec_${uid}_1`,
        description: 'Sostener cuatro semanas consecutivas el check de avance de campañas los miércoles.',
        expectedResult: '4/4 reportes semanales enviados en fecha con tablero actualizado.',
        dueDate: '2027-01-20',
      },
      {
        id: `pobj_dec_${uid}_2`,
        description: 'Armar checklist de validación previa de briefs junto a Martín.',
        expectedResult: 'Checklist aplicado en todas las piezas de enero sin retrabajos.',
        dueDate: '2027-01-14',
      },
    ];
  }
  if (uid === 'u_fiama') {
    return [
      {
        id: `pobj_dec_${uid}_1`,
        description: 'Completar la librería de componentes UX/UI para Q1 2027.',
        expectedResult: 'Componentes documentados en Figma y revisados con Camila.',
        dueDate: '2027-01-18',
      },
    ];
  }
  return [
    {
      id: `pobj_dec_${uid}_1`,
      description: 'Definir y priorizar los entregables clave de enero 2027 con hitos semanales.',
      expectedResult: 'Plan mensual validado en la reunión BDC y seguimiento activo.',
      dueDate: '2027-01-15',
    },
    {
      id: `pobj_dec_${uid}_2`,
      description: 'Consolidar una mejora concreta en la documentación de procesos del área.',
      expectedResult: 'Documento actualizado y compartido con el equipo.',
      dueDate: '2027-01-24',
    },
  ];
}

/**
 * Perfiles únicamente para los 17 colaboradores evaluados.
 * Ni Administrador ni Mario tienen autoevaluaciones, evaluaciones ni bienestar.
 */
const userBaseProfiles: Record<
  string,
  {
    oct: Record<DimensionKey, number>;
    nov: Record<DimensionKey, number>;
    decSelf?: Record<DimensionKey, number>;
    sat: { autorrealizacion: number; equipo: number; objetivos: number; propuesta: number };
    decNaItems?: string[];
    decStatus: 'abierto' | 'borrador' | 'autoevaluacion_enviada' | 'revisado_lider' | 'reunion_realizada' | 'cerrado';
  }
> = {
  // Liderados por Mario
  u_alvaro: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 4, propuesta: 5 },
    decNaItems: ['q_s6_3', 'q_s6_7'], // Workshops de pasantes: No aplica para coordinador general
    decStatus: 'autoevaluacion_enviada',
  },
  u_betiana: {
    oct: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 5, objetivos: 4, propuesta: 5 },
    decStatus: 'cerrado',
  },
  u_leandro: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 4, objetivos: 4, propuesta: 4 },
    decStatus: 'revisado_lider',
  },

  // Liderados por Álvaro
  u_camila: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 4 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 4, propuesta: 5 },
    decStatus: 'cerrado',
  },
  u_martin: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 5, propuesta: 5 },
    decStatus: 'cerrado',
  },
  u_zoe: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 3, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 5, objetivos: 4, propuesta: 4 },
    decStatus: 'autoevaluacion_enviada',
  },
  u_malena: {
    oct: { resultados_calidad: 3, responsabilidad_autonomia: 3, colaboracion_comunicacion: 4, proactividad_aprendizaje: 3, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 3, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    sat: { autorrealizacion: 4, equipo: 4, objetivos: 3, propuesta: 4 },
    decStatus: 'abierto',
  },
  u_valentin: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 4 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 5, objetivos: 4, propuesta: 5 },
    decStatus: 'cerrado',
  },
  u_nahir: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 4, propuesta: 5 },
    decStatus: 'autoevaluacion_enviada',
  },
  u_eduardo: {
    oct: { resultados_calidad: 3, responsabilidad_autonomia: 3, colaboracion_comunicacion: 3, proactividad_aprendizaje: 3, valores_cultura: 4 },
    nov: { resultados_calidad: 3, responsabilidad_autonomia: 4, colaboracion_comunicacion: 3, proactividad_aprendizaje: 3, valores_cultura: 4 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 3, valores_cultura: 4 },
    sat: { autorrealizacion: 4, equipo: 4, objetivos: 3, propuesta: 4 },
    decStatus: 'revisado_lider',
  },

  // Liderada por Camila (Álvaro NO la ve porque no hay herencia jerárquica)
  u_fiama: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 4, propuesta: 5 },
    decNaItems: ['q_s6_9'], // Clockify marcado como No aplica
    decStatus: 'autoevaluacion_enviada',
  },

  // Liderada por Martín: señales discretas en Oct/Nov (< 3) y un ítem con 2 en Dic
  u_sofia: {
    oct: { resultados_calidad: 3, responsabilidad_autonomia: 2, colaboracion_comunicacion: 3, proactividad_aprendizaje: 3, valores_cultura: 4 },
    nov: { resultados_calidad: 3, responsabilidad_autonomia: 2, colaboracion_comunicacion: 3, proactividad_aprendizaje: 2, valores_cultura: 4 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 3, colaboracion_comunicacion: 3, proactividad_aprendizaje: 3, valores_cultura: 4 },
    sat: { autorrealizacion: 4, equipo: 4, objetivos: 3, propuesta: 4 },
    decStatus: 'autoevaluacion_enviada',
  },

  // Lideradas por Valentin
  u_elizabet: {
    oct: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 5 },
    nov: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 5, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 5, propuesta: 5 },
    decStatus: 'reunion_realizada',
  },
  u_luz: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    decSelf: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 5, objetivos: 4, propuesta: 5 },
    decStatus: 'autoevaluacion_enviada',
  },

  // Liderados por Nahir
  u_valeria: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 5, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    decSelf: { resultados_calidad: 5, responsabilidad_autonomia: 4, colaboracion_comunicacion: 5, proactividad_aprendizaje: 5, valores_cultura: 5 },
    sat: { autorrealizacion: 5, equipo: 5, objetivos: 4, propuesta: 5 },
    decNaItems: ['q_s6_6'], // Ejemplo realista de 'No aplica' excluido del promedio
    decStatus: 'autoevaluacion_enviada',
  },
  u_ivan: {
    oct: { resultados_calidad: 3, responsabilidad_autonomia: 3, colaboracion_comunicacion: 4, proactividad_aprendizaje: 3, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 3, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    sat: { autorrealizacion: 4, equipo: 4, objetivos: 4, propuesta: 4 },
    decStatus: 'borrador',
  },
  u_jennifer: {
    oct: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 4, proactividad_aprendizaje: 4, valores_cultura: 4 },
    nov: { resultados_calidad: 4, responsabilidad_autonomia: 4, colaboracion_comunicacion: 5, proactividad_aprendizaje: 4, valores_cultura: 5 },
    sat: { autorrealizacion: 4, equipo: 5, objetivos: 4, propuesta: 4 },
    decStatus: 'abierto',
  },
};

function buildInitialSeed(): WohrxDatabaseState {
  const selfAssessments: SelfAssessment[] = [];
  const wellbeingResponses: WellbeingResponse[] = [];
  const leaderReviews: LeaderReview[] = [];
  const commitments: Commitment[] = [];

  const getMentor = (uid: string) =>
    MENTOR_ASSIGNMENTS_SEED.find((m) => m.collaboratorId === uid && m.active)?.mentorId ?? 'u_alvaro';

  for (const [uid, prof] of Object.entries(userBaseProfiles)) {
    const mentorId = getMentor(uid);

    // --- OCTUBRE 2026 ---
    const octScale = buildScaleAnswersForTemplate({
      uid,
      monthOffset: 0,
      perfBase: prof.oct,
      satBase: prof.sat,
    });
    const octAvgs = computeDimensionAverages(octScale, FORM_TEMPLATE_V1);

    selfAssessments.push({
      id: `sa_oct_${uid}`,
      cycleId: 'cyc_2026_10',
      userId: uid,
      formTemplateId: FORM_TEMPLATE_V1.id,
      formVersion: FORM_TEMPLATE_V1.version,
      scaleAnswers: octScale,
      textAnswers: buildTextAnswers(uid, 'octubre'),
      exampleAnswers: buildExampleAnswers(uid),
      proposedObjectives: [
        {
          id: `pobj_oct_${uid}_1`,
          description: 'Consolidar la cadencia semanal de entregables y reportes del proyecto.',
          expectedResult: 'Entregas de noviembre sin desvíos de fecha.',
          dueDate: '2026-11-25',
        },
      ],
      dimensionAverages: octAvgs,
      wellbeingCompleted: true,
      status: 'enviada',
      updatedAt: '2026-10-27T16:10:00Z',
      submittedAt: '2026-10-27T16:10:00Z',
    });

    wellbeingResponses.push({
      id: `wb_oct_${uid}`,
      cycleId: 'cyc_2026_10',
      userId: uid,
      mentorId,
      scores: {
        q_s3_1: uid === 'u_sofia' ? 3 : 4,
        q_s3_2: 4,
        q_s3_3: uid === 'u_sofia' ? 3 : 4,
        q_s3_4: 4,
      },
      textAnswers: {
        q_s3_5:
          uid === 'u_sofia'
            ? 'Tuve una semana exigente combinando cursada y entregas de campañas.'
            : 'Me sentí con buena energía y equilibrio general durante octubre.',
      },
      completed: true,
      updatedAt: '2026-10-27T16:10:00Z',
    });

    const octReviewId = `lr_oct_${uid}`;
    leaderReviews.push({
      id: octReviewId,
      cycleId: 'cyc_2026_10',
      collaboratorId: uid,
      mentorId,
      dimensionRatings: {}, // Líder NO califica 1-5 por ahora
      generalFeedback:
        uid === 'u_sofia'
          ? 'Buena iniciativa creativa; trabajemos juntas la planificación semanal para evitar acumulación en los cierres.'
          : 'Mes sólido y consistente. Se valora la claridad para comunicar avances y el compromiso con el equipo.',
      meetingDate: '2026-10-29',
      meetingNotes: 'Repasamos la autoevaluación de octubre y acordamos prioridades claras para noviembre.',
      improvementPlan:
        uid === 'u_sofia'
          ? [
              {
                dimension: 'responsabilidad_autonomia',
                aspectToImprove: 'Planificación semanal y actualización regular de tableros.',
                expectedResult: 'Entregar el 100% de piezas en fecha sin reprogramaciones de último día.',
                collaboratorActions: 'Armar checklist cada lunes y revisar avances los miércoles.',
                wohrxSupport: 'Espacio de 15 min los lunes con Martín para validar prioridades.',
                reviewDate: '2026-11-28',
              },
            ]
          : [],
      bdcStatus: 'cerrado',
      updatedAt: '2026-10-29T18:00:00Z',
      reviewedAt: '2026-10-29T14:00:00Z',
      closedAt: '2026-10-29T18:00:00Z',
    });

    // --- NOVIEMBRE 2026 ---
    const novScale = buildScaleAnswersForTemplate({
      uid,
      monthOffset: 1,
      perfBase: prof.nov,
      satBase: prof.sat,
    });
    const novAvgs = computeDimensionAverages(novScale, FORM_TEMPLATE_V1);

    selfAssessments.push({
      id: `sa_nov_${uid}`,
      cycleId: 'cyc_2026_11',
      userId: uid,
      formTemplateId: FORM_TEMPLATE_V1.id,
      formVersion: FORM_TEMPLATE_V1.version,
      scaleAnswers: novScale,
      textAnswers: buildTextAnswers(uid, 'noviembre'),
      exampleAnswers: buildExampleAnswers(uid),
      proposedObjectives: [
        {
          id: `pobj_nov_${uid}_1`,
          description: 'Cerrar entregables clave de Q4 con documentación actualizada.',
          expectedResult: 'Cierre de diciembre sin pendientes críticos.',
          dueDate: '2026-12-18',
        },
      ],
      dimensionAverages: novAvgs,
      wellbeingCompleted: true,
      status: 'enviada',
      updatedAt: '2026-11-26T15:30:00Z',
      submittedAt: '2026-11-26T15:30:00Z',
    });

    wellbeingResponses.push({
      id: `wb_nov_${uid}`,
      cycleId: 'cyc_2026_11',
      userId: uid,
      mentorId,
      scores: {
        q_s3_1: 4,
        q_s3_2: uid === 'u_sofia' ? 3 : 4,
        q_s3_3: 4,
        q_s3_4: 5,
      },
      textAnswers: {
        q_s3_5: 'Buen acompañamiento del equipo para ordenar el cierre del trimestre.',
      },
      completed: true,
      updatedAt: '2026-11-26T15:30:00Z',
    });

    const novReviewId = `lr_nov_${uid}`;
    leaderReviews.push({
      id: novReviewId,
      cycleId: 'cyc_2026_11',
      collaboratorId: uid,
      mentorId,
      dimensionRatings: {},
      generalFeedback:
        uid === 'u_sofia'
          ? 'Seguimos viendo dificultades en el seguimiento autónomo de entregas y tableros. Reforzamos el acompañamiento en diciembre.'
          : 'Muy buena evolución respecto a octubre. Se nota mayor autonomía y consistencia.',
      meetingDate: '2026-11-29',
      meetingNotes: 'Definimos compromisos concretos para cerrar el último mes del trimestre.',
      improvementPlan:
        uid === 'u_sofia'
          ? [
              {
                dimension: 'responsabilidad_autonomia',
                aspectToImprove: 'Cumplimiento de hitos intermedios y registro en Notion/Clockify.',
                expectedResult: 'Reportar estado de cada entrega 48h antes del cierre durante diciembre.',
                collaboratorActions: 'Usar tablero semanal con fechas límite visibles y bloqueo de agenda.',
                wohrxSupport: 'Revisión intermedia los miércoles con foco en bloqueos reales.',
                reviewDate: '2026-12-20',
              },
            ]
          : [],
      bdcStatus: 'cerrado',
      updatedAt: '2026-11-29T17:20:00Z',
      reviewedAt: '2026-11-28T11:00:00Z',
      closedAt: '2026-11-29T17:20:00Z',
    });

    // Compromisos acordados en Noviembre (aparecen primero en Diciembre)
    commitments.push({
      id: `cmp_nov_${uid}_1`,
      cycleId: 'cyc_2026_11',
      sourceReviewId: novReviewId,
      collaboratorId: uid,
      mentorId,
      description:
        uid === 'u_valeria'
          ? 'Completar refactor del módulo de integraciones y reducir deuda técnica en 20%.'
          : uid === 'u_sofia'
            ? 'Enviar el check de avance de campañas todos los miércoles antes de las 16 hs.'
            : uid === 'u_fiama'
              ? 'Publicar la guía visual actualizada del Sistema de Marca para todo el equipo.'
              : 'Consolidar el cierre de entregables de Q4 con retrospectiva breve del proyecto.',
      expectedResult: 'Entregable validado con el líder antes del cierre de diciembre.',
      ownerRole: 'collaborator',
      dueDate: '2026-12-18',
      progressStatus:
        uid === 'u_betiana' || uid === 'u_camila' || uid === 'u_martin' ? 'cumplido' : 'en_progreso',
      progressNote:
        uid === 'u_valeria'
          ? 'Módulo principal migrado; faltan pruebas finales de integración.'
          : uid === 'u_fiama'
            ? 'Componentes base listos, revisando últimos ajustes con Camila.'
            : 'En curso dentro del plan de diciembre.',
      confirmedByLeader: true,
      createdAt: '2026-11-29T17:20:00Z',
      updatedAt: '2026-12-06T10:15:00Z',
    });

    if (uid === 'u_valeria' || uid === 'u_fiama' || uid === 'u_eduardo' || uid === 'u_alvaro') {
      commitments.push({
        id: `cmp_nov_${uid}_2`,
        cycleId: 'cyc_2026_11',
        sourceReviewId: novReviewId,
        collaboratorId: uid,
        mentorId,
        description:
          uid === 'u_valeria'
            ? 'Hacer una sesión semanal de revisión técnica junto a Nahir sobre arquitectura compartida.'
            : uid === 'u_fiama'
              ? 'Definir junto a Camila la librería de componentes UX para Q1 2027.'
              : uid === 'u_alvaro'
                ? 'Revisar junto a Mario los indicadores de cierre del trimestre.'
                : 'Alinear expectativas de carga operativa antes del receso de fin de año.',
        expectedResult: 'Acuerdo documentado y operativo antes del 21 de diciembre.',
        ownerRole: 'shared',
        dueDate: '2026-12-21',
        progressStatus: uid === 'u_valeria' ? 'cumplido' : 'pendiente',
        progressNote:
          uid === 'u_valeria'
            ? 'Realizamos 2 sesiones muy productivas.'
            : 'Agendado para revisar en la BDC de diciembre.',
        confirmedByLeader: true,
        createdAt: '2026-11-29T17:20:00Z',
        updatedAt: '2026-12-05T14:00:00Z',
      });
    }

    // --- DICIEMBRE 2026 (Ciclo abierto actual) ---
    if (prof.decSelf) {
      const decOverrides: Record<string, ScaleAnswerValue> =
        uid === 'u_sofia' ? { q_s6_8: 2, q_s6_9: 2 } : {};
      const decScale = buildScaleAnswersForTemplate({
        uid,
        monthOffset: 2,
        perfBase: prof.decSelf,
        satBase: prof.sat,
        naQuestionIds: prof.decNaItems,
        overrides: decOverrides,
      });
      const decAvgs = computeDimensionAverages(decScale, FORM_TEMPLATE_V1);
      const proposedObjs = buildProposedObjectivesForDec(uid);
      const decSaId = `sa_dec_${uid}`;

      selfAssessments.push({
        id: decSaId,
        cycleId: 'cyc_2026_12',
        userId: uid,
        formTemplateId: FORM_TEMPLATE_V1.id,
        formVersion: FORM_TEMPLATE_V1.version,
        scaleAnswers: decScale,
        textAnswers: buildTextAnswers(uid, 'diciembre'),
        exampleAnswers: buildExampleAnswers(uid),
        proposedObjectives: proposedObjs,
        dimensionAverages: decAvgs,
        wellbeingCompleted: true,
        status: 'enviada',
        updatedAt: '2026-12-07T11:20:00Z',
        submittedAt: '2026-12-07T11:20:00Z',
      });

      wellbeingResponses.push({
        id: `wb_dec_${uid}`,
        cycleId: 'cyc_2026_12',
        userId: uid,
        mentorId,
        scores: {
          q_s3_1: uid === 'u_sofia' ? 3 : 4,
          q_s3_2: 4,
          q_s3_3: uid === 'u_sofia' ? 3 : 4,
          q_s3_4: 5,
        },
        textAnswers: {
          q_s3_5:
            uid === 'u_sofia'
              ? 'Un poco cansada por exámenes finales, pero motivada para cerrar bien el año.'
              : 'Muy buen clima de equipo en el cierre de año.',
        },
        completed: true,
        updatedAt: '2026-12-07T11:20:00Z',
      });

      const decReviewId = `lr_dec_${uid}`;
      const decBdcStatus: BdcStatus =
        prof.decStatus === 'borrador' ? 'abierto' : prof.decStatus;
      const isMeetingDone =
        decBdcStatus === 'cerrado' || decBdcStatus === 'reunion_realizada';

      leaderReviews.push({
        id: decReviewId,
        cycleId: 'cyc_2026_12',
        collaboratorId: uid,
        mentorId,
        dimensionRatings: {},
        generalFeedback: isMeetingDone
          ? 'Excelente cierre de trimestre. Valoramos mucho el compromiso, la autonomía y la colaboración con el equipo.'
          : '',
        meetingDate: isMeetingDone ? '2026-12-08' : undefined,
        meetingNotes: isMeetingDone
          ? 'Repasamos los objetivos propuestos en la Sección 8 y los confirmamos como compromisos para enero.'
          : '',
        improvementPlan: [],
        bdcStatus: decBdcStatus,
        updatedAt: '2026-12-08T17:00:00Z',
        reviewedAt:
          decBdcStatus === 'revisado_lider' || isMeetingDone
            ? '2026-12-08T14:00:00Z'
            : undefined,
        closedAt: decBdcStatus === 'cerrado' ? '2026-12-08T17:00:00Z' : undefined,
      });

      // Conectar los objetivos propuestos en Sección 8 al módulo de compromisos:
      // Si la reunión ya se realizó/cerró -> confirmados ('pendiente'); si no -> 'propuesto_colaborador'
      for (let i = 0; i < proposedObjs.length; i++) {
        const po = proposedObjs[i];
        commitments.push({
          id: `cmp_dec_${uid}_${i + 1}`,
          cycleId: 'cyc_2026_12',
          sourceReviewId: isMeetingDone ? decReviewId : undefined,
          sourceSelfAssessmentId: decSaId,
          collaboratorId: uid,
          mentorId,
          description: po.description,
          expectedResult: po.expectedResult,
          ownerRole: 'collaborator',
          dueDate: po.dueDate,
          progressStatus: isMeetingDone ? 'pendiente' : 'propuesto_colaborador',
          progressNote: isMeetingDone
            ? 'Confirmado junto al líder en la reunión BDC de diciembre.'
            : 'Propuesto en la Sección 8 de la autoevaluación — pendiente de confirmación en la reunión BDC.',
          confirmedByLeader: isMeetingDone,
          createdAt: '2026-12-07T11:20:00Z',
          updatedAt: isMeetingDone ? '2026-12-08T17:00:00Z' : '2026-12-07T11:20:00Z',
        });
      }
    } else if (prof.decStatus === 'borrador') {
      // Borrador parcial para Ivan Ales (para probar retomar y autoguardado)
      const draftScale: Record<string, ScaleAnswerValue> = {
        q_s4_1: 4,
        q_s4_2: 4,
        q_s4_3: 4,
        q_s5_1: 4,
        q_s5_2: 4,
      };
      selfAssessments.push({
        id: `sa_dec_${uid}`,
        cycleId: 'cyc_2026_12',
        userId: uid,
        formTemplateId: FORM_TEMPLATE_V1.id,
        formVersion: FORM_TEMPLATE_V1.version,
        scaleAnswers: draftScale,
        textAnswers: {
          q_s1_1: 'Me interesaría trabajar en la mejora de performance de APIs internas.',
          q_s2_1: 'Migré los endpoints de reportes sin incidencias en producción.',
        },
        exampleAnswers: {},
        proposedObjectives: [
          {
            id: 'pobj_dec_u_ivan_1',
            description: 'Completar la suite de pruebas de regresión en Plataforma Core.',
            expectedResult: 'Cobertura crítica automatizada antes del 20 de enero.',
            dueDate: '2027-01-20',
          },
        ],
        dimensionAverages: computeDimensionAverages(draftScale, FORM_TEMPLATE_V1),
        wellbeingCompleted: false,
        status: 'borrador',
        updatedAt: '2026-12-08T15:40:00Z',
      });

      leaderReviews.push({
        id: `lr_dec_${uid}`,
        cycleId: 'cyc_2026_12',
        collaboratorId: uid,
        mentorId,
        dimensionRatings: {},
        generalFeedback: '',
        meetingNotes: '',
        improvementPlan: [],
        bdcStatus: 'abierto',
        updatedAt: '2026-12-01T09:00:00Z',
      });
    } else {
      // Abierto sin empezar (Malena Duarte, Jennifer Pintos)
      leaderReviews.push({
        id: `lr_dec_${uid}`,
        cycleId: 'cyc_2026_12',
        collaboratorId: uid,
        mentorId,
        dimensionRatings: {},
        generalFeedback: '',
        meetingNotes: '',
        improvementPlan: [],
        bdcStatus: 'abierto',
        updatedAt: '2026-12-01T09:00:00Z',
      });
    }
  }

  const objectives: Objective[] = [
    {
      id: 'obj_1',
      userId: 'u_valeria',
      title: 'Consolidar arquitectura del Portal Clientes',
      expectedResult: 'Latencia menor a 300ms y cobertura de tests > 80%.',
      dueDate: '2026-12-20',
      status: 'completado',
      proposedBy: 'u_valeria',
      agreedByLeader: true,
      leaderNote: 'Excelente resultado logrado en noviembre y diciembre.',
      createdAt: '2026-10-05T10:00:00Z',
      updatedAt: '2026-12-06T12:00:00Z',
    },
    {
      id: 'obj_2',
      userId: 'u_ivan',
      title: 'Automatizar pruebas de regresión de Plataforma Core',
      expectedResult: 'Suite integrada al flujo de CI validada junto a Nahir.',
      dueDate: '2026-12-22',
      status: 'en_progreso',
      proposedBy: 'u_ivan',
      agreedByLeader: true,
      createdAt: '2026-11-02T10:00:00Z',
      updatedAt: '2026-12-07T09:00:00Z',
    },
    {
      id: 'obj_3',
      userId: 'u_fiama',
      title: 'Renovar kit visual del Sistema de Marca',
      expectedResult: 'Templates en Figma listos para redes y Portal Clientes.',
      dueDate: '2026-12-19',
      status: 'en_progreso',
      proposedBy: 'u_fiama',
      agreedByLeader: true,
      createdAt: '2026-10-12T10:00:00Z',
      updatedAt: '2026-12-04T15:00:00Z',
    },
    {
      id: 'obj_4',
      userId: 'u_sofia',
      title: 'Implementar seguimiento semanal de entregas de campañas sin desvíos',
      expectedResult: '4 semanas consecutivas cumpliendo entregas en fecha.',
      dueDate: '2026-12-20',
      status: 'bloqueado',
      proposedBy: 'u_martin',
      agreedByLeader: true,
      leaderNote: 'Revisar en la BDC de diciembre qué bloqueos persisten con briefs.',
      createdAt: '2026-11-01T10:00:00Z',
      updatedAt: '2026-12-05T11:00:00Z',
    },
    {
      id: 'obj_5',
      userId: 'u_alvaro',
      title: 'Alinear plan de metas cross-área para Q1 2027',
      expectedResult: 'Prioridades acordadas con Mario y los referentes de área.',
      dueDate: '2026-12-18',
      status: 'en_progreso',
      proposedBy: 'u_alvaro',
      agreedByLeader: true,
      createdAt: '2026-10-10T10:00:00Z',
      updatedAt: '2026-12-07T16:00:00Z',
    },
    {
      id: 'obj_6',
      userId: 'u_jennifer',
      title: 'Estandarizar tableros de seguimiento de proyectos digitales',
      expectedResult: 'Todos los proyectos activos con hitos y riesgos visibles.',
      dueDate: '2026-12-22',
      status: 'pendiente',
      proposedBy: 'u_jennifer',
      agreedByLeader: false,
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'obj_7',
      userId: 'u_zoe',
      title: 'Cierre de relevamiento operativo Q4',
      expectedResult: 'Manual de procedimientos actualizado y validado con RRHH y Operaciones.',
      dueDate: '2026-12-18',
      status: 'completado',
      proposedBy: 'u_zoe',
      agreedByLeader: true,
      createdAt: '2026-10-08T10:00:00Z',
      updatedAt: '2026-12-06T18:00:00Z',
    },
    {
      id: 'obj_8',
      userId: 'u_malena',
      title: 'Actualizar guía de onboarding para nuevas incorporaciones',
      expectedResult: 'Checklist adoptado por líderes de todas las áreas.',
      dueDate: '2026-12-23',
      status: 'en_progreso',
      proposedBy: 'u_malena',
      agreedByLeader: true,
      createdAt: '2026-11-05T10:00:00Z',
      updatedAt: '2026-12-03T14:00:00Z',
    },
  ];

  const hrUserIds = ['u_zoe', 'u_malena', 'u_valentin', 'u_elizabet', 'u_luz'];

  const notifications: AppNotification[] = [
    {
      id: 'not_1',
      userId: 'u_ivan',
      type: 'reminder',
      title: 'Autoevaluación de Diciembre en borrador',
      message: 'Tenés un borrador guardado de tu BDC mensual v1.0 de Diciembre 2026. Fecha límite: 22 Dic.',
      emailSubject: '[Wohrx BDC] Recordatorio: retomá tu autoevaluación de Diciembre',
      emailPreview: 'Hola Ivan, podés retomar tu borrador de BDC mensual v1.0 desde la sección donde quedaste antes del 22/12.',
      read: false,
      createdAt: '2026-12-08T09:00:00Z',
      relatedCycleId: 'cyc_2026_12',
    },
    {
      id: 'not_2',
      userId: 'u_jennifer',
      type: 'reminder',
      title: 'Autoevaluación de Diciembre abierta',
      message: 'El ciclo de Diciembre 2026 (BDC mensual v1.0) ya está habilitado.',
      emailSubject: '[Wohrx BDC] Ya podés completar tu BDC de Diciembre',
      emailPreview: 'Hola Jennifer, se habilitó el período Diciembre 2026 del Wohrx Global Internship Program.',
      read: false,
      createdAt: '2026-12-07T09:00:00Z',
      relatedCycleId: 'cyc_2026_12',
    },
    {
      id: 'not_3',
      userId: 'u_nahir',
      type: 'review_ready',
      title: 'Valeria Fernández envió su autoevaluación',
      message: 'Ya podés consultar el resumen previo a la reunión BDC y confirmar sus objetivos propuestos.',
      emailSubject: '[Wohrx BDC] Autoevaluación lista para revisar: Valeria Fernández',
      emailPreview: 'Hola Nahir, Valeria Fernández envió su BDC mensual v1.0 de Diciembre 2026.',
      read: false,
      createdAt: '2026-12-07T11:25:00Z',
      relatedCycleId: 'cyc_2026_12',
      relatedUserId: 'u_valeria',
    },
    {
      id: 'not_4',
      userId: 'u_mario',
      type: 'review_ready',
      title: 'Álvaro Vargas envió su autoevaluación',
      message: 'Disponible para preparar la reunión BDC de Diciembre 2026.',
      emailSubject: '[Wohrx BDC] Autoevaluación lista para revisar: Álvaro Vargas',
      emailPreview: 'Hola Mario, Álvaro Vargas completó su BDC mensual v1.0 de Diciembre 2026.',
      read: false,
      createdAt: '2026-12-07T11:30:00Z',
      relatedCycleId: 'cyc_2026_12',
      relatedUserId: 'u_alvaro',
    },
    {
      id: 'not_5',
      userId: 'u_martin',
      type: 'low_rating_alert',
      title: 'Señal discreta de acompañamiento: Sofía Caiguara',
      message: 'Sofía registró señales en Responsabilidad y autonomía durante Oct y Nov, y 2 ítems con puntaje 2 en Dic. Revisá su resumen previo a la BDC.',
      emailSubject: '[Wohrx BDC] Señal discreta previa a la BDC — Sofía Caiguara',
      emailPreview: 'Hola Martín, te sugerimos conversar en la próxima BDC cómo acompañar a Sofía en planificación semanal.',
      read: false,
      createdAt: '2026-12-07T12:00:00Z',
      relatedCycleId: 'cyc_2026_12',
      relatedUserId: 'u_sofia',
    },
    ...hrUserIds.map((hrId, idx) => ({
      id: `not_hr_alert_${idx + 1}`,
      userId: hrId,
      type: 'low_rating_alert' as const,
      title: 'Aviso discreto RR. HH.: seguimiento en Marketing y Business Development',
      message: 'Se detectó seguimiento sostenido en dos ciclos consecutivos. Coordinar apoyo con el líder directo (Martín Wunkhaus) sin exponer respuestas individuales.',
      emailSubject: '[Wohrx BDC · RR. HH.] Aviso discreto de acompañamiento',
      emailPreview: 'Aviso confidencial para RRHH y Operaciones: coordinar acompañamiento con Martín Wunkhaus.',
      read: false,
      createdAt: '2026-12-01T10:00:00Z',
      relatedCycleId: 'cyc_2026_11',
      relatedUserId: 'u_sofia',
    })),
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud_1',
      actorId: 'u_admin',
      actorName: 'Administrador',
      entityType: 'form_template',
      entityId: FORM_TEMPLATE_V1.id,
      action: 'create_version',
      previousValue: 'Sin plantilla',
      newValue: 'BDC mensual v1.0 (8 secciones, 62 preguntas activas)',
      summary: 'Administrador cargó la plantilla oficial BDC mensual v1.0 con 5 escalas reutilizables.',
      timestamp: '2026-09-25T10:00:00Z',
    },
    {
      id: 'aud_2',
      actorId: 'u_admin',
      actorName: 'Administrador',
      entityType: 'review_cycle',
      entityId: 'cyc_2026_12',
      action: 'create_cycle',
      previousValue: 'Sin ciclo',
      newValue: 'Diciembre 2026 · BDC mensual v1.0 (versión congelada) · 17 evaluaciones',
      summary: 'Administrador abrió el período Diciembre 2026 congelando la versión v1.0 para los 17 colaboradores.',
      timestamp: '2026-12-01T09:00:00Z',
    },
    {
      id: 'aud_3',
      actorId: 'u_admin',
      actorName: 'Administrador',
      entityType: 'mentor_assignment',
      entityId: 'ma_15',
      action: 'verify_structure',
      previousValue: 'Estructura inicial',
      newValue: '17 colaboradores con líder directo único',
      summary: 'Administrador validó la estructura de 18 personas + 1 cuenta de sistema y 17 asignaciones directas.',
      timestamp: '2026-12-01T09:05:00Z',
    },
  ];

  return {
    roles: ROLES_SEED,
    users: USERS_SEED,
    mentorAssignments: MENTOR_ASSIGNMENTS_SEED,
    scales: SCALES_CATALOG_SEED,
    formTemplates: FORM_TEMPLATES_SEED,
    reviewCycles: REVIEW_CYCLES_SEED,
    selfAssessments,
    wellbeingResponses,
    leaderReviews,
    objectives,
    commitments,
    notifications,
    auditLogs,
  };
}

export const INITIAL_WOHRX_DB: WohrxDatabaseState = buildInitialSeed();
