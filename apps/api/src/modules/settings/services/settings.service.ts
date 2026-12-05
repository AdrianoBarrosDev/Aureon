import crypto from 'node:crypto';
import { AppError } from '../../../core/errors/app-error.js';
import { SettingsRepository } from '../repositories/settings.repository.js';

export const SETTING_KEYS = {
  LOCAL_PIN_HASH: 'local_pin_hash',
  REQUIRE_PIN_ON_STARTUP: 'require_pin_on_startup',
  ALLOWED_ORIGINS: 'allowed_origins',
  APP_CURRENCY: 'app_currency',
} as const;

export interface PublicSettings {
  hasPin: boolean;
  requirePinOnStartup: boolean;
  allowedOrigins: string[];
  appCurrency: string;
}

export interface UpdateSettingsInput {
  requirePinOnStartup?: boolean;
  allowedOrigins?: string[];
  appCurrency?: string;
}

export class SettingsService {
  constructor(private readonly repository = new SettingsRepository()) {}

  hashPin(pin: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
    return `${salt}:${hash}`;
  }

  verifyPinHash(pin: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 2) {
      return false;
    }
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex) {
      return false;
    }

    const computedHex = crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const computedBuf = Buffer.from(computedHex, 'hex');

    if (expectedBuf.length !== computedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, computedBuf);
  }

  isPinConfigured(): boolean {
    const hash = this.repository.get(SETTING_KEYS.LOCAL_PIN_HASH);
    return typeof hash === 'string' && hash.trim().length > 0;
  }

  verifyPin(pin: string): boolean {
    const storedHash = this.repository.get(SETTING_KEYS.LOCAL_PIN_HASH);
    if (!storedHash) {
      return false;
    }
    return this.verifyPinHash(pin, storedHash);
  }

  setPin(newPin: string, currentPin?: string): void {
    const trimmed = newPin.trim();
    if (!/^\d{4,12}$/.test(trimmed)) {
      throw AppError.badRequest(
        'O PIN local deve conter entre 4 e 12 dígitos numéricos.',
        'INVALID_PIN_FORMAT',
      );
    }

    if (this.isPinConfigured()) {
      if (!currentPin || !this.verifyPin(currentPin)) {
        throw AppError.unauthorized('PIN atual inválido ou não informado.', 'INVALID_PIN');
      }
    }

    const hash = this.hashPin(trimmed);
    this.repository.set(SETTING_KEYS.LOCAL_PIN_HASH, hash);
  }

  removePin(currentPin: string): void {
    if (!this.isPinConfigured()) {
      return;
    }

    if (!currentPin || !this.verifyPin(currentPin)) {
      throw AppError.unauthorized('PIN atual inválido ou não informado.', 'INVALID_PIN');
    }

    this.repository.delete(SETTING_KEYS.LOCAL_PIN_HASH);
    this.repository.set(SETTING_KEYS.REQUIRE_PIN_ON_STARTUP, 'false');
  }

  getAllowedOrigins(): string[] {
    const raw = this.repository.get(SETTING_KEYS.ALLOWED_ORIGINS);
    if (!raw) {
      return [];
    }
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  getPublicSettings(): PublicSettings {
    const all = this.repository.getAll();
    const hasPin = Boolean(all[SETTING_KEYS.LOCAL_PIN_HASH]?.trim());
    const requirePinOnStartup =
      hasPin && all[SETTING_KEYS.REQUIRE_PIN_ON_STARTUP] === 'true';
    const allowedOriginsRaw = all[SETTING_KEYS.ALLOWED_ORIGINS] ?? '';
    const allowedOrigins = allowedOriginsRaw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    const appCurrency = all[SETTING_KEYS.APP_CURRENCY] || 'BRL';

    return {
      hasPin,
      requirePinOnStartup,
      allowedOrigins,
      appCurrency,
    };
  }

  updateSettings(input: UpdateSettingsInput): PublicSettings {
    if (input.requirePinOnStartup !== undefined) {
      if (input.requirePinOnStartup && !this.isPinConfigured()) {
        throw AppError.badRequest(
          'Configure um PIN local antes de exigir PIN ao iniciar.',
          'PIN_NOT_CONFIGURED',
        );
      }
      this.repository.set(
        SETTING_KEYS.REQUIRE_PIN_ON_STARTUP,
        input.requirePinOnStartup ? 'true' : 'false',
      );
    }

    if (input.allowedOrigins !== undefined) {
      const normalized = input.allowedOrigins
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
        .join(',');
      this.repository.set(SETTING_KEYS.ALLOWED_ORIGINS, normalized);
    }

    if (input.appCurrency !== undefined) {
      const currency = input.appCurrency.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) {
        throw AppError.badRequest('Código de moeda inválido (ex: BRL, USD).', 'INVALID_CURRENCY');
      }
      this.repository.set(SETTING_KEYS.APP_CURRENCY, currency);
    }

    return this.getPublicSettings();
  }
}
