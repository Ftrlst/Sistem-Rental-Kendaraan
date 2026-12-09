import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Printer,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import type { ProblemDetails, StaffUser } from "../domain/types";
import {
  api,
  ApiProblemError,
  type EnrichedRental,
  type EnrichedRenter,
  type EnrichedVehicle,
  type QuoteResponse,
  type ReturnPreviewResponse,
} from "../api/client";
import {
  formatDateTimeWIB,
  formatOverdueDuration,
  formatRupiah,
} from "../utils/format";
import { REQUIRED_CLASSES } from "../domain/licensePolicy";
import {
  LicenseStatusLabel,
  RentalStatusLabel,
} from "../components/StatusText";
import { VehicleIllustration } from "../components/VehicleIcon";

function pickCompatibleVehicleId(
  renter: EnrichedRenter | undefined,
  vehicles: EnrichedVehicle[],
): string {
  const available = vehicles.filter((v) => v.status === "AVAILABLE");
  const licenseClass =
    renter?.latestLicense?.verificationStatus === "VERIFIED"
      ? renter.latestLicense.licenseClass
      : undefined;
  if (licenseClass) {
    const compatible = available.find((v) =>
      REQUIRED_CLASSES[v.categoryCode].includes(licenseClass),
    );
    if (compatible) return compatible.id;
  }
  return available[0]?.id ?? vehicles[0]?.id ?? "";
}

interface RentalsViewProps {
  user: StaffUser;
  rentals: EnrichedRental[];
  vehicles: EnrichedVehicle[];
  renters: EnrichedRenter[];
  globalQuery: string;
  isOnline: boolean;
  initialMode: "list" | "new";
  preselectedVehicleId: string | null;
  preselectedRenterId: string | null;
  returnModalRental: EnrichedRental | null;
  onCloseReturnModal: () => void;
  onOpenReturnModal: (rental: EnrichedRental) => void;
  onRefresh: () => Promise<void>;
  onJumpToRegisterRenter: (nik?: string) => void;
  onJumpToVerifyRenter: (renterId: string) => void;
  onClearPreselects: () => void;
}

export const RentalsView: React.FC<RentalsViewProps> = ({
  user,
  rentals,
  vehicles,
  renters,
  globalQuery,
  isOnline,
  initialMode,
  preselectedVehicleId,
  preselectedRenterId,
  returnModalRental,
  onCloseReturnModal,
  onOpenReturnModal,
  onRefresh,
  onJumpToRegisterRenter,
  onJumpToVerifyRenter,
  onClearPreselects,
}) => {
  const canTransact = user.role === "ADMIN" || user.role === "CASHIER";
  const nowMs = Date.now();

  const defaultRenter =
    (preselectedRenterId
      ? renters.find((r) => r.id === preselectedRenterId)
      : undefined) ??
    renters.find((r) => r.latestLicense?.verificationStatus === "VERIFIED") ??
    renters[0];

  const [subView, setSubView] = useState<"list" | "new">(initialMode);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "COMPLETED"
  >("ALL");

  // New Rental form state
  const [selectedRenterId, setSelectedRenterId] = useState(
    defaultRenter?.id ?? "",
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    preselectedVehicleId ?? pickCompatibleVehicleId(defaultRenter, vehicles),
  );
  const [days, setDays] = useState(2);
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "QRIS" | "TRANSFER"
  >("QRIS");
  const [conditionNotes, setConditionNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );

  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteProblem, setQuoteProblem] = useState<ProblemDetails | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<EnrichedRental | null>(
    null,
  );

  // Return modal state
  const [returnPreview, setReturnPreview] =
    useState<ReturnPreviewResponse | null>(null);
  const [returnOdometer, setReturnOdometer] = useState<number | "">("");
  const [returnPayMethod, setReturnPayMethod] = useState<
    "CASH" | "QRIS" | "TRANSFER"
  >("CASH");
  const [returnNotes, setReturnNotes] = useState("");
  const [returnOffsetHours, setReturnOffsetHours] = useState<number>(0);
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnProblem, setReturnProblem] = useState<ProblemDetails | null>(
    null,
  );
  const [completedReceipt, setCompletedReceipt] =
    useState<EnrichedRental | null>(null);

  useEffect(() => {
    setSubView(initialMode);
    if (initialMode === "new" && !preselectedVehicleId) {
      const targetRenter =
        renters.find(
          (r) => r.id === (preselectedRenterId ?? selectedRenterId),
        ) ?? defaultRenter;
      if (targetRenter) {
        const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);
        const licenseClass =
          targetRenter.latestLicense?.verificationStatus === "VERIFIED"
            ? targetRenter.latestLicense.licenseClass
            : undefined;
        const alreadyCompatible =
          currentVehicle &&
          currentVehicle.status === "AVAILABLE" &&
          licenseClass &&
          REQUIRED_CLASSES[currentVehicle.categoryCode].includes(licenseClass);
        if (!alreadyCompatible) {
          setSelectedVehicleId(pickCompatibleVehicleId(targetRenter, vehicles));
        }
      }
    }
  }, [initialMode]);

  useEffect(() => {
    if (preselectedVehicleId) {
      setSelectedVehicleId(preselectedVehicleId);
      setSubView("new");
      onClearPreselects();
    }
  }, [preselectedVehicleId]);

  useEffect(() => {
    if (preselectedRenterId) {
      setSelectedRenterId(preselectedRenterId);
      const targetRenter = renters.find((r) => r.id === preselectedRenterId);
      if (!preselectedVehicleId) {
        setSelectedVehicleId(pickCompatibleVehicleId(targetRenter, vehicles));
      }
      setSubView("new");
      onClearPreselects();
    }
  }, [preselectedRenterId]);

  // Live server quote calculation whenever renter/vehicle/days change in 'new' view
  useEffect(() => {
    if (
      subView !== "new" ||
      !selectedRenterId ||
      !selectedVehicleId ||
      !isOnline
    )
      return;
    let active = true;
    setQuoteLoading(true);
    setQuoteProblem(null);

    api
      .quoteRental({
        renterId: selectedRenterId,
        vehicleId: selectedVehicleId,
        days,
      })
      .then((res) => {
        if (!active) return;
        setQuote(res);
        setQuoteProblem(null);
      })
      .catch((err) => {
        if (!active) return;
        setQuote(null);
        if (err instanceof ApiProblemError) {
          setQuoteProblem(err.problem);
        } else {
          setQuoteProblem({
            type: "error",
            title: "NETWORK_ERROR",
            status: 500,
            detail: "Gagal menghitung pratinjau biaya dari server.",
          });
        }
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [subView, selectedRenterId, selectedVehicleId, days, isOnline]);

  // Load return preview whenever returnModalRental opens or offset changes
  useEffect(() => {
    if (!returnModalRental) {
      setReturnPreview(null);
      setReturnProblem(null);
      setReturnOffsetHours(0);
      return;
    }
    let active = true;
    const simulatedAt =
      returnOffsetHours > 0
        ? new Date(Date.now() + returnOffsetHours * 3_600_000).toISOString()
        : undefined;
    setReturnOdometer((returnModalRental.vehicle?.odometerKm ?? 0) + 85);
    setReturnProblem(null);

    api
      .getReturnPreview(returnModalRental.id, simulatedAt)
      .then((res) => {
        if (active) setReturnPreview(res);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiProblemError) setReturnProblem(err.problem);
      });

    return () => {
      active = false;
    };
  }, [returnModalRental, returnOffsetHours]);

  const selectedRenter = renters.find((r) => r.id === selectedRenterId) ?? null;
  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ?? null;

  const alternativeVehicles = useMemo(() => {
    if (!selectedVehicle) return [];
    return vehicles.filter(
      (v) =>
        v.status === "AVAILABLE" &&
        v.categoryCode === selectedVehicle.categoryCode,
    );
  }, [vehicles, selectedVehicle]);

  const filteredRentals = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return rentals.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (
        q &&
        !r.rentalCode.toLowerCase().includes(q) &&
        !(r.vehicle?.plateNumber.toLowerCase().includes(q) ?? false) &&
        !(r.renter?.fullName.toLowerCase().includes(q) ?? false) &&
        !(r.renter?.nik.includes(q) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [rentals, statusFilter, globalQuery]);

  const handleSubmitRental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRenterId || !selectedVehicleId || !isOnline) return;
    setSubmitBusy(true);
    setQuoteProblem(null);
    try {
      const created = await api.createRental(
        {
          renterId: selectedRenterId,
          vehicleId: selectedVehicleId,
          days,
          paymentMethod,
          conditionNotes: conditionNotes || undefined,
        },
        idempotencyKey,
      );
      setIdempotencyKey(crypto.randomUUID());
      setCreatedReceipt(created);
      setConditionNotes("");
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setQuoteProblem(err.problem);
      } else {
        setQuoteProblem({
          type: "error",
          title: "INTERNAL_ERROR",
          status: 500,
          detail: "Gagal membuat transaksi penyewaan.",
        });
      }
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalRental || !isOnline) return;
    setReturnBusy(true);
    setReturnProblem(null);
    try {
      const simulatedAt =
        returnOffsetHours > 0
          ? new Date(Date.now() + returnOffsetHours * 3_600_000).toISOString()
          : undefined;
      const done = await api.returnRental(returnModalRental.id, {
        odometerKm: returnOdometer === "" ? undefined : Number(returnOdometer),
        returnedAt: simulatedAt,
        paymentMethod: returnPayMethod,
        conditionNotes: returnNotes || undefined,
      });
      await onRefresh();
      onCloseReturnModal();
      setCompletedReceipt(done);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setReturnProblem(err.problem);
      }
    } finally {
      setReturnBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === "list"}
            onClick={() => setSubView("list")}
            className={`min-h-[38px] px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === "list"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Daftar Transaksi ({rentals.length})
          </button>
          {canTransact && (
            <button
              type="button"
              role="tab"
              aria-selected={subView === "new"}
              onClick={() => setSubView("new")}
              className={`min-h-[38px] px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                subView === "new"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Form Sewa Baru
            </button>
          )}
        </div>

        {subView === "list" && (
          <div
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start"
            role="group"
            aria-label="Filter status transaksi"
          >
            {(
              [
                { key: "ALL", label: "Semua" },
                { key: "ACTIVE", label: "Berjalan" },
                { key: "COMPLETED", label: "Selesai" },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  statusFilter === s.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Subview 1: Transactions List */}
      {subView === "list" && (
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden divide-y divide-slate-100">
          {filteredRentals.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada transaksi ditemukan
              </p>
              <p className="text-xs text-slate-500">
                Ubah filter atau buat penyewaan baru dari tab Form Sewa Baru.
              </p>
            </div>
          ) : (
            filteredRentals.map((r) => {
              const isOverdue =
                r.status === "ACTIVE" && Date.parse(r.dueAt) < nowMs;
              return (
                <div
                  key={r.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {r.vehicle && (
                      <VehicleIllustration
                        category={r.vehicle.categoryCode}
                        className="w-11 h-11 shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono-num text-xs font-bold text-slate-900">
                          {r.rentalCode}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {r.vehicle?.brand} {r.vehicle?.model}
                        </span>
                        <span className="font-mono-num text-xs text-slate-600">
                          ({r.vehicle?.plateNumber})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span>{r.renter?.fullName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {r.daysPlanned} hari
                        </span>
                        {r.isMemberSnapshot && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-700 font-semibold">
                              Diskon Member 10%
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>Jatuh tempo: {formatDateTimeWIB(r.dueAt)}</span>
                        {r.returnedAt && (
                          <span>
                            Kembali: {formatDateTimeWIB(r.returnedAt)}
                          </span>
                        )}
                      </div>

                      <div className="pt-0.5">
                        <RentalStatusLabel
                          status={r.status}
                          isOverdue={isOverdue}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                    <div className="text-left lg:text-right font-mono-num">
                      <p className="text-sm font-bold text-slate-900">
                        {formatRupiah(r.totalAmount)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Sewa {formatRupiah(r.rentalTotal)}
                        {r.fineAmount > 0
                          ? ` + Denda ${formatRupiah(r.fineAmount)}`
                          : ""}
                      </p>
                    </div>

                    {canTransact && r.status === "ACTIVE" && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onOpenReturnModal(r)}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 whitespace-nowrap"
                      >
                        Kembalikan
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Subview 2: New Rental Form + Server Quote Preview */}
      {subView === "new" && canTransact && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitRental}
            className="lg:col-span-7 bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Form Penyewaan Baru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Validasi SIM, status armada, dan perhitungan tarif dijalankan
                otomatis di aplikasi.
              </p>
            </div>

            {/* Renter Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="rent-renter"
                  className="text-xs font-semibold text-slate-700"
                >
                  1. Pilih Penyewa Terdaftar
                </label>
                <button
                  type="button"
                  onClick={() => onJumpToRegisterRenter()}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-800 inline-flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Penyewa Baru</span>
                </button>
              </div>
              <select
                id="rent-renter"
                value={selectedRenterId}
                onChange={(e) => setSelectedRenterId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-sky-700"
              >
                {renters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.renterCode} · {r.fullName} ({r.nik}) —{" "}
                    {r.renterType === "MEMBER" ? "Member 10%" : "Reguler"}
                  </option>
                ))}
              </select>

              {selectedRenter && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  {selectedRenter.latestLicense ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <LicenseStatusLabel
                        status={selectedRenter.latestLicense.verificationStatus}
                      />
                      <span className="font-mono-num text-slate-600">
                        Gol. {selectedRenter.latestLicense.licenseClass} · Exp{" "}
                        {selectedRenter.latestLicense.expiryDate}
                      </span>
                    </div>
                  ) : (
                    <span className="text-amber-700 font-medium">
                      Penyewa belum mengunggah SIM
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onJumpToVerifyRenter(selectedRenter.id)}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    Kelola SIM
                  </button>
                </div>
              )}
            </div>

            {/* Vehicle Selector */}
            <div className="space-y-2">
              <label
                htmlFor="rent-vehicle"
                className="block text-xs font-semibold text-slate-700"
              >
                2. Pilih Kendaraan
              </label>
              <select
                id="rent-vehicle"
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-sky-700"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.status}] {v.plateNumber} — {v.brand} {v.model} (
                    {v.categoryName}) · {formatRupiah(v.dailyRate)}/hari
                  </option>
                ))}
              </select>
            </div>

            {/* Duration & Payment Method */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="rent-days"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  3. Durasi Sewa (Hari)
                </label>
                <input
                  id="rent-days"
                  type="number"
                  min={1}
                  max={90}
                  required
                  value={days}
                  onChange={(e) =>
                    setDays(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:border-sky-700"
                />
              </div>

              <div>
                <label
                  htmlFor="rent-pay"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  4. Metode Pembayaran Sewa
                </label>
                <select
                  id="rent-pay"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(
                      e.target.value as "CASH" | "QRIS" | "TRANSFER",
                    )
                  }
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="QRIS">QRIS</option>
                  <option value="CASH">Tunai (Kasir)</option>
                  <option value="TRANSFER">Transfer Bank</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="rent-cond"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Catatan Kondisi Awal (Opsional)
              </label>
              <input
                id="rent-cond"
                type="text"
                value={conditionNotes}
                onChange={(e) => setConditionNotes(e.target.value)}
                placeholder="BBM penuh, STNK & jas hujan lengkap..."
                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={!isOnline || submitBusy || !quote}
              className="w-full min-h-[48px] rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {!isOnline
                ? "Offline — Transaksi Sewa Dinonaktifkan"
                : submitBusy
                  ? "Memproses Kunci Armada..."
                  : "Konfirmasi & Buat Penyewaan"}
            </button>
          </form>

          {/* Right Panel: Live Server Quote & RFC 7807 Error Recovery */}
          <div className="lg:col-span-5 space-y-4">
            {quoteProblem && (
              <div
                role="alert"
                className="bg-rose-50 border border-rose-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="w-5 h-5 text-rose-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-mono-num font-bold text-rose-800">
                      {quoteProblem.title} (HTTP {quoteProblem.status})
                    </p>
                    <p className="text-sm font-medium text-rose-900">
                      {quoteProblem.detail}
                    </p>
                  </div>
                </div>

                {/* Actionable recovery per Blueprint §10 */}
                {quoteProblem.title === "INVALID_LICENSE" && selectedRenter && (
                  <button
                    type="button"
                    onClick={() => onJumpToVerifyRenter(selectedRenter.id)}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800"
                  >
                    Unggah / Verifikasi SIM Penyewa
                  </button>
                )}

                {quoteProblem.title === "RENTER_NOT_FOUND" && (
                  <button
                    type="button"
                    onClick={() => onJumpToRegisterRenter()}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800"
                  >
                    Daftarkan Penyewa Baru
                  </button>
                )}

                {quoteProblem.title === "VEHICLE_ALREADY_RENTED" &&
                  alternativeVehicles.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-rose-200">
                      <p className="text-xs font-semibold text-rose-900">
                        Alternatif unit serupa yang tersedia:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {alternativeVehicles.slice(0, 3).map((alt) => (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => setSelectedVehicleId(alt.id)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                          >
                            {alt.plateNumber} · {alt.brand} {alt.model}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}

            <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pratinjau Biaya Sewa
                </h3>
                <span className="text-xs font-mono-num text-slate-500">
                  Hitung Otomatis
                </span>
              </div>

              {quoteLoading ? (
                <p className="text-xs text-slate-500 py-4">
                  Menghitung rincian biaya...
                </p>
              ) : quote ? (
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Tarif Harian ({quote.plateNumber})</span>
                    <span className="font-mono-num">
                      {formatRupiah(quote.dailyRate)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Durasi Sewa</span>
                    <span className="font-mono-num">{quote.days} hari</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono-num">
                      {formatRupiah(quote.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sky-700 font-medium">
                    <span>Diskon Member (10%)</span>
                    <span className="font-mono-num">
                      {quote.discountAmount > 0
                        ? `-${formatRupiah(quote.discountAmount)}`
                        : "Rp 0"}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                    <span className="font-semibold text-slate-900">
                      Total Biaya Sewa
                    </span>
                    <span className="font-display text-xl font-bold font-mono-num text-slate-900">
                      {formatRupiah(quote.rentalTotal)}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                    <p className="flex items-center gap-1.5 font-medium text-slate-800">
                      <Clock
                        className="w-3.5 h-3.5 text-sky-700"
                        aria-hidden="true"
                      />
                      <span>Jatuh Tempo: {formatDateTimeWIB(quote.dueAt)}</span>
                    </p>
                    <p className="font-mono-num">
                      Snapshot Denda: {quote.fineMultiplier}× tarif/hari ·
                      Toleransi {quote.graceMinutes} menit
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4">
                  Pilih penyewa dengan SIM terverifikasi dan kendaraan berstatus
                  Tersedia untuk melihat pratinjau biaya.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rental Created Receipt Modal */}
      {createdReceipt && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
        >
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-700">
              <FileCheck2 className="w-6 h-6" aria-hidden="true" />
              <h2
                id="receipt-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Bukti Penyewaan Berhasil Dibuat
              </h2>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Sewa</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {createdReceipt.rentalCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kendaraan</span>
                <span className="font-semibold text-slate-900">
                  {createdReceipt.vehicle?.plateNumber} (
                  {createdReceipt.vehicle?.brand})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Penyewa</span>
                <span className="font-semibold text-slate-900">
                  {createdReceipt.renter?.fullName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Jatuh Tempo</span>
                <span className="font-mono-num text-slate-900">
                  {formatDateTimeWIB(createdReceipt.dueAt)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                <span>Total Dibayar</span>
                <span className="font-mono-num">
                  {formatRupiah(createdReceipt.rentalTotal)}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[42px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Cetak Bukti</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatedReceipt(null);
                  setSubView("list");
                }}
                className="flex-1 min-h-[42px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return Preview & Confirmation Modal */}
      {returnModalRental && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-modal-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono-num text-xs text-slate-500">
                  {returnModalRental.rentalCode}
                </p>
                <h2
                  id="return-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Pengembalian & Hitung Denda
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup modal pengembalian"
                onClick={onCloseReturnModal}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {returnProblem && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                {returnProblem.detail}
              </div>
            )}

            {returnPreview && (
              <form onSubmit={handleConfirmReturn} className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Unit & Penyewa</span>
                    <span className="font-semibold text-slate-900">
                      {returnPreview.plateNumber} · {returnPreview.renterName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Jatuh Tempo</span>
                    <span className="font-mono-num text-slate-900">
                      {formatDateTimeWIB(returnPreview.dueAt)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Keterlambatan</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        returnPreview.lateDays > 0
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {formatOverdueDuration(returnPreview.overdueMinutes)} (
                      {returnPreview.lateDays} hari dihitung)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Biaya Sewa Awal</span>
                    <span className="font-mono-num text-slate-900">
                      {formatRupiah(returnPreview.rentalTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Denda ({returnPreview.fineMultiplierSnapshot}× · toleransi{" "}
                      {returnPreview.graceMinutesSnapshot} mnt)
                    </span>
                    <span className="font-mono-num font-bold text-rose-700">
                      {formatRupiah(returnPreview.fineAmount)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                    <span>Total Akhir</span>
                    <span className="font-mono-num">
                      {formatRupiah(returnPreview.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Optional simulation toggle for testing late fine calculation */}
                <div>
                  <label
                    htmlFor="ret-sim"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Waktu Pengembalian
                  </label>
                  <select
                    id="ret-sim"
                    value={returnOffsetHours}
                    onChange={(e) =>
                      setReturnOffsetHours(Number(e.target.value))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-700"
                  >
                    <option value={0}>Waktu Aktual Saat Ini (WIB)</option>
                    <option value={29}>
                      Simulasi +29 Jam (uji hitung denda keterlambatan)
                    </option>
                    <option value={52}>
                      Simulasi +52 Jam (uji denda 3 hari)
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="ret-odo"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Odometer Kembali (min{" "}
                      {returnPreview.currentOdometerKm.toLocaleString("id-ID")}{" "}
                      km)
                    </label>
                    <input
                      id="ret-odo"
                      type="number"
                      min={returnPreview.currentOdometerKm}
                      required
                      value={returnOdometer}
                      onChange={(e) =>
                        setReturnOdometer(
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ret-pay"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Metode Bayar Denda
                    </label>
                    <select
                      id="ret-pay"
                      value={returnPayMethod}
                      onChange={(e) =>
                        setReturnPayMethod(
                          e.target.value as "CASH" | "QRIS" | "TRANSFER",
                        )
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      <option value="CASH">Tunai (Kasir)</option>
                      <option value="QRIS">QRIS</option>
                      <option value="TRANSFER">Transfer Bank</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ret-notes"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Catatan Kondisi Saat Kembali
                  </label>
                  <input
                    id="ret-notes"
                    type="text"
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder="Kondisi bodi baik, kelengkapan lengkap"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                {returnPreview.fineAmount > 0 && (
                  <p className="flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Diskon member tidak berlaku untuk biaya denda
                      keterlambatan.
                    </span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={returnBusy || !isOnline}
                  className="w-full min-h-[46px] rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-600 disabled:opacity-40"
                >
                  {returnBusy
                    ? "Menyelesaikan Pengembalian..."
                    : "Konfirmasi Pengembalian & Selesaikan"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Completed Return Receipt Modal */}
      {completedReceipt && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-done-title"
        >
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-700">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              <h2
                id="return-done-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Struk Pengembalian Selesai
              </h2>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Sewa</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {completedReceipt.rentalCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Biaya Sewa</span>
                <span className="font-mono-num">
                  {formatRupiah(completedReceipt.rentalTotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Denda ({completedReceipt.lateDays} hari)
                </span>
                <span className="font-mono-num text-rose-700">
                  {formatRupiah(completedReceipt.fineAmount)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                <span>Total Transaksi</span>
                <span className="font-mono-num">
                  {formatRupiah(completedReceipt.totalAmount)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCompletedReceipt(null)}
              className="w-full min-h-[42px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600"
            >
              Tutup Struk
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
