import type {
  AuditLog,
  CategoryCode,
  ConditionDraft,
  DriverLicense,
  LicenseClass,
  ProblemDetails,
  Rental,
  Renter,
  StaffUser,
  Vehicle,
  VehicleCategory,
  VehicleStatus,
} from '../domain/types';
import { localAppDb, mapDomainErrorToProblem } from '../services/localAppDb';

export interface EnrichedVehicle extends Vehicle {
  categoryName: string;
  fineMultiplier: number;
  graceMinutes: number;
}

export interface EnrichedRenter extends Renter {
  latestLicense: DriverLicense | null;
  licenses: DriverLicense[];
  stats: {
    totalRentals: number;
    activeRentals: number;
    totalSpent: number;
    totalFines: number;
    lateCount: number;
  };
}

export interface EnrichedRental extends Rental {
  vehicle: {
    id: string;
    plateNumber: string;
    brand: string;
    model: string;
    categoryCode: CategoryCode;
    odometerKm: number;
  } | null;
  renter: {
    id: string;
    renterCode: string;
    fullName: string;
    nik: string;
    phone: string;
    renterType: 'REGULAR' | 'MEMBER';
  } | null;
  license: {
    id: string;
    licenseNumber: string;
    licenseClass: LicenseClass;
  } | null;
}

export interface QuoteResponse {
  renterId: string;
  renterName: string;
  renterType: 'REGULAR' | 'MEMBER';
  vehicleId: string;
  plateNumber: string;
  categoryCode: CategoryCode;
  licenseId: string;
  licenseNumber: string;
  licenseClass: LicenseClass;
  startAt: string;
  dueAt: string;
  fineMultiplier: number;
  graceMinutes: number;
  days: number;
  dailyRate: number;
  isMember: boolean;
  subtotal: number;
  discountAmount: number;
  rentalTotal: number;
}

export interface ReturnPreviewResponse {
  rentalId: string;
  rentalCode: string;
  plateNumber: string;
  vehicleLabel: string;
  currentOdometerKm: number;
  renterName: string;
  startAt: string;
  dueAt: string;
  returnedAtPreview: string;
  dailyRateSnapshot: number;
  fineMultiplierSnapshot: number;
  graceMinutesSnapshot: number;
  rentalTotal: number;
  lateDays: number;
  overdueMinutes: number;
  withinGrace: boolean;
  fineAmount: number;
  totalAmount: number;
}

export class ApiProblemError extends Error {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

const STORAGE_AUTH_KEY = 'drivenusa_auth_session_v1';
const STORAGE_OFFLINE_DRAFTS_KEY = 'drivenusa_offline_drafts_v1';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: StaffUser;
}

export function getStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession | null): void {
  if (!session) {
    localStorage.removeItem(STORAGE_AUTH_KEY);
  } else {
    localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(session));
  }
}

function runLocal<T>(fn: () => T): Promise<T> {
  try {
    return Promise.resolve(fn());
  } catch (err) {
    return Promise.reject(new ApiProblemError(mapDomainErrorToProblem(err)));
  }
}

function currentActor(): StaffUser | null {
  return getStoredSession()?.user ?? null;
}

export const api = {
  async login(username: string, password: string): Promise<StoredSession> {
    return runLocal(() => {
      const user = localAppDb.authenticate(username, password);
      const session: StoredSession = {
        accessToken: `local-session-${crypto.randomUUID()}`,
        refreshToken: `local-refresh-${crypto.randomUUID()}`,
        user,
      };
      saveSession(session);
      return session;
    });
  },

  logout() {
    saveSession(null);
  },

  getCategories() {
    return runLocal(() => localAppDb.getCategories());
  },

  updateCategory(code: CategoryCode, payload: { fineMultiplier: number; graceMinutes: number }) {
    return runLocal(() => localAppDb.updateCategory(currentActor(), code, payload));
  },

  getVehicles(params?: { category?: string; status?: string; q?: string }) {
    return runLocal(() => localAppDb.getVehicles(params) as { items: EnrichedVehicle[]; total: number });
  },

  createVehicle(payload: {
    plateNumber: string;
    categoryCode: CategoryCode;
    brand: string;
    model: string;
    year: number;
    dailyRate: number;
    odometerKm: number;
    seatCapacity?: number;
    notes?: string;
  }) {
    return runLocal(() => localAppDb.createVehicle(currentActor(), payload) as EnrichedVehicle);
  },

  updateVehicle(id: string, payload: { dailyRate?: number; odometerKm?: number; notes?: string }) {
    return runLocal(() => localAppDb.updateVehicle(currentActor(), id, payload) as EnrichedVehicle);
  },

  changeVehicleStatus(id: string, status: VehicleStatus) {
    return runLocal(
      () => localAppDb.changeVehicleStatus(currentActor(), id, status) as EnrichedVehicle,
    );
  },

  getRenters(q?: string) {
    return runLocal(() => localAppDb.getRenters(q) as { items: EnrichedRenter[]; total: number });
  },

  createRenter(payload: {
    fullName: string;
    nik: string;
    phone: string;
    email?: string;
    address?: string;
  }) {
    return runLocal(() => localAppDb.createRenter(currentActor(), payload) as EnrichedRenter);
  },

  upgradeMember(renterId: string) {
    return runLocal(() => localAppDb.upgradeMember(currentActor(), renterId) as EnrichedRenter);
  },

  getRenterRentals(renterId: string) {
    return runLocal(
      () => localAppDb.getRenterRentals(renterId) as { items: EnrichedRental[]; total: number },
    );
  },

  uploadLicense(
    renterId: string,
    payload: {
      licenseNumber: string;
      licenseClass: LicenseClass;
      expiryDate: string;
      photoDataUrl: string | null;
    },
  ) {
    return runLocal(() => localAppDb.uploadLicense(currentActor(), renterId, payload));
  },

  verifyLicense(licenseId: string) {
    return runLocal(() => localAppDb.verifyLicense(currentActor(), licenseId));
  },

  rejectLicense(licenseId: string, reason: string) {
    return runLocal(() => localAppDb.rejectLicense(currentActor(), licenseId, reason));
  },

  getRentals(params?: { status?: string; q?: string }) {
    return runLocal(() => localAppDb.getRentals(params) as { items: EnrichedRental[]; total: number });
  },

  quoteRental(payload: { renterId: string; vehicleId: string; days: number }) {
    return runLocal(() => localAppDb.quoteRental(payload) as QuoteResponse);
  },

  createRental(
    payload: {
      renterId: string;
      vehicleId: string;
      days: number;
      paymentMethod: 'CASH' | 'QRIS' | 'TRANSFER';
      conditionNotes?: string;
    },
    idempotencyKey: string,
  ) {
    return runLocal(
      () => localAppDb.createRental(currentActor(), payload, idempotencyKey) as EnrichedRental,
    );
  },

  getReturnPreview(rentalId: string, simulatedReturnedAt?: string) {
    return runLocal(
      () => localAppDb.getReturnPreview(rentalId, simulatedReturnedAt) as ReturnPreviewResponse,
    );
  },

  returnRental(
    rentalId: string,
    payload: {
      odometerKm?: number;
      returnedAt?: string;
      paymentMethod: 'CASH' | 'QRIS' | 'TRANSFER';
      conditionNotes?: string;
    },
  ) {
    return runLocal(
      () => localAppDb.returnRental(currentActor(), rentalId, payload) as EnrichedRental,
    );
  },

  getRevenueByCategory(from?: string, to?: string) {
    return runLocal(() => localAppDb.getRevenueByCategory(currentActor(), from, to));
  },

  getFinesReport(from?: string, to?: string) {
    return runLocal(
      () =>
        localAppDb.getFinesReport(currentActor(), from, to) as {
          totalFines: number;
          totalRevenue: number;
          completedCount: number;
          lateCount: number;
          items: EnrichedRental[];
        },
    );
  },

  getPopularVehicles(from?: string, to?: string, limit = 10) {
    return runLocal(() => localAppDb.getPopularVehicles(currentActor(), from, to, limit));
  },

  async exportReportsCsv(from?: string, to?: string): Promise<void> {
    const csv = await runLocal(() => localAppDb.buildReportsCsv(currentActor(), from, to));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-drivenusa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  getConditionDrafts() {
    return runLocal(() => localAppDb.getConditionDrafts());
  },

  saveConditionDraft(payload: { vehicleId: string; notes: string; photoDataUrl: string | null }) {
    return runLocal(() => localAppDb.saveConditionDraft(currentActor(), payload));
  },

  getAuditLogs() {
    return runLocal(() => localAppDb.getAuditLogs(currentActor()));
  },

  getGitHubSnapshot() {
    return runLocal(() => localAppDb.getGitHubSnapshot());
  },

  getSheetsDbExport() {
    return runLocal(() => localAppDb.getSheetsDbExport(currentActor()));
  },

  importSheetsDb(payload: {
    spreadsheetId: string;
    categories?: VehicleCategory[];
    vehicles?: Vehicle[];
    renters?: Renter[];
    licenses?: DriverLicense[];
    rentals?: Rental[];
  }) {
    return runLocal(() => localAppDb.importSheetsDb(currentActor(), payload));
  },

  resetDemoData() {
    return runLocal(() => {
      localAppDb.resetDemoData(currentActor());
      return { reset: true };
    });
  },
};

export function getOfflineDraftQueue(): ConditionDraft[] {
  try {
    const raw = localStorage.getItem(STORAGE_OFFLINE_DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as ConditionDraft[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineDraftQueue(drafts: ConditionDraft[]): void {
  localStorage.setItem(STORAGE_OFFLINE_DRAFTS_KEY, JSON.stringify(drafts));
}
