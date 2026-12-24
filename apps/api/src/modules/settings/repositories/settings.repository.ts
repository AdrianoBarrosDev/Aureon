import { prisma, type DbClient } from '../../../database/prisma.js';

export interface SystemSettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export interface UserSettingRow {
  user_id: string;
  key: string;
  value: string;
  updated_at: string;
}

export class SettingsRepository {
  private getDb(db?: DbClient): DbClient {
    return db ?? prisma;
  }

  async getSystem(key: string, db?: DbClient): Promise<string | null> {
    const row = await this.getDb(db).systemSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    return row ? row.value : null;
  }

  async setSystem(key: string, value: string, db?: DbClient): Promise<void> {
    await this.getDb(db).systemSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }

  async deleteSystem(key: string, db?: DbClient): Promise<void> {
    await this.getDb(db).systemSetting.deleteMany({
      where: { key },
    });
  }

  async getAllSystem(db?: DbClient): Promise<Record<string, string>> {
    const rows = await this.getDb(db).systemSetting.findMany({
      select: { key: true, value: true },
    });

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }

  async getUser(userId: string, key: string, db?: DbClient): Promise<string | null> {
    const row = await this.getDb(db).userSetting.findUnique({
      where: { user_id_key: { user_id: userId, key } },
      select: { value: true },
    });
    return row ? row.value : null;
  }

  async setUser(userId: string, key: string, value: string, db?: DbClient): Promise<void> {
    await this.getDb(db).userSetting.upsert({
      where: { user_id_key: { user_id: userId, key } },
      create: { user_id: userId, key, value },
      update: { value },
    });
  }

  async deleteUser(userId: string, key: string, db?: DbClient): Promise<void> {
    await this.getDb(db).userSetting.deleteMany({
      where: { user_id: userId, key },
    });
  }

  async getAllUser(userId: string, db?: DbClient): Promise<Record<string, string>> {
    const rows = await this.getDb(db).userSetting.findMany({
      where: { user_id: userId },
      select: { key: true, value: true },
    });

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }
}
