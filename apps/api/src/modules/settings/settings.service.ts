import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors';
import { type Db, PrismaService } from '../../database/prisma.service';
import type { StoreSettings } from '../../generated/prisma/client';
import { LOGO_MAX_BYTES, type SettingsView, toSettingsView, type UpdateSettingsDto } from './settings.dto';

const SETTINGS_ID = 1;

function isCurrency(code: string): boolean {
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The single settings row, created with defaults the first time it is read. */
  async load(db: Db = this.prisma.client): Promise<StoreSettings> {
    return (
      (await db.storeSettings.findUnique({ where: { id: SETTINGS_ID } })) ??
      (await db.storeSettings.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID }, update: {} }))
    );
  }

  async get(): Promise<SettingsView> {
    return toSettingsView(await this.load());
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsView> {
    if (dto.currency !== undefined && !isCurrency(dto.currency)) {
      throw AppError.field('currency', 'Choose a valid currency.');
    }
    if (typeof dto.logoDataUrl === 'string') {
      const base64 = dto.logoDataUrl.slice(dto.logoDataUrl.indexOf(',') + 1);
      if (Buffer.byteLength(base64, 'base64') > LOGO_MAX_BYTES) {
        throw AppError.field('logoDataUrl', 'The logo must be 200 KB or smaller.');
      }
    }
    await this.load();
    const settings = await this.prisma.client.storeSettings.update({
      where: { id: SETTINGS_ID },
      data: {
        storeName: dto.storeName,
        contactEmail: dto.contactEmail,
        phone: dto.phone,
        address: dto.address,
        currency: dto.currency,
        logoDataUrl: dto.logoDataUrl,
        lowStockAlertsEnabled: dto.lowStockAlertsEnabled,
        defaultReorderThreshold: dto.defaultReorderThreshold,
        configuredAt: new Date(),
      },
    });
    return toSettingsView(settings);
  }
}
