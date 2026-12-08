export type UserRole = 'ADMIN' | 'CASHIER' | 'MANAGER';
export type CategoryCode = 'MOTOR' | 'MOBIL' | 'BUS';
export type VehicleStatus = 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' | 'INACTIVE';
export type RenterType = 'REGULAR' | 'MEMBER';
export type LicenseClass = 'A' | 'B1' | 'B2' | 'C';
export type LicenseVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type RentalStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type PaymentKind = 'RENTAL' | 'FINE';

export interface StaffUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface VehicleCategory {
  id: number;
  code: CategoryCode;
  name: string;
  fineMultiplier: number;
  graceMinutes: number;
  acceptedLicenseClasses: LicenseClass[];
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  categoryId: number;
  categoryCode: CategoryCode;
  brand: string;
  model: string;
  year: number;
  dailyRate: number;
  status: VehicleStatus;
  odometerKm: number;
  seatCapacity?: number; // maps to Mobil.jumlah_kursi & Bus.kapasitas in GitHub backend
  includesDriver?: boolean; // true for Bus in GitHub backend
  isDeleted: boolean;
  notes?: string;
}

export interface Renter {
  id: string;
  renterCode: string; // maps to id_penyewa e.g. P001
  fullName: string;
  nik: string;
  phone: string;
  email: string;
  address: string;
  renterType: RenterType;
  memberNumber: string | null;
  memberSince: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface DriverLicense {
  id: string;
  renterId: string;
  licenseNumber: string;
  licenseClass: LicenseClass;
  expiryDate: string; // YYYY-MM-DD
  photoDataUrl: string | null;
  verificationStatus: LicenseVerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface Rental {
  id: string;
  rentalCode: string;
  renterId: string;
  vehicleId: string;
  licenseId: string;
  startAt: string;
  dueAt: string;
  returnedAt: string | null;
  daysPlanned: number;
  dailyRateSnapshot: number;
  fineMultiplierSnapshot: number;
  graceMinutesSnapshot: number;
  isMemberSnapshot: boolean;
  subtotal: number;
  discountAmount: number;
  rentalTotal: number;
  lateDays: number;
  fineAmount: number;
  totalAmount: number;
  status: RentalStatus;
  createdBy: string;
  returnedBy: string | null;
  conditionNotes?: string;
}

export interface Payment {
  id: string;
  rentalId: string;
  kind: PaymentKind;
  amount: number;
  method: 'CASH' | 'QRIS' | 'TRANSFER';
  paidAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
}

export interface ConditionDraft {
  id: string;
  vehicleId: string;
  plateNumber: string;
  notes: string;
  photoDataUrl: string | null;
  createdAt: string;
  synced: boolean;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  context?: Record<string, unknown>;
  trace_id?: string;
}
