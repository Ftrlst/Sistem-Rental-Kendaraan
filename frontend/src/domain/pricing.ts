import { ValidationDomainError } from './exceptions';

export const MEMBER_DISCOUNT_RATE = 0.10;

export interface RentalQuote {
  days: number;
  dailyRate: number;
  isMember: boolean;
  subtotal: number;
  discountAmount: number;
  rentalTotal: number;
}

export interface LateFine {
  lateDays: number;
  overdueMinutes: number;
  withinGrace: boolean;
  amount: number;
}

export function roundRupiah(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

export function quoteRental(dailyRate: number, days: number, isMember: boolean): RentalQuote {
  if (!Number.isFinite(dailyRate) || dailyRate <= 0) {
    throw new ValidationDomainError(
      'Tarif harian kendaraan harus lebih besar dari 0',
      { field: 'daily_rate', dailyRate },
      'TarifTidakValidError',
    );
  }
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new ValidationDomainError(
      'Durasi sewa minimal 1 hari dan maksimal 365 hari',
      { field: 'days', days },
      'LamaSewaTidakValidError',
    );
  }

  const subtotal = roundRupiah(dailyRate * days);
  const discountAmount = isMember ? roundRupiah(subtotal * MEMBER_DISCOUNT_RATE) : 0;
  const rentalTotal = Math.max(0, subtotal - discountAmount);

  return {
    days,
    dailyRate: roundRupiah(dailyRate),
    isMember,
    subtotal,
    discountAmount,
    rentalTotal,
  };
}

export function calcDueAt(startAtIso: string, days: number): string {
  const startMs = Date.parse(startAtIso);
  if (Number.isNaN(startMs)) {
    throw new ValidationDomainError('Format tanggal mulai sewa tidak valid', { field: 'start_at' });
  }
  if (!Number.isInteger(days) || days < 1) {
    throw new ValidationDomainError('Durasi sewa minimal 1 hari', { field: 'days' }, 'LamaSewaTidakValidError');
  }
  return new Date(startMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export function calcLateFine(
  dueAtIso: string,
  returnedAtIso: string,
  dailyRateSnapshot: number,
  fineMultiplierSnapshot: number,
  graceMinutesSnapshot: number,
): LateFine {
  const dueMs = Date.parse(dueAtIso);
  const returnedMs = Date.parse(returnedAtIso);

  if (Number.isNaN(dueMs) || Number.isNaN(returnedMs)) {
    throw new ValidationDomainError('Timestamp jatuh tempo atau pengembalian tidak valid', {
      dueAtIso,
      returnedAtIso,
    });
  }

  const overdueMs = returnedMs - dueMs;
  const overdueMinutes = overdueMs > 0 ? Math.floor(overdueMs / 60_000) : 0;
  const graceMs = Math.max(0, graceMinutesSnapshot) * 60_000;

  if (overdueMs <= graceMs) {
    return {
      lateDays: 0,
      overdueMinutes,
      withinGrace: overdueMs > 0,
      amount: 0,
    };
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const lateDays = Math.ceil(overdueMs / dayMs);
  const amount = roundRupiah(dailyRateSnapshot * fineMultiplierSnapshot * lateDays);

  return {
    lateDays,
    overdueMinutes,
    withinGrace: false,
    amount,
  };
}
