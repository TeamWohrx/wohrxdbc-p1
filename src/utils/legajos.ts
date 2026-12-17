import { User, ValidationResult } from '../types/bdc';

const LEGAJO_REGEX = /^[a-zA-Z0-9._-]+$/;

/**
 * Legajos iniciales por defecto (sin legajo para Mario ni Jennifer Pintos).
 * Nota: Tomás Fleitas (WHX8523) corresponde a Valentin Fleitas (u_valentin).
 */
export const DEFAULT_USER_LEGAJOS: Record<string, string> = {
  u_admin: 'administrador',
  u_camila: 'WHX4817',
  u_martin: 'WHX2649',
  u_nahir: 'WHX6915',
  u_eduardo: 'WHX3248',
  u_zoe: 'WHX5631',
  u_malena: 'WHX4076',
  u_valentin: 'WHX8523',
  u_alvaro: 'WHX1743',
  u_valeria: 'WHXN101',
  u_ivan: 'WHXN105',
  u_fiama: 'WHXN103',
  u_betiana: 'WHXN104',
  u_leandro: 'WHXN106',
  u_elizabet: 'WHXN107',
  u_luz: 'WHXN108',
  u_sofia: 'WHXN109',
};

export const INITIAL_WOHRX_LEGAJOS_TEXT = [
  'Camila Correa\tWHX4817',
  'Martín Wunkhaus\tWHX2649',
  'Nahir Mendoza\tWHX6915',
  'Eduardo Donaire\tWHX3248',
  'Zoe Padilla\tWHX5631',
  'Malena Duarte\tWHX4076',
  'Valentin Fleitas\tWHX8523',
  'Álvaro Vargas\tWHX1743',
  'Valeria Fernández\tWHXN101',
  'Ivan Ales\tWHXN105',
  'Fiama Mesa\tWHXN103',
  'Betiana Garnero\tWHXN104',
  'Leandro Yannelli\tWHXN106',
  'Elizabet Castellanos\tWHXN107',
  'Luz Torres\tWHXN108',
  'Sofía Caiguara\tWHXN109',
].join('\n');

export function normalizeLegajo(value: string): string {
  return value.trim();
}

export function normalizeLegajoKey(value: string): string {
  return value.trim().toLowerCase();
}

export function validateLegajoFormat(legajo: string): ValidationResult {
  const clean = normalizeLegajo(legajo);
  if (!clean) {
    return { ok: false, error: 'El número de legajo no puede estar vacío.' };
  }
  if (clean.length > 40) {
    return { ok: false, error: 'El número de legajo no puede superar los 40 caracteres.' };
  }
  if (!LEGAJO_REGEX.test(clean)) {
    return {
      ok: false,
      error: 'El legajo solo puede contener letras, números, puntos, guiones o guiones bajos (sin espacios).',
    };
  }
  return { ok: true };
}

export function normalizePersonName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function nameTokensSortedKey(name: string): string {
  const normalized = normalizePersonName(name);
  if (!normalized) return '';
  return normalized.split(' ').filter(Boolean).sort().join(' ');
}

export interface ParsedLegajoRow {
  rowIndex: number;
  rawLine: string;
  name: string;
  legajo: string;
}

function looksLikeLegajoToken(val: string): boolean {
  const clean = val.trim();
  if (!clean || /\s/.test(clean)) return false;
  return /^(whx|leg|[a-z]*\d+[a-z0-9._-]*)$/i.test(clean) || (/\d/.test(clean) && LEGAJO_REGEX.test(clean));
}

function isHeaderLine(colA: string, colB: string): boolean {
  const a = normalizePersonName(colA);
  const b = normalizePersonName(colB);
  const headerWords = new Set(['nombre', 'nombres', 'apellido', 'integrante', 'colaborador', 'legajo', 'legajos', 'usuario']);
  return (headerWords.has(a) || a.includes('nombre')) && (headerWords.has(b) || b.includes('legajo'));
}

/**
 * Parsea texto pegado o CSV/TSV con columnas de nombre y legajo.
 * Soporta tabulación, punto y coma, coma, pipe (|) o espacios múltiples.
 * Detecta automáticamente el orden de columnas (Nombre | Legajo o Legajo | Nombre).
 */
export function parseLegajoImportText(rawText: string): ParsedLegajoRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedLegajoRow[] = [];
  let nameFirst = true;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    let parts: string[] = [];

    if (line.includes('\t')) {
      parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
    } else if (line.includes(';')) {
      parts = line.split(';').map((p) => p.trim()).filter(Boolean);
    } else if (line.includes('|')) {
      parts = line.split('|').map((p) => p.trim()).filter(Boolean);
    } else if (line.includes(',')) {
      parts = line.split(',').map((p) => p.trim()).filter(Boolean);
    } else if (/\s{2,}/.test(line)) {
      parts = line.split(/\s{2,}/).map((p) => p.trim()).filter(Boolean);
    } else {
      const tokens = line.split(/\s+/).filter(Boolean);
      if (tokens.length >= 2) {
        const first = tokens[0];
        const last = tokens[tokens.length - 1];
        if (looksLikeLegajoToken(last) && !looksLikeLegajoToken(first)) {
          parts = [tokens.slice(0, -1).join(' '), last];
        } else if (looksLikeLegajoToken(first) && !looksLikeLegajoToken(last)) {
          parts = [first, tokens.slice(1).join(' ')];
        } else {
          parts = [tokens.slice(0, -1).join(' '), last];
        }
      }
    }

    if (parts.length < 2) {
      rows.push({
        rowIndex: i + 1,
        rawLine: line,
        name: line,
        legajo: '',
      });
      continue;
    }

    const col0 = parts[0].replace(/^["']|["']$/g, '').trim();
    const col1 = parts[1].replace(/^["']|["']$/g, '').trim();

    if (i === 0 && isHeaderLine(col0, col1)) {
      const n0 = normalizePersonName(col0);
      nameFirst = !n0.includes('legajo');
      continue;
    }

    let name = nameFirst ? col0 : col1;
    let legajo = nameFirst ? col1 : col0;

    if (looksLikeLegajoToken(name) && !looksLikeLegajoToken(legajo)) {
      const tmp = name;
      name = legajo;
      legajo = tmp;
    }

    rows.push({
      rowIndex: i + 1,
      rawLine: line,
      name,
      legajo: normalizeLegajo(legajo),
    });
  }

  return rows;
}

export type LegajoPreviewStatus =
  | 'matched'
  | 'ambiguous'
  | 'unmatched'
  | 'conflict'
  | 'invalid';

export interface LegajoImportPreviewItem {
  rowIndex: number;
  rawLine: string;
  importedName: string;
  legajo: string;
  status: LegajoPreviewStatus;
  matchedUserId: string | null;
  candidateUserIds: string[];
  suggestedUserId: string | null;
  reason?: string;
}

const SORTED_NAME_ALIASES: Record<string, string> = {
  [nameTokensSortedKey('Tomás Fleitas')]: nameTokensSortedKey('Valentin Fleitas'),
};

function findMatchedCandidates(importedName: string, candidates: User[]): {
  exactMatches: User[];
  suggestedUser: User | null;
} {
  const normTarget = normalizePersonName(importedName);
  const sortedTarget = nameTokensSortedKey(importedName);
  if (!normTarget) return { exactMatches: [], suggestedUser: null };

  // 1. Exacto sin tildes / mayúsculas
  const direct = candidates.filter((u) => normalizePersonName(u.name) === normTarget);
  if (direct.length > 0) return { exactMatches: direct, suggestedUser: null };

  // 2. Mismo conjunto de palabras en cualquier orden (Nombre Apellido <-> Apellido Nombre)
  const tokenOrderMatches = candidates.filter(
    (u) => nameTokensSortedKey(u.name) === sortedTarget
  );
  if (tokenOrderMatches.length > 0) {
    return { exactMatches: tokenOrderMatches, suggestedUser: null };
  }

  // 3. Equivalencias conocidas (ej. Tomás Fleitas -> Valentin Fleitas)
  const aliasedSortedTarget = SORTED_NAME_ALIASES[sortedTarget];
  if (aliasedSortedTarget) {
    const aliasMatches = candidates.filter(
      (u) => nameTokensSortedKey(u.name) === aliasedSortedTarget
    );
    if (aliasMatches.length > 0) {
      return { exactMatches: aliasMatches, suggestedUser: null };
    }
  }

  // 3. Sugerencia parcial por apellido / tokens compartidos (no asigna automático, solo sugiere)
  const targetTokens = normTarget.split(' ').filter((t) => t.length >= 3);
  let bestUser: User | null = null;
  let bestScore = 0;

  for (const u of candidates) {
    const userTokens = normalizePersonName(u.name).split(' ').filter((t) => t.length >= 3);
    const shared = targetTokens.filter((t) => userTokens.includes(t)).length;
    if (shared > bestScore) {
      bestScore = shared;
      bestUser = u;
    }
  }

  return {
    exactMatches: [],
    suggestedUser: bestScore > 0 ? bestUser : null,
  };
}

export function buildLegajoImportPreview(
  rows: ParsedLegajoRow[],
  users: User[]
): LegajoImportPreviewItem[] {
  const activePeople = users.filter((u) => u.active && !u.isSystemAccount);

  const legajoCountInBatch = new Map<string, number>();
  for (const r of rows) {
    const key = normalizeLegajoKey(r.legajo);
    if (!key) continue;
    legajoCountInBatch.set(key, (legajoCountInBatch.get(key) ?? 0) + 1);
  }

  return rows.map((row) => {
    const formatCheck = validateLegajoFormat(row.legajo);
    if (!formatCheck.ok) {
      return {
        rowIndex: row.rowIndex,
        rawLine: row.rawLine,
        importedName: row.name,
        legajo: row.legajo,
        status: 'invalid',
        matchedUserId: null,
        candidateUserIds: [],
        suggestedUserId: null,
        reason: formatCheck.error,
      };
    }

    const { exactMatches, suggestedUser } = findMatchedCandidates(row.name, activePeople);
    const legKey = normalizeLegajoKey(row.legajo);
    const isDupInBatch = (legajoCountInBatch.get(legKey) ?? 0) > 1;

    if (exactMatches.length === 1) {
      const target = exactMatches[0];
      const existingOwner = users.find(
        (u) =>
          u.active &&
          u.id !== target.id &&
          u.legajo &&
          normalizeLegajoKey(u.legajo) === legKey
      );

      if (isDupInBatch || existingOwner) {
        return {
          rowIndex: row.rowIndex,
          rawLine: row.rawLine,
          importedName: row.name,
          legajo: row.legajo,
          status: 'conflict',
          matchedUserId: target.id,
          candidateUserIds: [target.id],
          suggestedUserId: null,
          reason: isDupInBatch
            ? `El legajo ${row.legajo} está repetido en el listado.`
            : `El legajo ${row.legajo} ya pertenece a ${existingOwner?.name}.`,
        };
      }

      return {
        rowIndex: row.rowIndex,
        rawLine: row.rawLine,
        importedName: row.name,
        legajo: row.legajo,
        status: 'matched',
        matchedUserId: target.id,
        candidateUserIds: [target.id],
        suggestedUserId: null,
      };
    }

    if (exactMatches.length > 1) {
      return {
        rowIndex: row.rowIndex,
        rawLine: row.rawLine,
        importedName: row.name,
        legajo: row.legajo,
        status: 'ambiguous',
        matchedUserId: null,
        candidateUserIds: exactMatches.map((u) => u.id),
        suggestedUserId: null,
        reason: `Coincide con ${exactMatches.length} integrantes activos.`,
      };
    }

    return {
      rowIndex: row.rowIndex,
      rawLine: row.rawLine,
      importedName: row.name,
      legajo: row.legajo,
      status: 'unmatched',
      matchedUserId: null,
      candidateUserIds: [],
      suggestedUserId: suggestedUser?.id ?? null,
      reason: suggestedUser
        ? `No se encontró coincidencia exacta. Posible sugerencia: ${suggestedUser.name}.`
        : 'No se encontró un integrante activo con ese nombre.',
    };
  });
}
