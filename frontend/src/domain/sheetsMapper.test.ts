import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSpreadsheetId,
  parseSheetTablesToDatabase,
  serializeDatabaseToSheetTables,
  type SheetSyncPayload,
} from './sheetsMapper';

test('parseSpreadsheetId extracts ID from full Google Sheets URL and raw ID', () => {
  assert.equal(
    parseSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?gid=0#gid=0',
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
  );
  assert.equal(
    parseSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
  );
  assert.equal(parseSpreadsheetId('https://example.com/not-a-sheet'), null);
  assert.equal(parseSpreadsheetId('   '), null);
});

test('serializeDatabaseToSheetTables round-trips cleanly via parseSheetTablesToDatabase', () => {
  const sample: SheetSyncPayload = {
    categories: [
      {
        id: 1,
        code: 'MOTOR',
        name: 'Motor',
        fineMultiplier: 1.5,
        graceMinutes: 60,
        acceptedLicenseClasses: ['C'],
      },
    ],
    vehicles: [
      {
        id: 'veh-1',
        plateNumber: 'AB 1234 CD',
        categoryId: 1,
        categoryCode: 'MOTOR',
        brand: 'Honda',
        model: 'Beat CBS',
        year: 2024,
        dailyRate: 80_000,
        status: 'AVAILABLE',
        odometerKm: 12_450,
        includesDriver: false,
        isDeleted: false,
        notes: 'Prima',
      },
    ],
    renters: [
      {
        id: 'ren-1',
        renterCode: 'P001',
        fullName: 'Rina Wijaya',
        nik: '3404015208960001',
        phone: '081234567890',
        email: 'rina@example.com',
        address: 'Sleman',
        renterType: 'MEMBER',
        memberNumber: 'DN-M-0001',
        memberSince: '2025-01-01',
        isActive: true,
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
    licenses: [
      {
        id: 'lic-1',
        renterId: 'ren-1',
        licenseNumber: 'SIM-001',
        licenseClass: 'A',
        expiryDate: '2028-08-15',
        photoDataUrl: null,
        verificationStatus: 'VERIFIED',
        verifiedBy: 'usr-admin-1',
        verifiedAt: '2026-01-01T00:00:00.000Z',
        rejectionReason: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    rentals: [
      {
        id: 'rnt-1',
        rentalCode: 'DN-20261201-001',
        renterId: 'ren-1',
        vehicleId: 'veh-1',
        licenseId: 'lic-1',
        startAt: '2026-12-01T02:00:00.000Z',
        dueAt: '2026-12-03T02:00:00.000Z',
        returnedAt: '2026-12-03T02:30:00.000Z',
        daysPlanned: 2,
        dailyRateSnapshot: 80_000,
        fineMultiplierSnapshot: 1.5,
        graceMinutesSnapshot: 60,
        isMemberSnapshot: true,
        subtotal: 160_000,
        discountAmount: 16_000,
        rentalTotal: 144_000,
        lateDays: 0,
        fineAmount: 0,
        totalAmount: 144_000,
        status: 'COMPLETED',
        createdBy: 'usr-kasir-1',
        returnedBy: 'usr-kasir-1',
        conditionNotes: 'Aman',
      },
    ],
  };

  const tables = serializeDatabaseToSheetTables(sample);
  const stringified = {
    Kategori: tables.Kategori.map((r) => r.map(String)),
    Kendaraan: tables.Kendaraan.map((r) => r.map(String)),
    Penyewa: tables.Penyewa.map((r) => r.map(String)),
    SIM: tables.SIM.map((r) => r.map(String)),
    Penyewaan: tables.Penyewaan.map((r) => r.map(String)),
  };

  const parsed = parseSheetTablesToDatabase(stringified);
  assert.deepEqual(parsed.categories, sample.categories);
  assert.deepEqual(parsed.vehicles, sample.vehicles);
  assert.deepEqual(parsed.renters, sample.renters);
  assert.deepEqual(parsed.licenses, sample.licenses);
  assert.deepEqual(parsed.rentals, sample.rentals);
});
