import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteRental, calcLateFine, calcDueAt } from './pricing';
import { ensureLicenseValid } from './licensePolicy';
import { InvalidLicenseError, ValidationDomainError } from './exceptions';
import { toGitHubVehicleDTO, toGitHubRenterDTO } from './githubMapper';
import type { DriverLicense, Renter, Vehicle } from './types';

test('quoteRental applies 10% member discount and rounds properly', () => {
  const regular = quoteRental(400_000, 3, false);
  assert.equal(regular.subtotal, 1_200_000);
  assert.equal(regular.discountAmount, 0);
  assert.equal(regular.rentalTotal, 1_200_000);

  const member = quoteRental(400_000, 3, true);
  assert.equal(member.subtotal, 1_200_000);
  assert.equal(member.discountAmount, 120_000);
  assert.equal(member.rentalTotal, 1_080_000);
});

test('quoteRental rejects non-positive days or daily rate', () => {
  assert.throws(() => quoteRental(80_000, 0, false), ValidationDomainError);
  assert.throws(() => quoteRental(0, 2, false), ValidationDomainError);
});

test('calcLateFine matches Blueprint §7.5 example and respects grace minutes', () => {
  const start = '2026-12-01T02:00:00.000Z';
  const due = calcDueAt(start, 3); // 2026-12-04T02:00:00.000Z

  // Within 180 min grace (2h 30m late) -> fine = 0
  const withinGrace = calcLateFine(due, '2026-12-04T04:30:00.000Z', 400_000, 2.0, 180);
  assert.equal(withinGrace.lateDays, 0);
  assert.equal(withinGrace.amount, 0);
  assert.equal(withinGrace.withinGrace, true);

  // Blueprint example: returned 29 hours after due -> ceil(29/24) = 2 -> 400k * 2.0 * 2 = 1.6M
  const late29h = calcLateFine(due, '2026-12-05T07:00:00.000Z', 400_000, 2.0, 180);
  assert.equal(late29h.lateDays, 2);
  assert.equal(late29h.amount, 1_600_000);
  assert.equal(late29h.withinGrace, false);
});

test('calcLateFine never returns negative fine when returned early', () => {
  const fine = calcLateFine('2026-12-05T02:00:00.000Z', '2026-12-04T10:00:00.000Z', 80_000, 1.5, 60);
  assert.equal(fine.lateDays, 0);
  assert.equal(fine.amount, 0);
});

test('ensureLicenseValid enforces verified status, category class, and expiry before due date', () => {
  const baseLicense: DriverLicense = {
    id: 'lic-1',
    renterId: 'ren-1',
    licenseNumber: 'SIM-C-001',
    licenseClass: 'C',
    expiryDate: '2027-06-01',
    photoDataUrl: null,
    verificationStatus: 'VERIFIED',
    verifiedBy: 'usr-1',
    verifiedAt: '2026-12-01T00:00:00.000Z',
    rejectionReason: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  // Valid Motor + SIM C
  assert.doesNotThrow(() => ensureLicenseValid(baseLicense, 'MOTOR', '2026-12-10T05:00:00.000Z'));

  // Invalid Mobil + SIM C
  assert.throws(
    () => ensureLicenseValid(baseLicense, 'MOBIL', '2026-12-10T05:00:00.000Z'),
    InvalidLicenseError,
  );

  // Unverified SIM
  assert.throws(
    () =>
      ensureLicenseValid(
        { ...baseLicense, verificationStatus: 'PENDING' },
        'MOTOR',
        '2026-12-10T05:00:00.000Z',
      ),
    InvalidLicenseError,
  );

  // Expired before due date
  assert.throws(
    () =>
      ensureLicenseValid(
        { ...baseLicense, expiryDate: '2026-12-09' },
        'MOTOR',
        '2026-12-10T05:00:00.000Z',
      ),
    InvalidLicenseError,
  );
});

test('githubMapper produces compatible DTOs for Sistem-Rental-Kendaraan', () => {
  const vehicle: Vehicle = {
    id: 'veh-1',
    plateNumber: 'AB 1234 CD',
    categoryId: 2,
    categoryCode: 'MOBIL',
    brand: 'Toyota',
    model: 'Avanza',
    year: 2024,
    dailyRate: 300_000,
    status: 'AVAILABLE',
    odometerKm: 21500,
    seatCapacity: 7,
    isDeleted: false,
  };
  const renter: Renter = {
    id: 'ren-1',
    renterCode: 'P001',
    fullName: 'Rina Wijaya',
    nik: '3404012345670001',
    phone: '081234567890',
    email: 'rina@example.com',
    address: 'Sleman, Yogyakarta',
    renterType: 'MEMBER',
    memberNumber: 'DN-M-0001',
    memberSince: '2026-10-01',
    isActive: true,
    createdAt: '2026-10-01T00:00:00.000Z',
  };

  const ghV = toGitHubVehicleDTO(vehicle, 2.0);
  assert.equal(ghV.plat, 'AB 1234 CD');
  assert.equal(ghV.jenis, 'Mobil');
  assert.equal(ghV.jumlah_kursi, 7);
  assert.equal(ghV.tersedia, true);

  const ghR = toGitHubRenterDTO(renter, 'SIM-001', true);
  assert.equal(ghR.id_penyewa, 'P001');
  assert.equal(ghR.tipe, 'Member');
  assert.equal(ghR.diskon, 0.1);
});
