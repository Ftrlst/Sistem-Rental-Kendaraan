import { InvalidLicenseError } from './exceptions';
import type { CategoryCode, DriverLicense, LicenseClass } from './types';

export const REQUIRED_CLASSES: Record<CategoryCode, LicenseClass[]> = {
  MOTOR: ['C'],
  MOBIL: ['A', 'B1', 'B2'],
  BUS: ['B1', 'B2'],
};

/**
 * Converts an ISO UTC timestamp to YYYY-MM-DD in Asia/Jakarta (WIB, UTC+7)
 * as specified in Blueprint §6 ("disimpan UTC, ditampilkan WIB").
 */
export function toJakartaDateString(isoTimestamp: string): string {
  const ms = Date.parse(isoTimestamp);
  if (Number.isNaN(ms)) return isoTimestamp.slice(0, 10);
  const wibDate = new Date(ms + 7 * 60 * 60 * 1000);
  return wibDate.toISOString().slice(0, 10);
}

export function ensureLicenseValid(
  license: DriverLicense | null | undefined,
  categoryCode: CategoryCode,
  dueAtIso: string,
): void {
  if (!license) {
    throw new InvalidLicenseError('Penyewa belum memiliki data SIM terdaftar', {
      reason: 'MISSING_LICENSE',
    });
  }

  if (license.verificationStatus !== 'VERIFIED') {
    throw new InvalidLicenseError(
      license.verificationStatus === 'REJECTED'
        ? `SIM ditolak oleh staf${license.rejectionReason ? `: ${license.rejectionReason}` : ''}`
        : 'SIM penyewa belum diverifikasi oleh staf',
      {
        reason: 'NOT_VERIFIED',
        status: license.verificationStatus,
        licenseId: license.id,
        renterId: license.renterId,
      },
    );
  }

  const accepted = REQUIRED_CLASSES[categoryCode];
  if (!accepted.includes(license.licenseClass)) {
    throw new InvalidLicenseError(
      `Golongan SIM ${license.licenseClass} tidak sesuai untuk kategori ${categoryCode} (memerlukan SIM ${accepted.join(' / ')})`,
      {
        reason: 'CLASS_MISMATCH',
        licenseClass: license.licenseClass,
        required: accepted,
        categoryCode,
        licenseId: license.id,
      },
    );
  }

  const dueDateWib = toJakartaDateString(dueAtIso);
  if (license.expiryDate < dueDateWib) {
    throw new InvalidLicenseError(
      `Masa berlaku SIM (${license.expiryDate}) berakhir sebelum tanggal jatuh tempo sewa (${dueDateWib})`,
      {
        reason: 'EXPIRED_BEFORE_DUE',
        expiryDate: license.expiryDate,
        dueDate: dueDateWib,
        licenseId: license.id,
      },
    );
  }
}
