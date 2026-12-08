import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalAppDatabase, type StorageLike } from './localAppDb';
import { InvalidLicenseError } from '../domain/exceptions';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

test('LocalAppDatabase executes complete rent and return lifecycle cleanly', () => {
  const db = new LocalAppDatabase(createMemoryStorage());
  const kasir = db.authenticate('kasir', 'kasir123');

  const rented = db.createRental(
    kasir,
    {
      renterId: 'ren-1',
      vehicleId: 'veh-mobil-1',
      days: 2,
      paymentMethod: 'QRIS',
    },
    'idem-client-1',
  ) as { id: string; rentalTotal: number; vehicle: { status?: string } };

  assert.equal(rented.rentalTotal, 540_000);
  const afterRent = db.getVehicles({ q: 'AB 5678 EF' });
  assert.equal(afterRent.items[0].status, 'RENTED');

  const returned = db.returnRental(kasir, rented.id, {
    odometerKm: 28_510,
    returnedAt: new Date(Date.now() + 2 * 86_400_000 + 29 * 3_600_000).toISOString(),
    paymentMethod: 'CASH',
  }) as { lateDays: number; fineAmount: number; totalAmount: number; status: string };

  assert.equal(returned.status, 'COMPLETED');
  assert.equal(returned.lateDays, 2);
  assert.equal(returned.fineAmount, 1_200_000);
  assert.equal(returned.totalAmount, 1_740_000);
});

test('LocalAppDatabase blocks Bus rental for renter holding SIM A only', () => {
  const db = new LocalAppDatabase(createMemoryStorage());
  const kasir = db.authenticate('kasir', 'kasir123');

  assert.throws(
    () =>
      db.createRental(kasir, {
        renterId: 'ren-1',
        vehicleId: 'veh-bus-1',
        days: 1,
      }),
    InvalidLicenseError,
  );
});
