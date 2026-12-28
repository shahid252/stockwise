import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { UpdateGuideDto } from './setup-guide.dto';
import {
  applyChange,
  computeSteps,
  type GuideFacts,
  parseStored,
  STEP_IDS,
} from './setup-guide.logic';
import type { GuideView } from './setup-guide.dto';

@Injectable()
export class SetupGuideService {
  constructor(private readonly prisma: PrismaService) {}

  private async facts(): Promise<GuideFacts> {
    const db = this.prisma.client;
    const [settings, categories, suppliers, products, customers, teamMembersAdded] =
      await Promise.all([
        db.storeSettings.findUnique({ where: { id: 1 }, select: { configuredAt: true } }),
        db.category.count(),
        db.supplier.count(),
        db.product.count(),
        db.customer.count(),
        db.user.count({ where: { createdById: { not: null } } }),
      ]);
    return {
      workspaceSaved: Boolean(settings?.configuredAt),
      categories,
      suppliers,
      products,
      customers,
      teamMembersAdded,
    };
  }

  private async view(userId: string, stored: unknown): Promise<GuideView> {
    const guide = parseStored(stored);
    const steps = computeSteps(await this.facts(), guide.manual);
    return {
      panel: guide.panel,
      activeStep: guide.activeStep,
      steps,
      doneCount: steps.filter((s) => s.done).length,
      total: STEP_IDS.length,
    };
  }

  async get(userId: string): Promise<GuideView> {
    const user = await this.prisma.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: { setupGuide: true },
    });
    return this.view(userId, user.setupGuide);
  }

  async update(userId: string, dto: UpdateGuideDto): Promise<GuideView> {
    const user = await this.prisma.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: { setupGuide: true },
    });
    const next = applyChange(parseStored(user.setupGuide), dto);
    await this.prisma.client.user.update({
      where: { id: userId },
      data: { setupGuide: next as unknown as object },
    });
    return this.view(userId, next);
  }
}
