import type { CategoryCode, Rental, Renter, Vehicle, VehicleStatus } from './types';

/**
 * Bidirectional mappers between DriveNusa Blueprint REST models and
 * Ftrlst/Sistem-Rental-Kendaraan Python OOP models (Kendaraan, Penyewa, Penyewaan, Laporan).
 */

export interface GitHubVehicleDTO {
  plat: string;
  merk: string;
  jenis: 'Motor' | 'Mobil' | 'Bus';
  tarif_dasar: number;
  tersedia: boolean;
  jumlah_kursi?: number;
  kapasitas?: number;
  tarif_denda_per_hari: number;
}

export interface GitHubRenterDTO {
  id_penyewa: string;
  nama: string;
  no_sim: string;
  sim_valid: boolean;
  tipe: 'Reguler' | 'Member';
  diskon: number;
}

export interface GitHubRentalDTO {
  kode_sewa: string;
  kendaraan_plat: string;
  id_penyewa: string;
  tanggal_sewa: string;
  lama_sewa: number;
  tanggal_jatuh_tempo: string;
  tanggal_kembali: string | null;
  status: 'belum_mulai' | 'berjalan' | 'selesai';
  total_biaya: number;
  denda: number;
}

const CATEGORY_TO_GITHUB_KIND: Record<CategoryCode, 'Motor' | 'Mobil' | 'Bus'> = {
  MOTOR: 'Motor',
  MOBIL: 'Mobil',
  BUS: 'Bus',
};

export function normalizeCategoryFromInput(input: string): CategoryCode {
  const upper = input.trim().toUpperCase();
  if (upper === 'MOTOR') return 'MOTOR';
  if (upper === 'MOBIL') return 'MOBIL';
  if (upper === 'BUS') return 'BUS';
  return 'MOBIL';
}

export function normalizeStatusFromInput(input: unknown, fallback: VehicleStatus = 'AVAILABLE'): VehicleStatus {
  if (typeof input === 'boolean') return input ? 'AVAILABLE' : 'RENTED';
  if (typeof input === 'string') {
    const upper = input.trim().toUpperCase();
    if (upper === 'AVAILABLE' || upper === 'TERSEDIA') return 'AVAILABLE';
    if (upper === 'RENTED' || upper === 'DISEWA') return 'RENTED';
    if (upper === 'MAINTENANCE' || upper === 'PERAWATAN') return 'MAINTENANCE';
    if (upper === 'INACTIVE' || upper === 'NONAKTIF') return 'INACTIVE';
  }
  return fallback;
}

export function toGitHubVehicleDTO(vehicle: Vehicle, fineMultiplier: number): GitHubVehicleDTO {
  const dto: GitHubVehicleDTO = {
    plat: vehicle.plateNumber,
    merk: `${vehicle.brand} ${vehicle.model}`.trim(),
    jenis: CATEGORY_TO_GITHUB_KIND[vehicle.categoryCode],
    tarif_dasar: vehicle.dailyRate,
    tersedia: vehicle.status === 'AVAILABLE',
    tarif_denda_per_hari: Math.round(vehicle.dailyRate * fineMultiplier),
  };
  if (vehicle.categoryCode === 'MOBIL' && vehicle.seatCapacity) {
    dto.jumlah_kursi = vehicle.seatCapacity;
  }
  if (vehicle.categoryCode === 'BUS' && vehicle.seatCapacity) {
    dto.kapasitas = vehicle.seatCapacity;
  }
  return dto;
}

export function toGitHubRenterDTO(renter: Renter, licenseNumber: string | null, simValid: boolean): GitHubRenterDTO {
  return {
    id_penyewa: renter.renterCode,
    nama: renter.fullName,
    no_sim: licenseNumber ?? '-',
    sim_valid: simValid,
    tipe: renter.renterType === 'MEMBER' ? 'Member' : 'Reguler',
    diskon: renter.renterType === 'MEMBER' ? 0.1 : 0.0,
  };
}

export function toGitHubRentalDTO(rental: Rental, plateNumber: string, renterCode: string): GitHubRentalDTO {
  const statusMap: Record<Rental['status'], GitHubRentalDTO['status']> = {
    ACTIVE: 'berjalan',
    COMPLETED: 'selesai',
    CANCELLED: 'selesai',
  };
  return {
    kode_sewa: rental.rentalCode,
    kendaraan_plat: plateNumber,
    id_penyewa: renterCode,
    tanggal_sewa: rental.startAt.slice(0, 10),
    lama_sewa: rental.daysPlanned,
    tanggal_jatuh_tempo: rental.dueAt.slice(0, 10),
    tanggal_kembali: rental.returnedAt ? rental.returnedAt.slice(0, 10) : null,
    status: statusMap[rental.status],
    total_biaya: rental.rentalTotal,
    denda: rental.fineAmount,
  };
}
