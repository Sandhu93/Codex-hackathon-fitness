import { createHash, createPrivateKey, createPublicKey } from 'node:crypto';
import { AeadId, CipherSuite, KdfId, KemId } from 'hpke-js';
import { CompactSign, compactVerify } from 'jose';
import type { PlanCodeClaims, ReportEnvelope } from '@acl-rehab/shared';

export const PLAN_QR_MAX_BYTES = 1_200;
export const REPORT_MAX_BYTES = 10 * 1024 * 1024;

const suite = new CipherSuite({
  kem: KemId.DhkemX25519HkdfSha256,
  kdf: KdfId.HkdfSha256,
  aead: AeadId.Aes256Gcm,
});

const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export interface PlanVerificationContext {
  now?: Date;
  clinicId?: string;
  patientCode?: string;
  minimumVersion?: number;
}

export interface DomainCrypto {
  signingKeyId: string;
  recipientKeyId: string;
  signPlan(claims: PlanCodeClaims): Promise<string>;
  verifyPlan(token: string, context?: PlanVerificationContext): Promise<unknown>;
  openReport(envelope: ReportEnvelope): Promise<unknown>;
}

export class FormatError extends Error {}

function validString(input: string): string {
  if (/\p{Surrogate}/u.test(input)) throw new FormatError('Invalid Unicode');
  return JSON.stringify(input);
}

export function canonicalJson(input: unknown): string {
  if (input === null) return 'null';
  if (typeof input === 'string') return validString(input);
  if (typeof input === 'boolean') return JSON.stringify(input);
  if (typeof input === 'number' && Number.isFinite(input)) return JSON.stringify(input);
  if (Array.isArray(input)) return '[' + input.map(canonicalJson).join(',') + ']';
  if (input !== null && typeof input === 'object' && Object.getPrototypeOf(input) === Object.prototype) {
    const record = input as Record<string, unknown>;
    const fields = Object.keys(record).sort().map((key) => validString(key) + ':' + canonicalJson(record[key]));
    return '{' + fields.join(',') + '}';
  }
  throw new FormatError('Invalid JSON value');
}

export function contentHash(input: unknown): string {
  return createHash('sha256').update(canonicalJson(input), 'utf8').digest('base64url');
}

function strictJson(bytes: Uint8Array): unknown {
  const source = utf8Decoder.decode(bytes);
  const value: unknown = JSON.parse(source);

  // JSON.parse has already checked grammar. Inspect the tokens it would silently
  // collapse so both the signer and importer have one interpretation.
  const containers: (Set<string> | null)[] = [];
  const tokens = /"(?:[^"\\]|\\.)*"|[{}\[\]]/g;
  const fieldDelimiter = /\s*:/y;
  for (const token of source.matchAll(tokens)) {
    if (token[0] === '{' || token[0] === '[') {
      containers.push(token[0] === '{' ? new Set<string>() : null);
      if (containers.length > 64) throw new FormatError('JSON nesting limit exceeded');
    } else if (token[0] === '}' || token[0] === ']') {
      containers.pop();
    } else {
      fieldDelimiter.lastIndex = (token.index ?? 0) + token[0].length;
      if (!fieldDelimiter.test(source)) continue;
      const fields = containers.at(-1);
      const field = JSON.parse(token[0]) as string;
      if (!fields || fields.has(field)) throw new FormatError('Duplicate JSON key');
      fields.add(field);
    }
  }
  return value;
}

function keyId(value: string | undefined, variable: string): string {
  if (!value || !/^[A-Za-z0-9_-]{1,32}$/.test(value)) throw new Error(variable + ' must be a 1–32 character key ID');
  return value;
}

function keyPem(value: string | undefined, variable: string): string {
  if (!value) throw new Error(variable + ' is required');
  return value.replace(/\\n/g, '\n');
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new FormatError('Malformed base64url');
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.toString('base64url') !== value) throw new FormatError('Malformed base64url');
  return Uint8Array.from(bytes);
}

function checkPlanAuthorization(value: unknown, context: PlanVerificationContext) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new FormatError('Invalid plan claims');
  const claims = value as Partial<PlanCodeClaims>;
  const { i, e, n } = claims;
  if (claims.v !== 1 || claims.s !== true || typeof claims.a !== 'string' || typeof claims.p !== 'string'
    || typeof i !== 'number' || typeof e !== 'number' || typeof n !== 'number'
    || !Number.isSafeInteger(i) || !Number.isSafeInteger(e) || !Number.isSafeInteger(n)
    || i < 0 || e <= i || n < 1) {
    throw new FormatError('Invalid plan claims');
  }
  const now = Math.floor((context.now?.getTime() ?? Date.now()) / 1000);
  if (!Number.isFinite(now) || now < i || now >= e) throw new FormatError('Plan code is expired or not yet valid');
  if ((context.clinicId !== undefined && claims.a !== context.clinicId)
    || (context.patientCode !== undefined && claims.p !== context.patientCode)) {
    throw new FormatError('The plan code belongs to a different patient');
  }
  if (context.minimumVersion !== undefined && n < context.minimumVersion) throw new FormatError('Plan code is outdated');
}

export async function createDomainCrypto(env: NodeJS.ProcessEnv = process.env): Promise<DomainCrypto> {
  const signingKeyId = keyId(env.PLAN_SIGNING_KEY_ID, 'PLAN_SIGNING_KEY_ID');
  const recipientKeyId = keyId(env.REPORT_RECIPIENT_KEY_ID, 'REPORT_RECIPIENT_KEY_ID');
  const signingPrivateKey = createPrivateKey(keyPem(env.PLAN_SIGNING_PRIVATE_KEY_PEM, 'PLAN_SIGNING_PRIVATE_KEY_PEM'));
  const recipientPrivateKey = createPrivateKey(keyPem(env.REPORT_RECIPIENT_PRIVATE_KEY_PEM, 'REPORT_RECIPIENT_PRIVATE_KEY_PEM'));
  if (signingPrivateKey.asymmetricKeyType !== 'ed25519') throw new Error('An Ed25519 plan key is required');
  if (recipientPrivateKey.asymmetricKeyType !== 'x25519') throw new Error('An X25519 report key is required');
  const verifyKey = createPublicKey(signingPrivateKey);
  const decryptKey = await suite.kem.importKey('jwk', recipientPrivateKey.export({ format: 'jwk' }) as JsonWebKey, false);

  return {
    signingKeyId,
    recipientKeyId,
    async signPlan(claims) {
      const payload = Buffer.from(canonicalJson(claims), 'utf8');
      const token = await new CompactSign(payload)
        .setProtectedHeader({ alg: 'Ed25519', typ: 'aclr-plan', kid: signingKeyId })
        .sign(signingPrivateKey);
      if (Buffer.byteLength(token, 'ascii') > PLAN_QR_MAX_BYTES) throw new FormatError('Plan does not fit in one QR code');
      return token;
    },
    async verifyPlan(token, context = {}) {
      if (token.length > PLAN_QR_MAX_BYTES) throw new FormatError('Plan does not fit in one QR code');
      const segments = token.split('.');
      if (segments.length !== 3) throw new FormatError('Invalid plan code');
      const [head, claimsPart, signature] = segments.map(decodeBase64Url);
      if (signature.length !== 64) throw new FormatError('Invalid signature length');
      const header = strictJson(head);
      if (canonicalJson(header) !== canonicalJson({ alg: 'Ed25519', typ: 'aclr-plan', kid: signingKeyId })) {
        throw new FormatError('Unsupported plan signature header');
      }
      await compactVerify(token, verifyKey, { algorithms: ['Ed25519'] });
      const claims = strictJson(claimsPart);
      if (canonicalJson(claims) !== utf8Decoder.decode(claimsPart)) throw new FormatError('Invalid plan serialization');
      checkPlanAuthorization(claims, context);
      return claims;
    },
    async openReport(envelope) {
      if (envelope.recipient_kid !== recipientKeyId) throw new FormatError('Unknown report recipient');
      const ciphertext = decodeBase64Url(envelope.ciphertext);
      if (ciphertext.length < 49) throw new FormatError('Report payload too short');
      const enc = ciphertext.subarray(0, 32);
      const protectedBody = ciphertext.subarray(32);
      const cleartext = new Uint8Array(await suite.open({ recipientKey: decryptKey, enc }, protectedBody));
      return strictJson(cleartext);
    },
  };
}
