import type {
  CategoryCode,
  DriverLicense,
  LicenseClass,
  LicenseVerificationStatus,
  Rental,
  RentalStatus,
  Renter,
  RenterType,
  Vehicle,
  VehicleCategory,
  VehicleStatus,
} from './types';

export const SHEET_TABS = [
  'Kendaraan',
  'Penyewa',
  'SIM',
  'Penyewaan',
  'Kategori',
] as const;

export type SheetTabName = (typeof SHEET_TABS)[number];

export interface SheetSyncPayload {
  categories: VehicleCategory[];
  vehicles: Vehicle[];
  renters: Renter[];
  licenses: DriverLicense[];
  rentals: Rental[];
}

export type SheetCell = string | number | boolean;
export type SheetTables = Record<SheetTabName, SheetCell[][]>;

/**
 * Extracts a Google Spreadsheet ID from either a full URL
 * (https://docs.google.com/spreadsheets/d/<ID>/edit...) or a raw spreadsheet ID.
 */
export function parseSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

const HEADERS: Record<SheetTabName, string[]> = {
  Kategori: [
    'id',
    'code',
    'name',
    'fineMultiplier',
    'graceMinutes',
    'acceptedLicenseClasses',
  ],
  Kendaraan: [
    'id',
    'plateNumber',
    'categoryId',
    'categoryCode',
    'brand',
    'model',
    'year',
    'dailyRate',
    'status',
    'odometerKm',
    'seatCapacity',
    'includesDriver',
    'isDeleted',
    'notes',
  ],
  Penyewa: [
    'id',
    'renterCode',
    'fullName',
    'nik',
    'phone',
    'email',
    'address',
    'renterType',
    'memberNumber',
    'memberSince',
    'isActive',
    'createdAt',
  ],
  SIM: [
    'id',
    'renterId',
    'licenseNumber',
    'licenseClass',
    'expiryDate',
    'verificationStatus',
    'verifiedBy',
    'verifiedAt',
    'rejectionReason',
    'createdAt',
  ],
  Penyewaan: [
    'id',
    'rentalCode',
    'renterId',
    'vehicleId',
    'licenseId',
    'startAt',
    'dueAt',
    'returnedAt',
    'daysPlanned',
    'dailyRateSnapshot',
    'fineMultiplierSnapshot',
    'graceMinutesSnapshot',
    'isMemberSnapshot',
    'subtotal',
    'discountAmount',
    'rentalTotal',
    'lateDays',
    'fineAmount',
    'totalAmount',
    'status',
    'createdBy',
    'returnedBy',
    'conditionNotes',
  ],
};

export function serializeDatabaseToSheetTables(data: SheetSyncPayload): SheetTables {
  return {
    Kategori: [
      HEADERS.Kategori,
      ...data.categories.map((c) => [
        c.id,
        c.code,
        c.name,
        c.fineMultiplier,
        c.graceMinutes,
        c.acceptedLicenseClasses.join(','),
      ]),
    ],
    Kendaraan: [
      HEADERS.Kendaraan,
      ...data.vehicles.map((v) => [
        v.id,
        v.plateNumber,
        v.categoryId,
        v.categoryCode,
        v.brand,
        v.model,
        v.year,
        v.dailyRate,
        v.status,
        v.odometerKm,
        v.seatCapacity ?? '',
        Boolean(v.includesDriver),
        Boolean(v.isDeleted),
        v.notes ?? '',
      ]),
    ],
    Penyewa: [
      HEADERS.Penyewa,
      ...data.renters.map((r) => [
        r.id,
        r.renterCode,
        r.fullName,
        r.nik,
        r.phone,
        r.email,
        r.address,
        r.renterType,
        r.memberNumber ?? '',
        r.memberSince ?? '',
        Boolean(r.isActive),
        r.createdAt,
      ]),
    ],
    SIM: [
      HEADERS.SIM,
      ...data.licenses.map((l) => [
        l.id,
        l.renterId,
        l.licenseNumber,
        l.licenseClass,
        l.expiryDate,
        l.verificationStatus,
        l.verifiedBy ?? '',
        l.verifiedAt ?? '',
        l.rejectionReason ?? '',
        l.createdAt,
      ]),
    ],
    Penyewaan: [
      HEADERS.Penyewaan,
      ...data.rentals.map((rn) => [
        rn.id,
        rn.rentalCode,
        rn.renterId,
        rn.vehicleId,
        rn.licenseId,
        rn.startAt,
        rn.dueAt,
        rn.returnedAt ?? '',
        rn.daysPlanned,
        rn.dailyRateSnapshot,
        rn.fineMultiplierSnapshot,
        rn.graceMinutesSnapshot,
        Boolean(rn.isMemberSnapshot),
        rn.subtotal,
        rn.discountAmount,
        rn.rentalTotal,
        rn.lateDays,
        rn.fineAmount,
        rn.totalAmount,
        rn.status,
        rn.createdBy,
        rn.returnedBy ?? '',
        rn.conditionNotes ?? '',
      ]),
    ],
  };
}

function toBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'TRUE' || s === '1' || s === 'YA' || s === 'YES') return true;
  if (s === 'FALSE' || s === '0' || s === 'TIDAK' || s === 'NO') return false;
  return fallback;
}

function toNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toOptStr(val: unknown): string | null {
  const s = String(val ?? '').trim();
  return s === '' ? null : s;
}

function rowsToObjects(rows: string[][] | undefined): Array<Record<string, string>> {
  if (!rows || rows.length < 2) return [];
  const header = rows[0].map((h) => String(h ?? '').trim());
  const out: Array<Record<string, string>> = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < header.length; j++) {
      const key = header[j];
      if (key) obj[key] = String(row[j] ?? '').trim();
    }
    out.push(obj);
  }
  return out;
}

export function parseSheetTablesToDatabase(
  rawTables: Partial<Record<SheetTabName, string[][]>>,
): Partial<SheetSyncPayload> {
  const result: Partial<SheetSyncPayload> = {};

  if (rawTables.Kategori && rawTables.Kategori.length >= 2) {
    result.categories = rowsToObjects(rawTables.Kategori)
      .filter((r) => r.code)
      .map((r) => ({
        id: toNum(r.id, 1),
        code: r.code as CategoryCode,
        name: r.name || r.code,
        fineMultiplier: toNum(r.fineMultiplier, 2.0),
        graceMinutes: toNum(r.graceMinutes, 180),
        acceptedLicenseClasses: (r.acceptedLicenseClasses || 'A')
          .split(',')
          .map((s) => s.trim() as LicenseClass)
          .filter(Boolean),
      }));
  }

  if (rawTables.Kendaraan && rawTables.Kendaraan.length >= 2) {
    result.vehicles = rowsToObjects(rawTables.Kendaraan)
      .filter((r) => r.id && r.plateNumber)
      .map((r) => {
        const seatRaw = String(r.seatCapacity ?? '').trim();
        const vehicle: Vehicle = {
          id: r.id,
          plateNumber: r.plateNumber,
          categoryId: toNum(r.categoryId, r.categoryCode === 'MOTOR' ? 1 : r.categoryCode === 'BUS' ? 3 : 2),
          categoryCode: (r.categoryCode || 'MOBIL') as CategoryCode,
          brand: r.brand || '',
          model: r.model || '',
          year: toNum(r.year, 2024),
          dailyRate: toNum(r.dailyRate, 100_000),
          status: (r.status || 'AVAILABLE') as VehicleStatus,
          odometerKm: toNum(r.odometerKm, 0),
          includesDriver: toBool(r.includesDriver, false),
          isDeleted: toBool(r.isDeleted, false),
        };
        if (seatRaw !== '') vehicle.seatCapacity = toNum(seatRaw, 0);
        if (r.notes) vehicle.notes = r.notes;
        return vehicle;
      });
  }

  if (rawTables.Penyewa && rawTables.Penyewa.length >= 2) {
    result.renters = rowsToObjects(rawTables.Penyewa)
      .filter((r) => r.id && r.fullName)
      .map((r) => ({
        id: r.id,
        renterCode: r.renterCode || r.id,
        fullName: r.fullName,
        nik: r.nik || '',
        phone: r.phone || '',
        email: r.email || '',
        address: r.address || '',
        renterType: (r.renterType === 'MEMBER' ? 'MEMBER' : 'REGULAR') as RenterType,
        memberNumber: toOptStr(r.memberNumber),
        memberSince: toOptStr(r.memberSince),
        isActive: toBool(r.isActive, true),
        createdAt: r.createdAt || new Date().toISOString(),
      }));
  }

  if (rawTables.SIM && rawTables.SIM.length >= 2) {
    result.licenses = rowsToObjects(rawTables.SIM)
      .filter((r) => r.id && r.renterId)
      .map((r) => ({
        id: r.id,
        renterId: r.renterId,
        licenseNumber: r.licenseNumber || '',
        licenseClass: (r.licenseClass || 'A') as LicenseClass,
        expiryDate: r.expiryDate || '2028-01-01',
        photoDataUrl: null,
        verificationStatus: (r.verificationStatus || 'PENDING') as LicenseVerificationStatus,
        verifiedBy: toOptStr(r.verifiedBy),
        verifiedAt: toOptStr(r.verifiedAt),
        rejectionReason: toOptStr(r.rejectionReason),
        createdAt: r.createdAt || new Date().toISOString(),
      }));
  }

  if (rawTables.Penyewaan && rawTables.Penyewaan.length >= 2) {
    result.rentals = rowsToObjects(rawTables.Penyewaan)
      .filter((r) => r.id && r.rentalCode)
      .map((r) => ({
        id: r.id,
        rentalCode: r.rentalCode,
        renterId: r.renterId,
        vehicleId: r.vehicleId,
        licenseId: r.licenseId,
        startAt: r.startAt,
        dueAt: r.dueAt,
        returnedAt: toOptStr(r.returnedAt),
        daysPlanned: toNum(r.daysPlanned, 1),
        dailyRateSnapshot: toNum(r.dailyRateSnapshot, 0),
        fineMultiplierSnapshot: toNum(r.fineMultiplierSnapshot, 2.0),
        graceMinutesSnapshot: toNum(r.graceMinutesSnapshot, 180),
        isMemberSnapshot: toBool(r.isMemberSnapshot, false),
        subtotal: toNum(r.subtotal, 0),
        discountAmount: toNum(r.discountAmount, 0),
        rentalTotal: toNum(r.rentalTotal, 0),
        lateDays: toNum(r.lateDays, 0),
        fineAmount: toNum(r.fineAmount, 0),
        totalAmount: toNum(r.totalAmount, 0),
        status: (r.status || 'ACTIVE') as RentalStatus,
        createdBy: r.createdBy || 'usr-admin-1',
        returnedBy: toOptStr(r.returnedBy),
        conditionNotes: r.conditionNotes || undefined,
      }));
  }

  return result;
}
