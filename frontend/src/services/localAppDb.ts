import {
  DomainError,
  ForbiddenError,
  InvalidLicenseError,
  RentalAlreadyReturnedError,
  RentalNotFoundError,
  RenterNotFoundError,
  UnauthorizedError,
  ValidationDomainError,
  VehicleAlreadyRentedError,
  VehicleNotFoundError,
  VehicleUnavailableError,
} from '../domain/exceptions';
import {
  normalizeCategoryFromInput,
  normalizeStatusFromInput,
  toGitHubRentalDTO,
  toGitHubRenterDTO,
  toGitHubVehicleDTO,
} from '../domain/githubMapper';
import { ensureLicenseValid } from '../domain/licensePolicy';
import { calcDueAt, calcLateFine, quoteRental } from '../domain/pricing';
import type {
  AuditLog,
  CategoryCode,
  ConditionDraft,
  DriverLicense,
  LicenseClass,
  Payment,
  Rental,
  Renter,
  StaffUser,
  UserRole,
  Vehicle,
  VehicleCategory,
  VehicleStatus,
} from '../domain/types';

export interface ClientStaffAccount extends StaffUser {
  password: string;
}

export interface ClientDatabaseState {
  categories: VehicleCategory[];
  vehicles: Vehicle[];
  renters: Renter[];
  licenses: DriverLicense[];
  rentals: Rental[];
  payments: Payment[];
  auditLogs: AuditLog[];
  conditionDrafts: ConditionDraft[];
  idempotencyCache: Record<string, unknown>;
}

const STORAGE_DB_KEY = 'drivenusa_client_db_v1';

const DEMO_ACCOUNTS: ClientStaffAccount[] = [
  {
    id: 'usr-admin-1',
    username: 'admin',
    fullName: 'Budi Santoso (Admin)',
    role: 'ADMIN',
    isActive: true,
    password: 'admin123',
  },
  {
    id: 'usr-kasir-1',
    username: 'kasir',
    fullName: 'Fitriani Lestari (Kasir)',
    role: 'CASHIER',
    isActive: true,
    password: 'kasir123',
  },
  {
    id: 'usr-manajer-1',
    username: 'manajer',
    fullName: 'Aulya Deswita (Manajer)',
    role: 'MANAGER',
    isActive: true,
    password: 'manajer123',
  },
];

function createUuid(): string {
  return globalThis.crypto.randomUUID();
}

export function createSeedDatabaseState(): ClientDatabaseState {
  const now = new Date();
  const daysAgo = (d: number, hourOffset = 0) =>
    new Date(now.getTime() - d * 86_400_000 + hourOffset * 3_600_000).toISOString();
  const daysAhead = (d: number, hourOffset = 0) =>
    new Date(now.getTime() + d * 86_400_000 + hourOffset * 3_600_000).toISOString();

  const categories: VehicleCategory[] = [
    {
      id: 1,
      code: 'MOTOR',
      name: 'Motor',
      fineMultiplier: 1.5,
      graceMinutes: 60,
      acceptedLicenseClasses: ['C'],
    },
    {
      id: 2,
      code: 'MOBIL',
      name: 'Mobil',
      fineMultiplier: 2.0,
      graceMinutes: 180,
      acceptedLicenseClasses: ['A', 'B1', 'B2'],
    },
    {
      id: 3,
      code: 'BUS',
      name: 'Bus',
      fineMultiplier: 2.5,
      graceMinutes: 180,
      acceptedLicenseClasses: ['B1', 'B2'],
    },
  ];

  const vehicles: Vehicle[] = [
    {
      id: 'veh-motor-1',
      plateNumber: 'AB 1234 CD',
      categoryId: 1,
      categoryCode: 'MOTOR',
      brand: 'Honda',
      model: 'Beat CBS',
      year: 2024,
      dailyRate: 80_000,
      status: 'AVAILABLE',
      odometerKm: 12_450,
      isDeleted: false,
      notes: 'Unit sinkron model Motor — kondisi prima, 2 helm SNI.',
    },
    {
      id: 'veh-motor-2',
      plateNumber: 'AB 4412 XY',
      categoryId: 1,
      categoryCode: 'MOTOR',
      brand: 'Yamaha',
      model: 'NMAX 155',
      year: 2025,
      dailyRate: 135_000,
      status: 'RENTED',
      odometerKm: 8_920,
      isDeleted: false,
    },
    {
      id: 'veh-motor-3',
      plateNumber: 'AB 7721 KL',
      categoryId: 1,
      categoryCode: 'MOTOR',
      brand: 'Honda',
      model: 'Vario 160',
      year: 2024,
      dailyRate: 110_000,
      status: 'AVAILABLE',
      odometerKm: 15_300,
      isDeleted: false,
    },
    {
      id: 'veh-mobil-1',
      plateNumber: 'AB 5678 EF',
      categoryId: 2,
      categoryCode: 'MOBIL',
      brand: 'Toyota',
      model: 'Avanza G',
      year: 2024,
      dailyRate: 300_000,
      status: 'AVAILABLE',
      odometerKm: 28_400,
      seatCapacity: 7,
      isDeleted: false,
      notes: 'Unit 7 kursi, transmisi manual.',
    },
    {
      id: 'veh-mobil-2',
      plateNumber: 'B 1842 KZA',
      categoryId: 2,
      categoryCode: 'MOBIL',
      brand: 'Toyota',
      model: 'Innova Zenix',
      year: 2025,
      dailyRate: 550_000,
      status: 'RENTED',
      odometerKm: 19_100,
      seatCapacity: 7,
      isDeleted: false,
    },
    {
      id: 'veh-mobil-3',
      plateNumber: 'AB 3390 MN',
      categoryId: 2,
      categoryCode: 'MOBIL',
      brand: 'Honda',
      model: 'Brio RS',
      year: 2023,
      dailyRate: 275_000,
      status: 'MAINTENANCE',
      odometerKm: 41_800,
      seatCapacity: 5,
      isDeleted: false,
      notes: 'Servis berkala 40.000 km & penggantian kampas rem.',
    },
    {
      id: 'veh-bus-1',
      plateNumber: 'B 9012 GH',
      categoryId: 3,
      categoryCode: 'BUS',
      brand: 'Mercedes-Benz',
      model: 'OH 1626 Jetbus',
      year: 2023,
      dailyRate: 1_200_000,
      status: 'AVAILABLE',
      odometerKm: 74_200,
      seatCapacity: 45,
      includesDriver: true,
      isDeleted: false,
      notes: 'Tarif harian sudah termasuk jasa sopir.',
    },
    {
      id: 'veh-bus-2',
      plateNumber: 'AB 8104 PQ',
      categoryId: 3,
      categoryCode: 'BUS',
      brand: 'Hino',
      model: 'RM 280 Medium',
      year: 2024,
      dailyRate: 950_000,
      status: 'AVAILABLE',
      odometerKm: 51_600,
      seatCapacity: 32,
      includesDriver: true,
      isDeleted: false,
    },
  ];

  const renters: Renter[] = [
    {
      id: 'ren-1',
      renterCode: 'P001',
      fullName: 'Rina Wijaya',
      nik: '3404015208960001',
      phone: '081234567890',
      email: 'rina.wijaya@example.id',
      address: 'Jl. Kaliurang KM 6, Sleman, DIY',
      renterType: 'MEMBER',
      memberNumber: 'DN-M-0001',
      memberSince: '2026-09-15',
      isActive: true,
      createdAt: daysAgo(60),
    },
    {
      id: 'ren-2',
      renterCode: 'P002',
      fullName: 'Dimas Pratama',
      nik: '3471031405940002',
      phone: '081398765432',
      email: 'dimas.pratama@example.id',
      address: 'Jl. Magelang No. 88, Yogyakarta',
      renterType: 'REGULAR',
      memberNumber: null,
      memberSince: null,
      isActive: true,
      createdAt: daysAgo(25),
    },
    {
      id: 'ren-3',
      renterCode: 'P003',
      fullName: 'Neysa Alzena',
      nik: '3402156103980003',
      phone: '085611223344',
      email: 'neysa.alzena@example.id',
      address: 'Bantul, Daerah Istimewa Yogyakarta',
      renterType: 'MEMBER',
      memberNumber: 'DN-M-0002',
      memberSince: '2026-10-12',
      isActive: true,
      createdAt: daysAgo(45),
    },
    {
      id: 'ren-4',
      renterCode: 'P004',
      fullName: 'Bagus Setiawan',
      nik: '3404072107920004',
      phone: '082144556677',
      email: 'bagus.setiawan@example.id',
      address: 'Depok, Sleman, DIY',
      renterType: 'REGULAR',
      memberNumber: null,
      memberSince: null,
      isActive: true,
      createdAt: daysAgo(5),
    },
  ];

  const licenses: DriverLicense[] = [
    {
      id: 'lic-1',
      renterId: 'ren-1',
      licenseNumber: 'SIM-001',
      licenseClass: 'A',
      expiryDate: '2028-08-15',
      photoDataUrl: null,
      verificationStatus: 'VERIFIED',
      verifiedBy: 'usr-kasir-1',
      verifiedAt: daysAgo(59),
      rejectionReason: null,
      createdAt: daysAgo(60),
    },
    {
      id: 'lic-2',
      renterId: 'ren-2',
      licenseNumber: '9405347100291',
      licenseClass: 'C',
      expiryDate: '2028-05-14',
      photoDataUrl: null,
      verificationStatus: 'VERIFIED',
      verifiedBy: 'usr-kasir-1',
      verifiedAt: daysAgo(20),
      rejectionReason: null,
      createdAt: daysAgo(24),
    },
    {
      id: 'lic-3',
      renterId: 'ren-3',
      licenseNumber: '9803340200882',
      licenseClass: 'B1',
      expiryDate: '2029-03-21',
      photoDataUrl: null,
      verificationStatus: 'VERIFIED',
      verifiedBy: 'usr-admin-1',
      verifiedAt: daysAgo(40),
      rejectionReason: null,
      createdAt: daysAgo(44),
    },
    {
      id: 'lic-4',
      renterId: 'ren-4',
      licenseNumber: '9207340400441',
      licenseClass: 'A',
      expiryDate: '2028-07-21',
      photoDataUrl: null,
      verificationStatus: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
      rejectionReason: null,
      createdAt: daysAgo(2),
    },
  ];

  const rentals: Rental[] = [
    {
      id: 'rnt-1',
      rentalCode: 'DN-20261201-001',
      renterId: 'ren-1',
      vehicleId: 'veh-motor-1',
      licenseId: 'lic-1',
      startAt: daysAgo(12),
      dueAt: daysAgo(9),
      returnedAt: daysAgo(9, -2),
      daysPlanned: 3,
      dailyRateSnapshot: 80_000,
      fineMultiplierSnapshot: 1.5,
      graceMinutesSnapshot: 60,
      isMemberSnapshot: true,
      subtotal: 240_000,
      discountAmount: 24_000,
      rentalTotal: 216_000,
      lateDays: 0,
      fineAmount: 0,
      totalAmount: 216_000,
      status: 'COMPLETED',
      createdBy: 'usr-kasir-1',
      returnedBy: 'usr-kasir-1',
    },
    {
      id: 'rnt-2',
      rentalCode: 'DN-20261203-002',
      renterId: 'ren-3',
      vehicleId: 'veh-mobil-1',
      licenseId: 'lic-3',
      startAt: daysAgo(8),
      dueAt: daysAgo(6),
      returnedAt: daysAgo(5, 5),
      daysPlanned: 2,
      dailyRateSnapshot: 300_000,
      fineMultiplierSnapshot: 2.0,
      graceMinutesSnapshot: 180,
      isMemberSnapshot: true,
      subtotal: 600_000,
      discountAmount: 60_000,
      rentalTotal: 540_000,
      lateDays: 2,
      fineAmount: 1_200_000,
      totalAmount: 1_740_000,
      status: 'COMPLETED',
      createdBy: 'usr-kasir-1',
      returnedBy: 'usr-kasir-1',
    },
    {
      id: 'rnt-3',
      rentalCode: 'DN-20261204-003',
      renterId: 'ren-3',
      vehicleId: 'veh-bus-1',
      licenseId: 'lic-3',
      startAt: daysAgo(5),
      dueAt: daysAgo(3),
      returnedAt: daysAgo(3, 1),
      daysPlanned: 2,
      dailyRateSnapshot: 1_200_000,
      fineMultiplierSnapshot: 2.5,
      graceMinutesSnapshot: 180,
      isMemberSnapshot: true,
      subtotal: 2_400_000,
      discountAmount: 240_000,
      rentalTotal: 2_160_000,
      lateDays: 0,
      fineAmount: 0,
      totalAmount: 2_160_000,
      status: 'COMPLETED',
      createdBy: 'usr-admin-1',
      returnedBy: 'usr-kasir-1',
    },
    {
      id: 'rnt-4',
      rentalCode: 'DN-20261206-004',
      renterId: 'ren-2',
      vehicleId: 'veh-motor-2',
      licenseId: 'lic-2',
      startAt: daysAgo(3),
      dueAt: daysAgo(0, -4),
      returnedAt: null,
      daysPlanned: 3,
      dailyRateSnapshot: 135_000,
      fineMultiplierSnapshot: 1.5,
      graceMinutesSnapshot: 60,
      isMemberSnapshot: false,
      subtotal: 405_000,
      discountAmount: 0,
      rentalTotal: 405_000,
      lateDays: 0,
      fineAmount: 0,
      totalAmount: 405_000,
      status: 'ACTIVE',
      createdBy: 'usr-kasir-1',
      returnedBy: null,
    },
    {
      id: 'rnt-5',
      rentalCode: 'DN-20261207-005',
      renterId: 'ren-1',
      vehicleId: 'veh-mobil-2',
      licenseId: 'lic-1',
      startAt: daysAgo(1),
      dueAt: daysAhead(1),
      returnedAt: null,
      daysPlanned: 2,
      dailyRateSnapshot: 550_000,
      fineMultiplierSnapshot: 2.0,
      graceMinutesSnapshot: 180,
      isMemberSnapshot: true,
      subtotal: 1_100_000,
      discountAmount: 110_000,
      rentalTotal: 990_000,
      lateDays: 0,
      fineAmount: 0,
      totalAmount: 990_000,
      status: 'ACTIVE',
      createdBy: 'usr-kasir-1',
      returnedBy: null,
    },
  ];

  const payments: Payment[] = [
    { id: createUuid(), rentalId: 'rnt-1', kind: 'RENTAL', amount: 216_000, method: 'QRIS', paidAt: daysAgo(12) },
    { id: createUuid(), rentalId: 'rnt-2', kind: 'RENTAL', amount: 540_000, method: 'TRANSFER', paidAt: daysAgo(8) },
    { id: createUuid(), rentalId: 'rnt-2', kind: 'FINE', amount: 1_200_000, method: 'CASH', paidAt: daysAgo(5, 5) },
    { id: createUuid(), rentalId: 'rnt-3', kind: 'RENTAL', amount: 2_160_000, method: 'TRANSFER', paidAt: daysAgo(5) },
    { id: createUuid(), rentalId: 'rnt-4', kind: 'RENTAL', amount: 405_000, method: 'CASH', paidAt: daysAgo(3) },
    { id: createUuid(), rentalId: 'rnt-5', kind: 'RENTAL', amount: 990_000, method: 'QRIS', paidAt: daysAgo(1) },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: createUuid(),
      actorId: 'usr-kasir-1',
      actorName: 'Fitriani Lestari (Kasir)',
      action: 'RENT',
      entity: 'rental',
      entityId: 'rnt-5',
      before: { vehicleStatus: 'AVAILABLE' },
      after: { vehicleStatus: 'RENTED', rentalCode: 'DN-20261207-005' },
      createdAt: daysAgo(1),
    },
    {
      id: createUuid(),
      actorId: 'usr-admin-1',
      actorName: 'Budi Santoso (Admin)',
      action: 'VERIFY_LICENSE',
      entity: 'driver_license',
      entityId: 'lic-3',
      before: { verificationStatus: 'PENDING' },
      after: { verificationStatus: 'VERIFIED' },
      createdAt: daysAgo(40),
    },
  ];

  return {
    categories,
    vehicles,
    renters,
    licenses,
    rentals,
    payments,
    auditLogs,
    conditionDrafts: [],
    idempotencyCache: {},
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getSafeStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore in restricted environments
  }
  return null;
}

function assertRole(user: StaffUser | null | undefined, allowed: UserRole[]): StaffUser {
  if (!user) {
    throw new UnauthorizedError('Sesi belum login. Silakan masuk terlebih dahulu.');
  }
  if (!allowed.includes(user.role)) {
    throw new ForbiddenError('Anda tidak memiliki izin untuk tindakan ini');
  }
  return user;
}

function parseRange(fromQuery?: string, toQuery?: string) {
  const fromMs = fromQuery ? Date.parse(fromQuery) : 0;
  const toMs = toQuery ? Date.parse(toQuery) : Number.MAX_SAFE_INTEGER;
  return {
    fromMs: Number.isNaN(fromMs) ? 0 : fromMs,
    toMs: Number.isNaN(toMs) ? Number.MAX_SAFE_INTEGER : toMs,
  };
}

export class LocalAppDatabase {
  private state: ClientDatabaseState;
  private storage: StorageLike | null;

  constructor(storage: StorageLike | null = getSafeStorage()) {
    this.storage = storage;
    this.state = this.loadOrInit();
  }

  private loadOrInit(): ClientDatabaseState {
    try {
      const raw = this.storage?.getItem(STORAGE_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ClientDatabaseState;
        if (parsed && Array.isArray(parsed.vehicles) && Array.isArray(parsed.renters)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createSeedDatabaseState();
    this.persist(seed);
    return seed;
  }

  private persist(next: ClientDatabaseState = this.state): void {
    try {
      this.storage?.setItem(STORAGE_DB_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors cleanly
    }
  }

  resetDemoData(actor: StaffUser | null): void {
    assertRole(actor, ['ADMIN']);
    this.state = createSeedDatabaseState();
    this.persist();
  }

  authenticate(username: string, password: string): StaffUser {
    const account = DEMO_ACCOUNTS.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.isActive,
    );
    if (!account || account.password !== password) {
      throw new UnauthorizedError('Username atau kata sandi salah');
    }
    return {
      id: account.id,
      username: account.username,
      fullName: account.fullName,
      role: account.role,
      isActive: account.isActive,
    };
  }

  private enrichVehicle(v: Vehicle) {
    const cat = this.state.categories.find((c) => c.code === v.categoryCode);
    return {
      ...v,
      categoryName: cat?.name ?? v.categoryCode,
      fineMultiplier: cat?.fineMultiplier ?? 2.0,
      graceMinutes: cat?.graceMinutes ?? 180,
      githubModel: toGitHubVehicleDTO(v, cat?.fineMultiplier ?? 2.0),
    };
  }

  private enrichRenter(r: Renter) {
    const licenses = this.state.licenses
      .filter((l) => l.renterId === r.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latestLicense = licenses[0] ?? null;
    const renterRentals = this.state.rentals.filter((rn) => rn.renterId === r.id);
    const completedRentals = renterRentals.filter((rn) => rn.status === 'COMPLETED');
    return {
      ...r,
      latestLicense,
      licenses,
      stats: {
        totalRentals: renterRentals.length,
        activeRentals: renterRentals.filter((rn) => rn.status === 'ACTIVE').length,
        totalSpent: completedRentals.reduce((acc, rn) => acc + rn.totalAmount, 0),
        totalFines: completedRentals.reduce((acc, rn) => acc + rn.fineAmount, 0),
        lateCount: completedRentals.filter((rn) => rn.lateDays > 0).length,
      },
      githubModel: toGitHubRenterDTO(
        r,
        latestLicense?.licenseNumber ?? null,
        latestLicense?.verificationStatus === 'VERIFIED',
      ),
    };
  }

  private enrichRental(rn: Rental) {
    const vehicle = this.state.vehicles.find((v) => v.id === rn.vehicleId);
    const renter = this.state.renters.find((r) => r.id === rn.renterId);
    const license = this.state.licenses.find((l) => l.id === rn.licenseId);
    return {
      ...rn,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            plateNumber: vehicle.plateNumber,
            brand: vehicle.brand,
            model: vehicle.model,
            categoryCode: vehicle.categoryCode,
            odometerKm: vehicle.odometerKm,
          }
        : null,
      renter: renter
        ? {
            id: renter.id,
            renterCode: renter.renterCode,
            fullName: renter.fullName,
            nik: renter.nik,
            phone: renter.phone,
            renterType: renter.renterType,
          }
        : null,
      license: license
        ? {
            id: license.id,
            licenseNumber: license.licenseNumber,
            licenseClass: license.licenseClass,
          }
        : null,
      githubModel: toGitHubRentalDTO(rn, vehicle?.plateNumber ?? '-', renter?.renterCode ?? rn.renterId),
    };
  }

  getCategories() {
    return { items: [...this.state.categories] };
  }

  updateCategory(
    actor: StaffUser | null,
    codeInput: CategoryCode,
    payload: { fineMultiplier: number; graceMinutes: number },
  ) {
    const user = assertRole(actor, ['ADMIN']);
    const code = codeInput.toUpperCase() as CategoryCode;
    const cat = this.state.categories.find((c) => c.code === code);
    if (!cat) {
      throw new ValidationDomainError('Kategori tidak ditemukan');
    }
    if (!Number.isFinite(payload.fineMultiplier) || payload.fineMultiplier <= 0) {
      throw new ValidationDomainError('Multiplier denda harus lebih dari 0');
    }
    if (!Number.isFinite(payload.graceMinutes) || payload.graceMinutes < 0) {
      throw new ValidationDomainError('Toleransi keterlambatan tidak boleh negatif');
    }

    const before = { fineMultiplier: cat.fineMultiplier, graceMinutes: cat.graceMinutes };
    cat.fineMultiplier = payload.fineMultiplier;
    cat.graceMinutes = payload.graceMinutes;

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'UPDATE_CATEGORY_POLICY',
      entity: 'vehicle_category',
      entityId: cat.code,
      before,
      after: { fineMultiplier: cat.fineMultiplier, graceMinutes: cat.graceMinutes },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return { ...cat };
  }

  getVehicles(params?: { category?: string; status?: string; q?: string }) {
    const catFilter = params?.category?.toUpperCase() ?? '';
    const statusFilter = params?.status?.toUpperCase() ?? '';
    const q = params?.q?.trim().toLowerCase() ?? '';

    const items = this.state.vehicles
      .filter((v) => !v.isDeleted)
      .filter((v) => (!catFilter || catFilter === 'ALL' ? true : v.categoryCode === catFilter))
      .filter((v) => (!statusFilter || statusFilter === 'ALL' ? true : v.status === statusFilter))
      .filter((v) => {
        if (!q) return true;
        return (
          v.plateNumber.toLowerCase().includes(q) ||
          v.brand.toLowerCase().includes(q) ||
          v.model.toLowerCase().includes(q)
        );
      })
      .map((v) => this.enrichVehicle(v));

    return { items, total: items.length };
  }

  createVehicle(
    actor: StaffUser | null,
    payload: {
      plateNumber: string;
      categoryCode: string;
      brand: string;
      model: string;
      year: number;
      dailyRate: number;
      odometerKm: number;
      seatCapacity?: number;
      notes?: string;
    },
  ) {
    const user = assertRole(actor, ['ADMIN']);
    const plateNumber = String(payload.plateNumber ?? '').trim().toUpperCase();
    const categoryCode = normalizeCategoryFromInput(String(payload.categoryCode ?? ''));
    const brand = String(payload.brand ?? '').trim();
    const model = String(payload.model ?? '').trim();
    const year = Number(payload.year ?? new Date().getFullYear());
    const dailyRate = Number(payload.dailyRate ?? 0);
    const odometerKm = Number(payload.odometerKm ?? 0);

    if (!plateNumber || !brand || !model || dailyRate <= 0) {
      throw new ValidationDomainError('Plat nomor, merek, model, dan tarif harian (> 0) wajib diisi');
    }
    if (this.state.vehicles.some((v) => !v.isDeleted && v.plateNumber.toUpperCase() === plateNumber)) {
      throw new ValidationDomainError(`Plat nomor ${plateNumber} sudah terdaftar`, {
        plateNumber,
      });
    }

    const cat = this.state.categories.find((c) => c.code === categoryCode)!;
    const vehicle: Vehicle = {
      id: `veh-${createUuid().slice(0, 8)}`,
      plateNumber,
      categoryId: cat.id,
      categoryCode,
      brand,
      model,
      year,
      dailyRate,
      status: 'AVAILABLE',
      odometerKm,
      seatCapacity: payload.seatCapacity ? Number(payload.seatCapacity) : undefined,
      includesDriver: categoryCode === 'BUS',
      isDeleted: false,
      notes: payload.notes ? String(payload.notes) : undefined,
    };

    this.state.vehicles.push(vehicle);
    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'CREATE_VEHICLE',
      entity: 'vehicle',
      entityId: vehicle.id,
      before: null,
      after: { plateNumber: vehicle.plateNumber, categoryCode },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return this.enrichVehicle(vehicle);
  }

  updateVehicle(
    actor: StaffUser | null,
    id: string,
    payload: { dailyRate?: number; odometerKm?: number; notes?: string },
  ) {
    const user = assertRole(actor, ['ADMIN']);
    const vehicle = this.state.vehicles.find((v) => v.id === id && !v.isDeleted);
    if (!vehicle) throw new VehicleNotFoundError('Kendaraan tidak ditemukan');

    const before = { dailyRate: vehicle.dailyRate, odometerKm: vehicle.odometerKm };
    if (payload.dailyRate !== undefined) {
      const rate = Number(payload.dailyRate);
      if (!Number.isFinite(rate) || rate <= 0) {
        throw new ValidationDomainError('Tarif harian harus bernilai positif');
      }
      vehicle.dailyRate = rate;
    }
    if (payload.odometerKm !== undefined) {
      const odo = Number(payload.odometerKm);
      if (!Number.isFinite(odo) || odo < 0) {
        throw new ValidationDomainError('Odometer tidak boleh negatif');
      }
      vehicle.odometerKm = odo;
    }
    if (payload.notes !== undefined) vehicle.notes = String(payload.notes);

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'UPDATE_VEHICLE',
      entity: 'vehicle',
      entityId: vehicle.id,
      before,
      after: { dailyRate: vehicle.dailyRate, odometerKm: vehicle.odometerKm },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return this.enrichVehicle(vehicle);
  }

  changeVehicleStatus(actor: StaffUser | null, id: string, statusInput: string) {
    const user = assertRole(actor, ['ADMIN']);
    const vehicle = this.state.vehicles.find((v) => v.id === id && !v.isDeleted);
    if (!vehicle) throw new VehicleNotFoundError('Kendaraan tidak ditemukan');
    if (vehicle.status === 'RENTED') {
      throw new VehicleAlreadyRentedError(
        'Status unit yang sedang disewa hanya dapat berubah melalui proses pengembalian',
      );
    }

    const nextStatus = normalizeStatusFromInput(statusInput) as VehicleStatus;
    if (nextStatus === 'RENTED') {
      throw new ValidationDomainError('Status RENTED hanya boleh ditetapkan melalui transaksi sewa');
    }

    const prevStatus = vehicle.status;
    vehicle.status = nextStatus;
    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'VEHICLE_STATUS',
      entity: 'vehicle',
      entityId: vehicle.id,
      before: { status: prevStatus },
      after: { status: nextStatus },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return this.enrichVehicle(vehicle);
  }

  getRenters(q?: string) {
    const term = q?.trim().toLowerCase() ?? '';
    const items = this.state.renters
      .filter((r) => r.isActive)
      .filter((r) => {
        if (!term) return true;
        return (
          r.fullName.toLowerCase().includes(term) ||
          r.nik.includes(term) ||
          r.phone.includes(term) ||
          r.renterCode.toLowerCase().includes(term)
        );
      })
      .map((r) => this.enrichRenter(r));
    return { items, total: items.length };
  }

  createRenter(
    actor: StaffUser | null,
    payload: { fullName: string; nik: string; phone: string; email?: string; address?: string },
  ) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const fullName = String(payload.fullName ?? '').trim();
    const nik = String(payload.nik ?? '').trim();
    const phone = String(payload.phone ?? '').trim();
    const email = String(payload.email ?? '').trim();
    const address = String(payload.address ?? '').trim();

    if (!fullName || !nik || !phone) {
      throw new ValidationDomainError('Nama lengkap, NIK, dan nomor HP wajib diisi');
    }
    if (!/^\d{16}$/.test(nik)) {
      throw new ValidationDomainError('NIK wajib 16 digit angka sesuai KTP', { field: 'nik' });
    }
    if (this.state.renters.some((r) => r.nik === nik)) {
      throw new ValidationDomainError('NIK tersebut sudah terdaftar di sistem', { nik });
    }

    const renterCode = `P${String(this.state.renters.length + 1).padStart(3, '0')}`;
    const renter: Renter = {
      id: `ren-${createUuid().slice(0, 8)}`,
      renterCode,
      fullName,
      nik,
      phone,
      email,
      address,
      renterType: 'REGULAR',
      memberNumber: null,
      memberSince: null,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    this.state.renters.unshift(renter);
    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'CREATE_RENTER',
      entity: 'renter',
      entityId: renter.id,
      before: null,
      after: { renterCode, fullName, nik },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return this.enrichRenter(renter);
  }

  upgradeMember(actor: StaffUser | null, renterId: string) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const renter = this.state.renters.find((r) => r.id === renterId && r.isActive);
    if (!renter) throw new RenterNotFoundError('Penyewa tidak ditemukan');

    if (renter.renterType === 'MEMBER') {
      return this.enrichRenter(renter);
    }

    const memberCount = this.state.renters.filter((r) => r.renterType === 'MEMBER').length;
    renter.renterType = 'MEMBER';
    renter.memberNumber = `DN-M-${String(memberCount + 1).padStart(4, '0')}`;
    renter.memberSince = new Date().toISOString().slice(0, 10);

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'UPGRADE_MEMBER',
      entity: 'renter',
      entityId: renter.id,
      before: { renterType: 'REGULAR' },
      after: { renterType: 'MEMBER', memberNumber: renter.memberNumber },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return this.enrichRenter(renter);
  }

  getRenterRentals(renterId: string) {
    const renter = this.state.renters.find((r) => r.id === renterId);
    if (!renter) throw new RenterNotFoundError('Penyewa tidak ditemukan');
    const items = this.state.rentals
      .filter((rn) => rn.renterId === renterId)
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .map((rn) => this.enrichRental(rn));
    return { items, total: items.length };
  }

  uploadLicense(
    actor: StaffUser | null,
    renterId: string,
    payload: {
      licenseNumber: string;
      licenseClass: LicenseClass;
      expiryDate: string;
      photoDataUrl: string | null;
    },
  ) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const renter = this.state.renters.find((r) => r.id === renterId && r.isActive);
    if (!renter) throw new RenterNotFoundError('Penyewa tidak ditemukan');

    const licenseNumber = String(payload.licenseNumber ?? '').trim();
    const licenseClass = String(payload.licenseClass ?? '').trim().toUpperCase() as LicenseClass;
    const expiryDate = String(payload.expiryDate ?? '').trim();
    if (!licenseNumber || !['A', 'B1', 'B2', 'C'].includes(licenseClass) || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      throw new ValidationDomainError('Nomor SIM, golongan (A/B1/B2/C), dan tanggal berlaku wajib diisi');
    }

    const lic: DriverLicense = {
      id: `lic-${createUuid().slice(0, 8)}`,
      renterId: renter.id,
      licenseNumber,
      licenseClass,
      expiryDate,
      photoDataUrl: payload.photoDataUrl ? String(payload.photoDataUrl) : null,
      verificationStatus: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
    };

    this.state.licenses.unshift(lic);
    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'UPLOAD_LICENSE',
      entity: 'driver_license',
      entityId: lic.id,
      before: null,
      after: { licenseNumber, licenseClass, expiryDate },
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return { ...lic };
  }

  verifyLicense(actor: StaffUser | null, licenseId: string) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const lic = this.state.licenses.find((l) => l.id === licenseId);
    if (!lic) throw new InvalidLicenseError('Data SIM tidak ditemukan');

    const todayWib = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    if (lic.expiryDate < todayWib) {
      throw new InvalidLicenseError(
        `Tidak dapat memverifikasi SIM yang sudah kedaluwarsa (${lic.expiryDate})`,
      );
    }

    lic.verificationStatus = 'VERIFIED';
    lic.verifiedBy = user.id;
    lic.verifiedAt = new Date().toISOString();
    lic.rejectionReason = null;

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'VERIFY_LICENSE',
      entity: 'driver_license',
      entityId: lic.id,
      before: { verificationStatus: 'PENDING' },
      after: { verificationStatus: 'VERIFIED' },
      createdAt: lic.verifiedAt,
    });
    this.persist();
    return { ...lic };
  }

  rejectLicense(actor: StaffUser | null, licenseId: string, reasonInput: string) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const lic = this.state.licenses.find((l) => l.id === licenseId);
    if (!lic) throw new InvalidLicenseError('Data SIM tidak ditemukan');

    const reason = reasonInput.trim();
    if (!reason) {
      throw new ValidationDomainError('Alasan penolakan SIM wajib diisi');
    }

    lic.verificationStatus = 'REJECTED';
    lic.verifiedBy = user.id;
    lic.verifiedAt = new Date().toISOString();
    lic.rejectionReason = reason;

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'REJECT_LICENSE',
      entity: 'driver_license',
      entityId: lic.id,
      before: null,
      after: { verificationStatus: 'REJECTED', reason },
      createdAt: lic.verifiedAt,
    });
    this.persist();
    return { ...lic };
  }

  getRentals(params?: { status?: string; q?: string }) {
    const statusFilter = params?.status?.toUpperCase() ?? '';
    const q = params?.q?.trim().toLowerCase() ?? '';

    const items = this.state.rentals
      .filter((r) => (!statusFilter || statusFilter === 'ALL' ? true : r.status === statusFilter))
      .map((r) => this.enrichRental(r))
      .filter((r) => {
        if (!q) return true;
        return (
          r.rentalCode.toLowerCase().includes(q) ||
          (r.vehicle?.plateNumber.toLowerCase().includes(q) ?? false) ||
          (r.renter?.fullName.toLowerCase().includes(q) ?? false) ||
          (r.renter?.nik.includes(q) ?? false)
        );
      })
      .sort((a, b) => b.startAt.localeCompare(a.startAt));

    return { items, total: items.length };
  }

  quoteRental(payload: { renterId: string; vehicleId: string; days: number }) {
    const renter = this.state.renters.find(
      (r) =>
        (r.id === payload.renterId ||
          r.renterCode === payload.renterId ||
          r.nik === payload.renterId) &&
        r.isActive,
    );
    if (!renter) {
      throw new RenterNotFoundError('Penyewa tidak terdaftar atau tidak aktif', {
        renterId: payload.renterId,
      });
    }

    const vehicle = this.state.vehicles.find((v) => v.id === payload.vehicleId && !v.isDeleted);
    if (!vehicle) {
      throw new VehicleNotFoundError('Kendaraan tidak ditemukan', { vehicleId: payload.vehicleId });
    }
    if (vehicle.status === 'RENTED') {
      throw new VehicleAlreadyRentedError(`Kendaraan ${vehicle.plateNumber} sedang disewa`, {
        plate: vehicle.plateNumber,
        vehicleId: vehicle.id,
        categoryCode: vehicle.categoryCode,
      });
    }
    if (vehicle.status !== 'AVAILABLE') {
      throw new VehicleUnavailableError(
        `Kendaraan ${vehicle.plateNumber} berstatus ${vehicle.status}`,
        { status: vehicle.status, plate: vehicle.plateNumber },
      );
    }

    const startAt = new Date().toISOString();
    const dueAt = calcDueAt(startAt, Number(payload.days));
    const latestLicense =
      this.state.licenses
        .filter((l) => l.renterId === renter.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;

    ensureLicenseValid(latestLicense, vehicle.categoryCode, dueAt);

    const quote = quoteRental(vehicle.dailyRate, Number(payload.days), renter.renterType === 'MEMBER');
    const category = this.state.categories.find((c) => c.code === vehicle.categoryCode)!;

    return {
      renterId: renter.id,
      renterName: renter.fullName,
      renterType: renter.renterType,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      categoryCode: vehicle.categoryCode,
      licenseId: latestLicense!.id,
      licenseNumber: latestLicense!.licenseNumber,
      licenseClass: latestLicense!.licenseClass,
      startAt,
      dueAt,
      fineMultiplier: category.fineMultiplier,
      graceMinutes: category.graceMinutes,
      ...quote,
    };
  }

  createRental(
    actor: StaffUser | null,
    payload: {
      renterId: string;
      vehicleId: string;
      days: number;
      paymentMethod?: 'CASH' | 'QRIS' | 'TRANSFER';
      conditionNotes?: string;
    },
    idempotencyKey?: string,
  ) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    if (idempotencyKey && this.state.idempotencyCache[idempotencyKey]) {
      return this.state.idempotencyCache[idempotencyKey];
    }

    const quote = this.quoteRental({
      renterId: payload.renterId,
      vehicleId: payload.vehicleId,
      days: Number(payload.days),
    });

    const vehicle = this.state.vehicles.find((v) => v.id === quote.vehicleId)!;
    const dateStamp = quote.startAt.slice(0, 10).replace(/-/g, '');
    const seq = String(this.state.rentals.length + 1).padStart(3, '0');
    const rentalCode = `DN-${dateStamp}-${seq}`;

    const rental: Rental = {
      id: `rnt-${createUuid().slice(0, 8)}`,
      rentalCode,
      renterId: quote.renterId,
      vehicleId: quote.vehicleId,
      licenseId: quote.licenseId,
      startAt: quote.startAt,
      dueAt: quote.dueAt,
      returnedAt: null,
      daysPlanned: quote.days,
      dailyRateSnapshot: quote.dailyRate,
      fineMultiplierSnapshot: quote.fineMultiplier,
      graceMinutesSnapshot: quote.graceMinutes,
      isMemberSnapshot: quote.isMember,
      subtotal: quote.subtotal,
      discountAmount: quote.discountAmount,
      rentalTotal: quote.rentalTotal,
      lateDays: 0,
      fineAmount: 0,
      totalAmount: quote.rentalTotal,
      status: 'ACTIVE',
      createdBy: user.id,
      returnedBy: null,
      conditionNotes: payload.conditionNotes,
    };

    vehicle.status = 'RENTED';
    this.state.rentals.unshift(rental);
    this.state.payments.push({
      id: createUuid(),
      rentalId: rental.id,
      kind: 'RENTAL',
      amount: rental.rentalTotal,
      method: payload.paymentMethod ?? 'CASH',
      paidAt: quote.startAt,
    });
    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'RENT',
      entity: 'rental',
      entityId: rental.id,
      before: { vehicleStatus: 'AVAILABLE' },
      after: {
        vehicleStatus: 'RENTED',
        rentalCode: rental.rentalCode,
        total: rental.rentalTotal,
      },
      createdAt: quote.startAt,
    });

    const enriched = this.enrichRental(rental);
    if (idempotencyKey) {
      this.state.idempotencyCache[idempotencyKey] = enriched;
    }
    this.persist();
    return enriched;
  }

  getReturnPreview(rentalId: string, simulatedReturnedAt?: string) {
    const rental = this.state.rentals.find((r) => r.id === rentalId || r.rentalCode === rentalId);
    if (!rental) {
      throw new RentalNotFoundError('Transaksi sewa tidak ditemukan', { rentalId });
    }
    if (rental.status !== 'ACTIVE') {
      throw new RentalAlreadyReturnedError('Kendaraan sudah dikembalikan sebelumnya', {
        rentalId: rental.id,
        rentalCode: rental.rentalCode,
        returnedAt: rental.returnedAt,
        totalAmount: rental.totalAmount,
      });
    }

    const returnedAt = simulatedReturnedAt || new Date().toISOString();
    const fine = calcLateFine(
      rental.dueAt,
      returnedAt,
      rental.dailyRateSnapshot,
      rental.fineMultiplierSnapshot,
      rental.graceMinutesSnapshot,
    );
    const vehicle = this.state.vehicles.find((v) => v.id === rental.vehicleId);
    const renter = this.state.renters.find((r) => r.id === rental.renterId);

    return {
      rentalId: rental.id,
      rentalCode: rental.rentalCode,
      plateNumber: vehicle?.plateNumber ?? '-',
      vehicleLabel: vehicle ? `${vehicle.brand} ${vehicle.model}` : '-',
      currentOdometerKm: vehicle?.odometerKm ?? 0,
      renterName: renter?.fullName ?? '-',
      startAt: rental.startAt,
      dueAt: rental.dueAt,
      returnedAtPreview: returnedAt,
      dailyRateSnapshot: rental.dailyRateSnapshot,
      fineMultiplierSnapshot: rental.fineMultiplierSnapshot,
      graceMinutesSnapshot: rental.graceMinutesSnapshot,
      rentalTotal: rental.rentalTotal,
      lateDays: fine.lateDays,
      overdueMinutes: fine.overdueMinutes,
      withinGrace: fine.withinGrace,
      fineAmount: fine.amount,
      totalAmount: rental.rentalTotal + fine.amount,
    };
  }

  returnRental(
    actor: StaffUser | null,
    rentalId: string,
    payload: {
      odometerKm?: number;
      returnedAt?: string;
      paymentMethod?: 'CASH' | 'QRIS' | 'TRANSFER';
      conditionNotes?: string;
    },
  ) {
    const user = assertRole(actor, ['ADMIN', 'CASHIER']);
    const rental = this.state.rentals.find((r) => r.id === rentalId || r.rentalCode === rentalId);
    if (!rental) {
      throw new RentalNotFoundError('Transaksi sewa tidak ditemukan', { rentalId });
    }
    if (rental.status !== 'ACTIVE') {
      throw new RentalAlreadyReturnedError('Kendaraan sudah dikembalikan sebelumnya', {
        rentalCode: rental.rentalCode,
        returnedAt: rental.returnedAt,
        totalAmount: rental.totalAmount,
      });
    }

    const vehicle = this.state.vehicles.find((v) => v.id === rental.vehicleId);
    if (payload.odometerKm !== undefined && vehicle) {
      if (!Number.isFinite(payload.odometerKm) || payload.odometerKm < vehicle.odometerKm) {
        throw new ValidationDomainError(
          `Odometer kembali (${payload.odometerKm} km) tidak boleh kurang dari odometer saat keluar (${vehicle.odometerKm} km)`,
          { field: 'odometer_km', minOdometer: vehicle.odometerKm },
        );
      }
    }

    const returnedAt = payload.returnedAt || new Date().toISOString();
    const fine = calcLateFine(
      rental.dueAt,
      returnedAt,
      rental.dailyRateSnapshot,
      rental.fineMultiplierSnapshot,
      rental.graceMinutesSnapshot,
    );

    rental.returnedAt = returnedAt;
    rental.lateDays = fine.lateDays;
    rental.fineAmount = fine.amount;
    rental.totalAmount = rental.rentalTotal + fine.amount;
    rental.status = 'COMPLETED';
    rental.returnedBy = user.id;
    if (payload.conditionNotes) {
      rental.conditionNotes = payload.conditionNotes;
    }

    if (vehicle) {
      vehicle.status = 'AVAILABLE';
      if (payload.odometerKm !== undefined) {
        vehicle.odometerKm = payload.odometerKm;
      }
    }

    if (fine.amount > 0) {
      this.state.payments.push({
        id: createUuid(),
        rentalId: rental.id,
        kind: 'FINE',
        amount: fine.amount,
        method: payload.paymentMethod ?? 'CASH',
        paidAt: returnedAt,
      });
    }

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'RETURN',
      entity: 'rental',
      entityId: rental.id,
      before: { status: 'ACTIVE', vehicleStatus: 'RENTED' },
      after: {
        status: 'COMPLETED',
        vehicleStatus: 'AVAILABLE',
        lateDays: fine.lateDays,
        fineAmount: fine.amount,
        totalAmount: rental.totalAmount,
      },
      createdAt: returnedAt,
    });

    this.persist();
    return this.enrichRental(rental);
  }

  getRevenueByCategory(actor: StaffUser | null, from?: string, to?: string) {
    assertRole(actor, ['ADMIN', 'MANAGER']);
    const { fromMs, toMs } = parseRange(from, to);

    const summary = new Map<
      CategoryCode,
      {
        categoryCode: CategoryCode;
        categoryName: string;
        transactionCount: number;
        rentalRevenue: number;
        fineRevenue: number;
        totalRevenue: number;
      }
    >();

    for (const cat of this.state.categories) {
      summary.set(cat.code, {
        categoryCode: cat.code,
        categoryName: cat.name,
        transactionCount: 0,
        rentalRevenue: 0,
        fineRevenue: 0,
        totalRevenue: 0,
      });
    }

    for (const r of this.state.rentals) {
      if (r.status !== 'COMPLETED') continue;
      const ms = Date.parse(r.returnedAt ?? r.startAt);
      if (ms < fromMs || ms > toMs) continue;
      const v = this.state.vehicles.find((veh) => veh.id === r.vehicleId);
      if (!v) continue;
      const bucket = summary.get(v.categoryCode);
      if (!bucket) continue;
      bucket.transactionCount += 1;
      bucket.rentalRevenue += r.rentalTotal;
      bucket.fineRevenue += r.fineAmount;
      bucket.totalRevenue += r.totalAmount;
    }

    return {
      items: Array.from(summary.values()).sort((a, b) => b.totalRevenue - a.totalRevenue),
    };
  }

  getFinesReport(actor: StaffUser | null, from?: string, to?: string) {
    assertRole(actor, ['ADMIN', 'MANAGER']);
    const { fromMs, toMs } = parseRange(from, to);

    const completedInRange = this.state.rentals.filter((r) => {
      if (r.status !== 'COMPLETED') return false;
      const ms = Date.parse(r.returnedAt ?? r.startAt);
      return ms >= fromMs && ms <= toMs;
    });

    const lateRentals = completedInRange
      .filter((r) => r.fineAmount > 0)
      .sort((a, b) => b.fineAmount - a.fineAmount);

    return {
      totalFines: lateRentals.reduce((acc, r) => acc + r.fineAmount, 0),
      totalRevenue: completedInRange.reduce((acc, r) => acc + r.totalAmount, 0),
      completedCount: completedInRange.length,
      lateCount: lateRentals.length,
      items: lateRentals.map((r) => this.enrichRental(r)),
    };
  }

  getPopularVehicles(actor: StaffUser | null, from?: string, to?: string, limit = 10) {
    assertRole(actor, ['ADMIN', 'MANAGER']);
    const { fromMs, toMs } = parseRange(from, to);

    const stats = new Map<
      string,
      {
        vehicleId: string;
        plateNumber: string;
        brand: string;
        model: string;
        categoryName: string;
        timesRented: number;
        totalDays: number;
        totalRevenue: number;
      }
    >();

    for (const r of this.state.rentals) {
      if (r.status === 'CANCELLED') continue;
      const ms = Date.parse(r.startAt);
      if (ms < fromMs || ms > toMs) continue;
      const v = this.state.vehicles.find((veh) => veh.id === r.vehicleId);
      if (!v) continue;
      const cat = this.state.categories.find((c) => c.code === v.categoryCode);
      const existing = stats.get(v.id) ?? {
        vehicleId: v.id,
        plateNumber: v.plateNumber,
        brand: v.brand,
        model: v.model,
        categoryName: cat?.name ?? v.categoryCode,
        timesRented: 0,
        totalDays: 0,
        totalRevenue: 0,
      };
      existing.timesRented += 1;
      existing.totalDays += r.daysPlanned;
      existing.totalRevenue += r.totalAmount;
      stats.set(v.id, existing);
    }

    return {
      items: Array.from(stats.values())
        .sort((a, b) => b.timesRented - a.timesRented || b.totalRevenue - a.totalRevenue)
        .slice(0, limit),
    };
  }

  buildReportsCsv(actor: StaffUser | null, from?: string, to?: string): string {
    assertRole(actor, ['ADMIN', 'MANAGER']);
    const { fromMs, toMs } = parseRange(from, to);

    const rows = [
      ['Kode Sewa', 'Plat', 'Kategori', 'Penyewa', 'Tipe', 'Hari', 'Sewa (Rp)', 'Telat (Hari)', 'Denda (Rp)', 'Total (Rp)', 'Status'],
    ];

    for (const r of this.state.rentals) {
      const ms = Date.parse(r.returnedAt ?? r.startAt);
      if (ms < fromMs || ms > toMs) continue;
      const v = this.state.vehicles.find((veh) => veh.id === r.vehicleId);
      const ren = this.state.renters.find((x) => x.id === r.renterId);
      rows.push([
        r.rentalCode,
        v?.plateNumber ?? '-',
        v?.categoryCode ?? '-',
        ren?.fullName ?? '-',
        r.isMemberSnapshot ? 'Member' : 'Reguler',
        String(r.daysPlanned),
        String(r.rentalTotal),
        String(r.lateDays),
        String(r.fineAmount),
        String(r.totalAmount),
        r.status,
      ]);
    }

    return rows.map((row) => row.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  }

  getConditionDrafts() {
    return { items: [...this.state.conditionDrafts] };
  }

  saveConditionDraft(
    actor: StaffUser | null,
    payload: { vehicleId: string; notes: string; photoDataUrl: string | null },
  ) {
    assertRole(actor, ['ADMIN', 'CASHIER']);
    const vehicleId = String(payload.vehicleId ?? '').trim();
    const notes = String(payload.notes ?? '').trim();
    if (!vehicleId || !notes) {
      throw new ValidationDomainError('Kendaraan dan catatan kondisi wajib diisi');
    }
    const vehicle = this.state.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) throw new VehicleNotFoundError('Kendaraan tidak ditemukan');

    const draft: ConditionDraft = {
      id: createUuid(),
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      notes,
      photoDataUrl: payload.photoDataUrl ? String(payload.photoDataUrl) : null,
      createdAt: new Date().toISOString(),
      synced: true,
    };
    this.state.conditionDrafts.unshift(draft);
    this.persist();
    return draft;
  }

  getAuditLogs(actor: StaffUser | null) {
    assertRole(actor, ['ADMIN', 'MANAGER']);
    return { items: this.state.auditLogs.slice(0, 100) };
  }

  getGitHubSnapshot() {
    const vehicles = this.state.vehicles
      .filter((v) => !v.isDeleted)
      .map((v) => {
        const cat = this.state.categories.find((c) => c.code === v.categoryCode);
        return toGitHubVehicleDTO(v, cat?.fineMultiplier ?? 2.0);
      });
    const renters = this.state.renters
      .filter((r) => r.isActive)
      .map((r) => {
        const lic = this.state.licenses
          .filter((l) => l.renterId === r.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        return toGitHubRenterDTO(
          r,
          lic?.licenseNumber ?? null,
          lic?.verificationStatus === 'VERIFIED',
        );
      });
    const rentals = this.state.rentals.map((rn) => {
      const v = this.state.vehicles.find((veh) => veh.id === rn.vehicleId);
      const r = this.state.renters.find((ren) => ren.id === rn.renterId);
      return toGitHubRentalDTO(rn, v?.plateNumber ?? '-', r?.renterCode ?? rn.renterId);
    });

    const completed = this.state.rentals.filter((r) => r.status === 'COMPLETED');
    const pendapatanPerJenis: Record<string, number> = { Motor: 0, Mobil: 0, Bus: 0 };
    const hitunganKendaraan: Record<string, number> = {};
    for (const rn of completed) {
      const v = this.state.vehicles.find((veh) => veh.id === rn.vehicleId);
      if (v) {
        const label = v.categoryCode === 'MOTOR' ? 'Motor' : v.categoryCode === 'BUS' ? 'Bus' : 'Mobil';
        pendapatanPerJenis[label] = (pendapatanPerJenis[label] ?? 0) + rn.totalAmount;
        hitunganKendaraan[v.plateNumber] = (hitunganKendaraan[v.plateNumber] ?? 0) + 1;
      }
    }

    return {
      source: 'Ftrlst/Sistem-Rental-Kendaraan',
      syncedAt: new Date().toISOString(),
      kendaraan: vehicles,
      penyewa: renters,
      penyewaan: rentals,
      laporan: {
        total_pendapatan: completed.reduce((acc, r) => acc + r.totalAmount, 0),
        total_denda: completed.reduce((acc, r) => acc + r.fineAmount, 0),
        pendapatan_per_jenis: pendapatanPerJenis,
        hitungan_kendaraan: hitunganKendaraan,
      },
    };
  }

  getSheetsDbExport(actor: StaffUser | null) {
    assertRole(actor, ['ADMIN']);
    return {
      categories: this.state.categories,
      vehicles: this.state.vehicles,
      renters: this.state.renters,
      licenses: this.state.licenses.map((l) => ({ ...l, photoDataUrl: null })),
      rentals: this.state.rentals,
    };
  }

  importSheetsDb(
    actor: StaffUser | null,
    payload: {
      spreadsheetId: string;
      categories?: VehicleCategory[];
      vehicles?: Vehicle[];
      renters?: Renter[];
      licenses?: DriverLicense[];
      rentals?: Rental[];
    },
  ) {
    const user = assertRole(actor, ['ADMIN']);
    const existingPhotos = new Map(this.state.licenses.map((l) => [l.id, l.photoDataUrl]));

    const counts = {
      categories: 0,
      vehicles: 0,
      renters: 0,
      licenses: 0,
      rentals: 0,
    };

    if (Array.isArray(payload.categories) && payload.categories.length > 0) {
      this.state.categories = payload.categories;
      counts.categories = this.state.categories.length;
    }
    if (Array.isArray(payload.vehicles) && payload.vehicles.length > 0) {
      this.state.vehicles = payload.vehicles;
      counts.vehicles = this.state.vehicles.length;
    }
    if (Array.isArray(payload.renters) && payload.renters.length > 0) {
      this.state.renters = payload.renters;
      counts.renters = this.state.renters.length;
    }
    if (Array.isArray(payload.licenses) && payload.licenses.length > 0) {
      this.state.licenses = payload.licenses.map((l) => ({
        ...l,
        photoDataUrl: l.photoDataUrl ?? existingPhotos.get(l.id) ?? null,
      }));
      counts.licenses = this.state.licenses.length;
    }
    if (Array.isArray(payload.rentals) && payload.rentals.length > 0) {
      this.state.rentals = payload.rentals;
      counts.rentals = this.state.rentals.length;
    }

    if (Object.values(counts).every((c) => c === 0)) {
      throw new ValidationDomainError('Tidak ada baris data valid yang ditemukan di Spreadsheet.');
    }

    this.state.auditLogs.unshift({
      id: createUuid(),
      actorId: user.id,
      actorName: user.fullName,
      action: 'SYNC_FROM_SHEETS',
      entity: 'spreadsheet',
      entityId: payload.spreadsheetId,
      before: null,
      after: counts,
      createdAt: new Date().toISOString(),
    });

    this.persist();
    return { synced: true, counts };
  }
}

export function mapDomainErrorToProblem(err: unknown) {
  if (err instanceof DomainError) {
    return {
      type: `https://api.drivenusa.id/errors/${err.code}`,
      title: err.code,
      status: err.httpStatus,
      detail: err.message,
      context: {
        ...err.context,
        pythonException: err.pythonException,
      },
    };
  }
  return {
    type: 'https://api.drivenusa.id/errors/INTERNAL_ERROR',
    title: 'INTERNAL_ERROR',
    status: 500,
    detail: err instanceof Error ? err.message : 'Terjadi kesalahan aplikasi.',
  };
}

export const localAppDb = new LocalAppDatabase();
