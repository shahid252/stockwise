import { Injectable } from '@nestjs/common';
import { orderCode } from '../../common/codes';
import { AppError } from '../../common/errors';
import { isMonth, monthOf, monthRange, monthsBetween } from '../../common/ledger-months';
import type { AuthUser } from '../../common/request-context';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type {
  CorrectionDto,
  LedgerResultView,
  ReceivePaymentDto,
  StatementView,
  UdhaarCustomerView,
  UdhaarListView,
} from './udhaar.dto';
import { appendEntry, balanceCents, lockCustomer, toCents } from './ledger';

const rupees = (cents: number): number => cents / 100;

@Injectable()
export class UdhaarService {
  constructor(private readonly prisma: PrismaService) {}

  /** Customers who owe money now, biggest first, with the grand total. */
  async list(q: string): Promise<UdhaarListView> {
    const sums = await this.prisma.client.customerLedgerEntry.groupBy({
      by: ['customerId'],
      _sum: { amount: true },
    });
    const owing = sums.filter((row) => toCents(row._sum.amount) > 0);
    const totalOutstanding = owing.reduce((sum, row) => sum + toCents(row._sum.amount), 0);
    const term = q.trim();
    const customers = await this.prisma.client.customer.findMany({
      where: {
        id: { in: owing.map((row) => row.customerId) },
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { phone: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: { id: true, name: true, phone: true },
    });
    const balances = new Map(owing.map((row) => [row.customerId, toCents(row._sum.amount)]));
    return {
      totalOutstanding: rupees(totalOutstanding),
      customers: customers
        .map((customer) => ({ ...customer, balance: rupees(balances.get(customer.id) ?? 0) }))
        .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name)),
    };
  }

  /** Find any customer by name or phone for the sale screen, with what they owe now. */
  async searchCustomers(q: string): Promise<UdhaarCustomerView[]> {
    const term = q.trim();
    const customers = await this.prisma.client.customer.findMany({
      where: term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { phone: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {},
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
      take: 12,
    });
    const sums = await this.prisma.client.customerLedgerEntry.groupBy({
      by: ['customerId'],
      where: { customerId: { in: customers.map((c) => c.id) } },
      _sum: { amount: true },
    });
    const balances = new Map(sums.map((row) => [row.customerId, toCents(row._sum.amount)]));
    return customers.map((customer) => ({
      ...customer,
      balance: rupees(balances.get(customer.id) ?? 0),
    }));
  }

  /** One month of a customer's account: opening balance, every line, closing balance. */
  async statement(customerId: string, monthParam: string | undefined): Promise<StatementView> {
    const now = new Date();
    const thisMonth = monthOf(now);
    const month = monthParam ?? thisMonth;
    if (!isMonth(month)) throw AppError.field('month', 'Use a month like 2026-12.');
    const customer = await this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, phone: true },
    });
    if (!customer) throw AppError.notFound('This customer');

    const { start, end } = monthRange(month);
    const db = this.prisma.client;
    const [before, rows, first, total] = await Promise.all([
      db.customerLedgerEntry.aggregate({
        where: { customerId, createdAt: { lt: start } },
        _sum: { amount: true },
      }),
      db.customerLedgerEntry.findMany({
        where: { customerId, createdAt: { gte: start, lt: end } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: {
          salesOrder: { select: { id: true, number: true } },
          createdBy: { select: { name: true } },
        },
      }),
      db.customerLedgerEntry.findFirst({
        where: { customerId },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      db.customerLedgerEntry.aggregate({ where: { customerId }, _sum: { amount: true } }),
    ]);

    const opening = toCents(before._sum.amount);
    const sum = (type: string) =>
      rows.filter((r) => r.type === type).reduce((s, r) => s + toCents(r.amount), 0);
    const sales = sum('UDHAAR_SALE');
    const payments = sum('PAYMENT');
    const corrections = sum('CORRECTION');
    const earliest = first ? monthOf(first.createdAt) : thisMonth;
    const months = monthsBetween(
      earliest < month ? earliest : month,
      thisMonth > month ? thisMonth : month,
    );

    return {
      customer,
      month,
      months,
      openingBalance: rupees(opening),
      salesTotal: rupees(sales),
      paymentsTotal: rupees(-payments),
      correctionsTotal: rupees(corrections),
      closingBalance: rupees(opening + sales + payments + corrections),
      currentBalance: rupees(toCents(total._sum.amount)),
      entries: rows.map((row) => ({
        id: row.id,
        type: row.type,
        amount: rupees(toCents(row.amount)),
        balanceAfter: rupees(toCents(row.balanceAfter)),
        note: row.note,
        at: row.createdAt,
        order: row.salesOrder
          ? { id: row.salesOrder.id, code: orderCode(row.salesOrder.number) }
          : null,
        by: row.createdBy?.name ?? null,
      })),
    };
  }

  /** Take a payment. Partial or full; more than is owed is refused. Same key again = same payment. */
  async receivePayment(
    customerId: string,
    dto: ReceivePaymentDto,
    user: AuthUser,
  ): Promise<LedgerResultView> {
    const amountCents = toCents(dto.amount);
    if (amountCents <= 0) throw AppError.field('amount', 'Enter an amount greater than zero.');
    const replay = await this.replay(dto.idempotencyKey);
    if (replay) return replay;
    return this.write(dto.idempotencyKey, async (tx) => {
      if (!(await lockCustomer(tx, customerId))) throw AppError.notFound('This customer');
      const owed = await balanceCents(tx, customerId);
      if (amountCents > owed) {
        throw AppError.field(
          'amount',
          owed <= 0
            ? 'This customer owes nothing, so there is nothing to receive.'
            : `This customer owes only ${rupees(owed).toFixed(2)}. You cannot receive more than that.`,
        );
      }
      return appendEntry(tx, {
        customerId,
        type: 'PAYMENT',
        amountCents: -amountCents,
        note: dto.note || null,
        idempotencyKey: dto.idempotencyKey,
        createdById: user.id,
      });
    });
  }

  /** Fix a balance with a new line and a written reason. The balance cannot go below zero. */
  async correct(customerId: string, dto: CorrectionDto, user: AuthUser): Promise<LedgerResultView> {
    const amountCents = toCents(dto.amount);
    if (amountCents === 0) throw AppError.field('amount', 'Enter an amount other than zero.');
    const replay = await this.replay(dto.idempotencyKey);
    if (replay) return replay;
    return this.write(dto.idempotencyKey, async (tx) => {
      if (!(await lockCustomer(tx, customerId))) throw AppError.notFound('This customer');
      const owed = await balanceCents(tx, customerId);
      if (owed + amountCents < 0) {
        throw AppError.field('amount', 'This would take the balance below zero.');
      }
      return appendEntry(tx, {
        customerId,
        type: 'CORRECTION',
        amountCents,
        note: dto.reason,
        idempotencyKey: dto.idempotencyKey,
        createdById: user.id,
      });
    });
  }

  private async replay(key: string): Promise<LedgerResultView | null> {
    const row = await this.prisma.client.customerLedgerEntry.findUnique({
      where: { idempotencyKey: key },
    });
    if (!row) return null;
    return {
      id: row.id,
      previousBalance: rupees(toCents(row.balanceAfter) - toCents(row.amount)),
      newBalance: rupees(toCents(row.balanceAfter)),
    };
  }

  private async write(
    key: string,
    work: Parameters<PrismaService['transaction']>[0],
  ): Promise<LedgerResultView> {
    try {
      const result = (await this.prisma.transaction(work)) as {
        id: string;
        before: number;
        after: number;
      };
      return {
        id: result.id,
        previousBalance: rupees(result.before),
        newBalance: rupees(result.after),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const replay = await this.replay(key);
        if (replay) return replay;
      }
      throw error;
    }
  }
}
