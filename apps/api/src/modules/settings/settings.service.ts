import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors';
import { workspaceContext } from '../../common/workspace-context';
import { type Db, PrismaService } from '../../database/prisma.service';
import { Prisma, type StoreSettings } from '../../generated/prisma/client';
import {
  LOGO_MAX_BYTES,
  type SettingsView,
  toSettingsView,
  type UpdateSettingsDto,
} from './settings.dto';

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

  /** This shop's settings row, created with defaults the first time it is read. */
  async load(db: Db = this.prisma.client): Promise<StoreSettings> {
    const workspaceId = workspaceContext.require();
    const existing = await db.storeSettings.findFirst({ where: { workspaceId } });
    if (existing) return existing;
    try {
      return await db.storeSettings.create({ data: { workspaceId } });
    } catch (error) {
      // Two requests made the row at the same moment: the other one won, read its row.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await db.storeSettings.findFirst({ where: { workspaceId } });
        if (winner) return winner;
      }
      throw error;
    }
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
    const current = await this.load();
    const settings = await this.prisma.client.storeSettings.update({
      where: { id: current.id },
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
