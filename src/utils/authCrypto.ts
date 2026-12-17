import { UserCredential } from '../types/bdc';

const PBKDF2_ITERATIONS = 120_000;
const PASSWORD_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hash(
  plainPassword: string,
  saltHex: string,
  iterations: number
): Promise<string> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Web Crypto API no está disponible en este navegador.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(plainPassword),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

/**
 * Genera una contraseña aleatoria legible (sin caracteres ambiguos 0/O/1/I/l)
 * usando CSPRNG del navegador.
 */
export function generateRandomPassword(length = 10): string {
  const randomValues = new Uint32Array(length);
  window.crypto.getRandomValues(randomValues);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += PASSWORD_CHARSET[randomValues[i] % PASSWORD_CHARSET.length];
  }
  return out;
}

/**
 * Crea un registro de credencial con salt aleatorio y hash PBKDF2-SHA256.
 * Nunca incluye ni persiste la contraseña en texto plano.
 */
export async function createPasswordCredentialRecord(params: {
  userId: string;
  legajo: string;
  plainPassword: string;
  updatedBy: string;
}): Promise<UserCredential> {
  const { userId, legajo, plainPassword, updatedBy } = params;
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  const passwordSalt = bytesToHex(saltBytes);
  const passwordHash = await derivePbkdf2Hash(plainPassword, passwordSalt, PBKDF2_ITERATIONS);

  return {
    id: userId,
    userId,
    legajo: legajo.trim().toLowerCase(),
    passwordSalt,
    passwordHash,
    algorithm: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
}

export async function verifyPassword(
  plainPassword: string,
  credential: UserCredential
): Promise<boolean> {
  if (!plainPassword || !credential.passwordSalt || !credential.passwordHash) {
    return false;
  }
  const iterations = credential.iterations > 0 ? credential.iterations : PBKDF2_ITERATIONS;
  const candidateHash = await derivePbkdf2Hash(
    plainPassword,
    credential.passwordSalt,
    iterations
  );
  return constantTimeEqual(candidateHash, credential.passwordHash);
}
