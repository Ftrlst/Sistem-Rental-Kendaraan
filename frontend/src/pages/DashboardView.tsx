import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import type { ConditionDraft, StaffUser } from "../domain/types";
import type {
  EnrichedRental,
  EnrichedRenter,
  EnrichedVehicle,
} from "../api/client";
import { formatDateTimeWIB, formatRupiah } from "../utils/format";
import { compressImageFile } from "../utils/imageCompress";
import { RentalStatusLabel } from "../components/StatusText";
import { VehicleIllustration } from "../components/VehicleIcon";
import type { NavTab } from "../components/AppShell";

interface DashboardViewProps {
  user: StaffUser;
  vehicles: EnrichedVehicle[];
  rentals: EnrichedRental[];
  renters: EnrichedRenter[];
  isOnline: boolean;
  offlineDrafts: ConditionDraft[];
  syncedDrafts: ConditionDraft[];
  onSaveConditionDraft: (
    vehicleId: string,
    notes: string,
    photoDataUrl: string | null,
  ) => Promise<void>;
  onSyncDrafts: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onStartRentalForVehicle: (vehicleId: string) => void;
  onOpenReturnModal: (rental: EnrichedRental) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  vehicles,
  rentals,
  renters,
  isOnline,
  offlineDrafts,
  syncedDrafts,
  onSaveConditionDraft,
  onSyncDrafts,
  onNavigate,
  onStartRentalForVehicle,
  onOpenReturnModal,
}) => {
  const canTransact = user.role === "ADMIN" || user.role === "CASHIER";
  const nowMs = Date.now();

  const availableVehicles = vehicles.filter((v) => v.status === "AVAILABLE");
  const activeRentals = rentals.filter((r) => r.status === "ACTIVE");
  const overdueRentals = activeRentals.filter(
    (r) => Date.parse(r.dueAt) < nowMs,
  );
  const completedRentals = rentals.filter((r) => r.status === "COMPLETED");
  const totalRevenue = completedRentals.reduce(
    (acc, r) => acc + r.totalAmount,
    0,
  );
  const pendingLicenses = renters.filter(
    (r) => r.latestLicense?.verificationStatus === "PENDING",
  );

  // Condition draft form (works offline via Background Sync queue!)
  const [draftVehicleId, setDraftVehicleId] = useState(vehicles[0]?.id ?? "");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftMsg, setDraftMsg] = useState<string | null>(null);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setDraftPhoto(compressed);
  };

  const handleSubmitDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftVehicleId || !draftNotes.trim()) return;
    setSavingDraft(true);
    setDraftMsg(null);
    try {
      await onSaveConditionDraft(draftVehicleId, draftNotes.trim(), draftPhoto);
      setDraftNotes("");
      setDraftPhoto(null);
      setDraftMsg(
        isOnline
          ? "Catatan kondisi kendaraan berhasil disimpan ke server."
          : "Disimpan ke antrean offline — akan disinkronkan otomatis saat online.",
      );
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <section
        aria-label="Ringkasan operasional"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Armada Tersedia</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 font-mono-num">
            {availableVehicles.length}
            <span className="text-sm font-normal text-slate-400">
              {" "}
              / {vehicles.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Siap disewakan hari ini</p>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Sewa Aktif</p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 font-mono-num">
            {activeRentals.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overdueRentals.length > 0 ? (
              <span className="text-rose-700 font-semibold">
                {overdueRentals.length} melewati jatuh tempo
              </span>
            ) : (
              "Semua dalam batas waktu"
            )}
          </p>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            SIM Menunggu Verifikasi
          </p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 font-mono-num">
            {pendingLicenses.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("renters")}
            className="mt-1 text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1"
          >
            <span>Tinjau penyewa</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Total Pendapatan Selesai
          </p>
          <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-slate-900 font-mono-num truncate">
            {formatRupiah(totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-num">
            {completedRentals.length} transaksi selesai
          </p>
        </div>
      </section>

      {/* Main 2-column split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Rentals & Overdue Watchlist */}
        <section className="lg:col-span-7 bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Sewa Aktif & Pengembalian
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pantau jatuh tempo sewa berjalan secara langsung (WIB)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("rentals")}
              className="text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
            >
              Lihat semua
            </button>
          </div>

          {activeRentals.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <CheckCircle2
                className="w-8 h-8 text-slate-300 mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-700">
                Tidak ada transaksi aktif
              </p>
              <p className="text-xs text-slate-500">
                Buat transaksi sewa baru melalui tombol Sewa Baru di atas.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeRentals.map((r) => {
                const isOverdue = Date.parse(r.dueAt) < nowMs;
                return (
                  <div
                    key={r.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {r.vehicle && (
                        <VehicleIllustration
                          category={r.vehicle.categoryCode}
                          className="w-10 h-10 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono-num text-sm font-semibold text-slate-900">
                            {r.vehicle?.plateNumber ?? "-"}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-sm font-medium text-slate-800 truncate">
                            {r.renter?.fullName ?? "-"}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-mono-num">{r.rentalCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>
                              Jatuh tempo: {formatDateTimeWIB(r.dueAt)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <RentalStatusLabel
                            status={r.status}
                            isOverdue={isOverdue}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono-num text-sm font-semibold text-slate-900">
                        {formatRupiah(r.rentalTotal)}
                      </span>
                      {canTransact && (
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => onOpenReturnModal(r)}
                          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 whitespace-nowrap"
                        >
                          Proses Kembali
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Quick Fleet + Offline Condition Draft Logger */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Available Vehicles */}
          <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Unit Siap Sewa
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("fleet")}
                className="text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
              >
                Kelola armada
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {availableVehicles.slice(0, 4).map((v) => (
                <div
                  key={v.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {v.brand} {v.model}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                      {v.plateNumber} · {v.categoryName} ·{" "}
                      {formatRupiah(v.dailyRate)}/hari
                    </p>
                  </div>
                  {canTransact && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onStartRentalForVehicle(v.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      Sewa
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Offline-Resilient Condition Inspection Notes (Blueprint §5) */}
          {canTransact && (
            <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Catatan Kondisi Kendaraan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tetap dapat dicatat saat offline dan disinkronkan otomatis
                    saat sinyal kembali.
                  </p>
                </div>
                {offlineDrafts.length > 0 && isOnline && (
                  <button
                    type="button"
                    onClick={() => void onSyncDrafts()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-50 text-sky-800 text-xs font-semibold hover:bg-sky-100 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sinkronkan ({offlineDrafts.length})</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitDraft} className="space-y-3">
                <div>
                  <label
                    htmlFor="draft-vehicle"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Pilih Kendaraan
                  </label>
                  <select
                    id="draft-vehicle"
                    value={draftVehicleId}
                    onChange={(e) => setDraftVehicleId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-sky-700"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plateNumber} — {v.brand} {v.model}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="draft-notes"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Catatan Inspeksi Lapangan
                  </label>
                  <textarea
                    id="draft-notes"
                    rows={2}
                    required
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Contoh: Baret halus bumper kanan, tekanan ban normal..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-sky-700"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Camera
                      className="w-4 h-4 text-sky-700"
                      aria-hidden="true"
                    />
                    <span>
                      {draftPhoto
                        ? "Foto terlampir (Ganti)"
                        : "Ambil Foto Kondisi"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoPick}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={savingDraft}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-50"
                  >
                    {savingDraft
                      ? "Menyimpan..."
                      : isOnline
                        ? "Simpan Catatan"
                        : "Simpan Antrean Offline"}
                  </button>
                </div>
              </form>

              {draftMsg && (
                <p className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2">
                  {draftMsg}
                </p>
              )}

              {(offlineDrafts.length > 0 || syncedDrafts.length > 0) && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  {offlineDrafts.map((d) => (
                    <div
                      key={d.id}
                      className="text-xs flex items-start justify-between gap-2 text-amber-800"
                    >
                      <span>
                        <strong className="font-mono-num">
                          {d.plateNumber}
                        </strong>
                        : {d.notes}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 font-semibold">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        Antre
                      </span>
                    </div>
                  ))}
                  {syncedDrafts.slice(0, 2).map((d) => (
                    <div
                      key={d.id}
                      className="text-xs flex items-start justify-between gap-2 text-slate-600"
                    >
                      <span className="truncate">
                        <strong className="font-mono-num">
                          {d.plateNumber}
                        </strong>
                        : {d.notes}
                      </span>
                      <span className="text-emerald-700 font-semibold shrink-0">
                        Tersinkron
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
