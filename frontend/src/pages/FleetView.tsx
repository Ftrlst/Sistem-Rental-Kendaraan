import React, { useMemo, useState } from "react";
import { AlertCircle, Edit3, Plus, X } from "lucide-react";
import type { CategoryCode, StaffUser, VehicleStatus } from "../domain/types";
import { api, ApiProblemError, type EnrichedVehicle } from "../api/client";
import { formatRupiah } from "../utils/format";
import { VehicleIllustration } from "../components/VehicleIcon";
import { VehicleStatusLabel } from "../components/StatusText";

interface FleetViewProps {
  user: StaffUser;
  vehicles: EnrichedVehicle[];
  globalQuery: string;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onStartRentalForVehicle: (vehicleId: string) => void;
}

export const FleetView: React.FC<FleetViewProps> = ({
  user,
  vehicles,
  globalQuery,
  isOnline,
  onRefresh,
  onStartRentalForVehicle,
}) => {
  const isAdmin = user.role === "ADMIN";
  const canTransact = user.role === "ADMIN" || user.role === "CASHIER";

  const [categoryFilter, setCategoryFilter] = useState<"ALL" | CategoryCode>(
    "ALL",
  );
  const [statusFilter, setStatusFilter] = useState<"ALL" | VehicleStatus>(
    "ALL",
  );
  const [selectedVehicle, setSelectedVehicle] =
    useState<EnrichedVehicle | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Vehicle form
  const [plateNumber, setPlateNumber] = useState("");
  const [categoryCode, setCategoryCode] = useState<CategoryCode>("MOBIL");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState(2025);
  const [dailyRate, setDailyRate] = useState(300_000);
  const [odometerKm, setOdometerKm] = useState(0);
  const [seatCapacity, setSeatCapacity] = useState(7);
  const [notes, setNotes] = useState("");

  // Edit Rate/Odometer state
  const [editRate, setEditRate] = useState<number>(0);
  const [editOdo, setEditOdo] = useState<number>(0);
  const [editNotes, setEditNotes] = useState<string>("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (categoryFilter !== "ALL" && v.categoryCode !== categoryFilter)
        return false;
      if (statusFilter !== "ALL" && v.status !== statusFilter) return false;
      if (
        q &&
        !v.plateNumber.toLowerCase().includes(q) &&
        !v.brand.toLowerCase().includes(q) &&
        !v.model.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [vehicles, categoryFilter, statusFilter, globalQuery]);

  const openDetail = (v: EnrichedVehicle) => {
    setSelectedVehicle(v);
    setEditRate(v.dailyRate);
    setEditOdo(v.odometerKm);
    setEditNotes(v.notes ?? "");
    setActionError(null);
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy(true);
    setActionError(null);
    try {
      await api.createVehicle({
        plateNumber,
        categoryCode,
        brand,
        model,
        year,
        dailyRate,
        odometerKm,
        seatCapacity: categoryCode === "MOTOR" ? undefined : seatCapacity,
        notes: notes || undefined,
      });
      await onRefresh();
      setShowAddModal(false);
      setPlateNumber("");
      setBrand("");
      setModel("");
      setNotes("");
    } catch (err) {
      setActionError(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal menambahkan kendaraan.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await api.updateVehicle(selectedVehicle.id, {
        dailyRate: editRate,
        odometerKm: editOdo,
        notes: editNotes,
      });
      await onRefresh();
      setSelectedVehicle(updated);
    } catch (err) {
      setActionError(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal memperbarui data kendaraan.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleStatusChange = async (status: VehicleStatus) => {
    if (!selectedVehicle) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await api.changeVehicleStatus(selectedVehicle.id, status);
      await onRefresh();
      setSelectedVehicle(updated);
    } catch (err) {
      setActionError(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal mengubah status kendaraan.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
            role="group"
            aria-label="Filter kategori armada"
          >
            {(["ALL", "MOTOR", "MOBIL", "BUS"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {cat === "ALL"
                  ? "Semua Jenis"
                  : cat === "MOTOR"
                    ? "Motor"
                    : cat === "MOBIL"
                      ? "Mobil"
                      : "Bus"}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
            role="group"
            aria-label="Filter status armada"
          >
            {(
              [
                { key: "ALL", label: "Semua Status" },
                { key: "AVAILABLE", label: "Tersedia" },
                { key: "RENTED", label: "Disewa" },
                { key: "MAINTENANCE", label: "Perawatan" },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === s.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => {
              setActionError(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 whitespace-nowrap self-start md:self-auto"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Kendaraan</span>
          </button>
        )}
      </div>

      {/* Fleet Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            Tidak ada armada yang cocok
          </p>
          <p className="text-xs text-slate-500">
            Ubah filter kategori, status, atau kata kunci pencarian plat nomor.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((v) => (
            <article
              key={v.id}
              className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <VehicleIllustration
                      category={v.categoryCode}
                      className="w-11 h-11 shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 truncate">
                        {v.brand} {v.model}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                        {v.plateNumber} · {v.categoryName} · {v.year}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                  <VehicleStatusLabel status={v.status} />
                  <span className="font-mono-num">
                    {v.odometerKm.toLocaleString("id-ID")} km
                    {v.seatCapacity ? ` · ${v.seatCapacity} kursi` : ""}
                    {v.includesDriver ? " · +Sopir" : ""}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div>
                  <p className="font-mono-num text-base font-bold text-slate-900">
                    {formatRupiah(v.dailyRate)}
                    <span className="text-xs font-normal text-slate-500">
                      {" "}
                      /hari
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-num">
                    Denda {v.fineMultiplier}× · Tol. {v.graceMinutes} mnt
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDetail(v)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Detail
                  </button>
                  {canTransact && v.status === "AVAILABLE" && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onStartRentalForVehicle(v.id)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-40"
                    >
                      Sewa
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Vehicle Detail Drawer / Modal */}
      {selectedVehicle && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-detail-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <VehicleIllustration
                  category={selectedVehicle.categoryCode}
                  className="w-12 h-12"
                />
                <div>
                  <h2
                    id="vehicle-detail-title"
                    className="font-display text-lg font-bold text-slate-900"
                  >
                    {selectedVehicle.brand} {selectedVehicle.model}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono-num">
                    {selectedVehicle.plateNumber} ·{" "}
                    {selectedVehicle.categoryName} · {selectedVehicle.year}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup detail kendaraan"
                onClick={() => setSelectedVehicle(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{actionError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Status Saat Ini</p>
                <div className="mt-1">
                  <VehicleStatusLabel status={selectedVehicle.status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Kebijakan Denda</p>
                <p className="mt-1 font-mono-num font-semibold text-slate-900">
                  {selectedVehicle.fineMultiplier}× tarif ·{" "}
                  {selectedVehicle.graceMinutes} mnt
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Tarif Harian</p>
                <p className="mt-1 font-mono-num font-semibold text-slate-900">
                  {formatRupiah(selectedVehicle.dailyRate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Odometer</p>
                <p className="mt-1 font-mono-num font-semibold text-slate-900">
                  {selectedVehicle.odometerKm.toLocaleString("id-ID")} km
                </p>
              </div>
            </div>

            {selectedVehicle.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3.5 py-2.5 border border-slate-200">
                {selectedVehicle.notes}
              </p>
            )}

            {isAdmin && (
              <div className="space-y-4 pt-3 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-sky-700" aria-hidden="true" />
                  <span>Kelola Armada (Admin)</span>
                </h3>

                {selectedVehicle.status === "RENTED" ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Kendaraan sedang disewa. Perubahan tarif atau status
                    dinonaktifkan hingga pengembalian selesai.
                  </p>
                ) : (
                  <>
                    <form onSubmit={handleSaveEdit} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="edit-rate"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Tarif Harian (Rp)
                          </label>
                          <input
                            id="edit-rate"
                            type="number"
                            min={1000}
                            step={1000}
                            value={editRate}
                            onChange={(e) =>
                              setEditRate(Number(e.target.value))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="edit-odo"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Odometer (km)
                          </label>
                          <input
                            id="edit-odo"
                            type="number"
                            min={0}
                            value={editOdo}
                            onChange={(e) => setEditOdo(Number(e.target.value))}
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="edit-notes"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Catatan Unit
                        </label>
                        <input
                          id="edit-notes"
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={actionBusy || !isOnline}
                        className="w-full min-h-[42px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40"
                      >
                        {actionBusy
                          ? "Menyimpan..."
                          : "Simpan Perubahan Tarif & Odometer"}
                      </button>
                    </form>

                    <div className="flex flex-wrap gap-2 pt-2">
                      {selectedVehicle.status !== "AVAILABLE" && (
                        <button
                          type="button"
                          disabled={actionBusy || !isOnline}
                          onClick={() => void handleStatusChange("AVAILABLE")}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
                        >
                          Aktifkan (Tersedia)
                        </button>
                      )}
                      {selectedVehicle.status !== "MAINTENANCE" && (
                        <button
                          type="button"
                          disabled={actionBusy || !isOnline}
                          onClick={() => void handleStatusChange("MAINTENANCE")}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100"
                        >
                          Tandai Perawatan
                        </button>
                      )}
                      {selectedVehicle.status !== "INACTIVE" && (
                        <button
                          type="button"
                          disabled={actionBusy || !isOnline}
                          onClick={() => void handleStatusChange("INACTIVE")}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                        >
                          Nonaktifkan
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Vehicle Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-vehicle-title"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-200 max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2
                id="add-vehicle-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Tambah Armada Baru
              </h2>
              <button
                type="button"
                aria-label="Tutup form tambah kendaraan"
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                {actionError}
              </div>
            )}

            <form onSubmit={handleCreateVehicle} className="space-y-3.5">
              <div>
                <label
                  htmlFor="new-plat"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nomor Plat
                </label>
                <input
                  id="new-plat"
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="AB 2026 DN"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num uppercase"
                />
              </div>

              <div>
                <label
                  htmlFor="new-cat"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Jenis Kendaraan
                </label>
                <select
                  id="new-cat"
                  value={categoryCode}
                  onChange={(e) => {
                    const next = e.target.value as CategoryCode;
                    setCategoryCode(next);
                    if (next === "MOTOR") setDailyRate(80_000);
                    if (next === "MOBIL") {
                      setDailyRate(300_000);
                      setSeatCapacity(7);
                    }
                    if (next === "BUS") {
                      setDailyRate(1_200_000);
                      setSeatCapacity(45);
                    }
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="MOTOR">Motor (SIM C)</option>
                  <option value="MOBIL">Mobil (SIM A / B1 / B2)</option>
                  <option value="BUS">Bus (SIM B1 / B2)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-brand"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Merek
                  </label>
                  <input
                    id="new-brand"
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Toyota"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-model"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Model
                  </label>
                  <input
                    id="new-model"
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Veloz"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-rate"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Tarif / Hari (Rp)
                  </label>
                  <input
                    id="new-rate"
                    type="number"
                    min={1000}
                    step={1000}
                    required
                    value={dailyRate}
                    onChange={(e) => setDailyRate(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-year"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Tahun
                  </label>
                  <input
                    id="new-year"
                    type="number"
                    min={2000}
                    max={2030}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="new-odo"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Odometer (km)
                  </label>
                  <input
                    id="new-odo"
                    type="number"
                    min={0}
                    value={odometerKm}
                    onChange={(e) => setOdometerKm(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>
                {categoryCode !== "MOTOR" && (
                  <div>
                    <label
                      htmlFor="new-seats"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Kapasitas Kursi
                    </label>
                    <input
                      id="new-seats"
                      type="number"
                      min={2}
                      max={60}
                      value={seatCapacity}
                      onChange={(e) => setSeatCapacity(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="new-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Catatan (opsional)
                </label>
                <input
                  id="new-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Kondisi atau kelengkapan"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={actionBusy}
                className="w-full min-h-[44px] rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50"
              >
                {actionBusy ? "Menyimpan..." : "Simpan Armada"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
