import { AppError } from '../../../core/errors/app-error.js';
import type { RegistrationMode } from '../../auth/types/index.js';
import { SettingsRepository } from '../repositories/settings.repository.js';

export const SYSTEM_SETTING_KEYS = {
  ALLOWED_ORIGINS: 'allowed_origins',
  REGISTRATION_MODE: 'registration_mode',
} as const;

export const USER_SETTING_KEYS = {
  APP_CURRENCY: 'app_currency',
  CDI_ANNUAL_RATE: 'cdi_annual_rate',
} as const;

export const DEFAULT_APP_CURRENCY = 'BRL';
export const DEFAULT_CDI_ANNUAL_RATE = 14.15;

export interface UserSettings {
  appCurrency: string;
  cdiAnnualRate: number;
}

export interface SystemSettings {
  allowedOrigins: string[];
  registrationMode: RegistrationMode;
}

export interface UpdateUserSettingsInput {
  appCurrency?: string;
  cdiAnnualRate?: number;
}

export interface UpdateSystemSettingsInput {
  allowedOrigins?: string[];
  registrationMode?: RegistrationMode;
}

export class SettingsService {
  constructor(private readonly repository = new SettingsRepository()) {}

  async getAllowedOrigins(): Promise<string[]> {
    const raw = await this.repository.getSystem(SYSTEM_SETTING_KEYS.ALLOWED_ORIGINS);
    if (!raw) {
      return [];
    }
    return raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  async getRegistrationMode(): Promise<RegistrationMode> {
    const raw = await this.repository.getSystem(SYSTEM_SETTING_KEYS.REGISTRATION_MODE);
    return raw === 'admin_only' ? 'admin_only' : 'open';
  }

  async getSystemSettings(): Promise<SystemSettings> {
    const [allowedOrigins, registrationMode] = await Promise.all([
      this.getAllowedOrigins(),
      this.getRegistrationMode(),
    ]);
    return {
      allowedOrigins,
      registrationMode,
    };
  }

  async updateSystemSettings(input: UpdateSystemSettingsInput): Promise<SystemSettings> {
    if (input.allowedOrigins !== undefined) {
      const normalized = input.allowedOrigins
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
        .join(',');
      await this.repository.setSystem(SYSTEM_SETTING_KEYS.ALLOWED_ORIGINS, normalized);
    }

    if (input.registrationMode !== undefined) {
      await this.repository.setSystem(SYSTEM_SETTING_KEYS.REGISTRATION_MODE, input.registrationMode);
    }

    return this.getSystemSettings();
  }

  async getUserSettings(userId: string): Promise<UserSettings> {
    const all = await this.repository.getAllUser(userId);
    const appCurrency = all[USER_SETTING_KEYS.APP_CURRENCY] || DEFAULT_APP_CURRENCY;
    const rawCdi = all[USER_SETTING_KEYS.CDI_ANNUAL_RATE];
    const parsedCdi = rawCdi !== undefined ? Number(rawCdi) : NaN;
    const cdiAnnualRate =
      Number.isFinite(parsedCdi) && parsedCdi > 0 ? parsedCdi : DEFAULT_CDI_ANNUAL_RATE;

    return {
      appCurrency,
      cdiAnnualRate,
    };
  }

  async updateUserSettings(userId: string, input: UpdateUserSettingsInput): Promise<UserSettings> {
    if (input.appCurrency !== undefined) {
      const currency = input.appCurrency.trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) {
        throw AppError.badRequest(
          'Código de moeda inválido (ex: BRL, USD).',
          'INVALID_CURRENCY',
        );
      }
      await this.repository.setUser(userId, USER_SETTING_KEYS.APP_CURRENCY, currency);
    }

    if (input.cdiAnnualRate !== undefined) {
      if (
        !Number.isFinite(input.cdiAnnualRate) ||
        input.cdiAnnualRate <= 0 ||
        input.cdiAnnualRate > 200
      ) {
        throw AppError.badRequest(
          'Taxa CDI anual deve estar entre 0 e 200.',
          'INVALID_CDI_RATE',
        );
      }
      await this.repository.setUser(
        userId,
        USER_SETTING_KEYS.CDI_ANNUAL_RATE,
        String(input.cdiAnnualRate),
      );
    }

    return this.getUserSettings(userId);
  }
}
