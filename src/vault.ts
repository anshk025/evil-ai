import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

export class VaultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultError';
  }
}

const SCRYPT_KEYLEN = 32;
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };
const VAULT_MODE = 0o600;

let warnedMissingVaultKey = false;

export function getVaultFilePath(): string {
  return process.env.EVIL_VAULT_PATH || path.join(process.cwd(), '.evil_vault.enc');
}

function getVaultKeyFilePath(): string {
  return process.env.EVIL_VAULT_KEY_PATH || path.join(process.cwd(), '.evil_vault.key');
}

function readOrCreateFallbackKey(): string {
  const keyPath = getVaultKeyFilePath();
  if (fs.existsSync(keyPath)) {
    return fs.readFileSync(keyPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(keyPath, generated, { encoding: 'utf8', mode: VAULT_MODE });
  try {
    fs.chmodSync(keyPath, VAULT_MODE);
  } catch {}
  return generated;
}

export function getVaultPassphrase(): string {
  const dedicated = (process.env.EVIL_VAULT_KEY || '').trim();
  if (dedicated) return dedicated;

  if (!warnedMissingVaultKey) {
    warnedMissingVaultKey = true;
    console.warn('[vault] EVIL_VAULT_KEY is unset; using a local fallback key file. Set EVIL_VAULT_KEY for a dedicated vault passphrase.');
  }
  return readOrCreateFallbackKey();
}

function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
}

function atomicWriteVault(filePath: string, payload: string): void {
  const dir = path.dirname(filePath);
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: VAULT_MODE });
  try {
    fs.chmodSync(tmpPath, VAULT_MODE);
  } catch {}
  fs.renameSync(tmpPath, filePath);
  try {
    fs.chmodSync(filePath, VAULT_MODE);
  } catch {}
}

function decryptVaultPayload(raw: string, passphrase: string): Record<string, string> {
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !data.encrypted || !data.iv || !data.authTag) {
    throw new VaultError('Vault file is malformed.');
  }

  if (!data.salt) {
    throw new VaultError('Vault file is missing a key-derivation salt and cannot be decrypted safely.');
  }

  const salt = Buffer.from(String(data.salt), 'hex');
  const iv = Buffer.from(String(data.iv), 'hex');
  const authTag = Buffer.from(String(data.authTag), 'hex');
  const key = deriveKey(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(String(data.encrypted), 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  const parsed = JSON.parse(decrypted);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new VaultError('Vault payload is not a key/value object.');
  }
  return parsed as Record<string, string>;
}

export function loadVault(): Record<string, string> {
  const filePath = getVaultFilePath();
  if (!fs.existsSync(filePath)) return {};

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return decryptVaultPayload(raw, getVaultPassphrase());
  } catch (err: any) {
    if (err instanceof VaultError) throw err;
    throw new VaultError(`Failed to decrypt vault at '${filePath}': ${err?.message || err}. Refusing to continue so secrets are not overwritten.`);
  }
}

export function saveVault(vault: Record<string, string>): boolean {
  const filePath = getVaultFilePath();

  try {
    let salt: Buffer;
    if (fs.existsSync(filePath)) {
      // Decrypt first so a wrong key cannot clobber existing secrets.
      loadVault();
      const existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!existing?.salt) {
        throw new VaultError('Existing vault is missing a salt; refusing to overwrite.');
      }
      salt = Buffer.from(String(existing.salt), 'hex');
    } else {
      salt = crypto.randomBytes(16);
    }

    const iv = crypto.randomBytes(12);
    const key = deriveKey(getVaultPassphrase(), salt);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(JSON.stringify(vault), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    const payload = JSON.stringify({
      v: 2,
      kdf: 'scrypt',
      salt: salt.toString('hex'),
      iv: iv.toString('hex'),
      authTag,
      encrypted
    });
    atomicWriteVault(filePath, payload);
    return true;
  } catch (err: any) {
    if (err instanceof VaultError) throw err;
    return false;
  }
}
