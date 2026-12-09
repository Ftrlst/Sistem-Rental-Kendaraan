import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  Camera,
  CheckCircle2,
  Plus,
  ShieldAlert,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import type { LicenseClass, StaffUser } from "../domain/types";
import {
  api,
  ApiProblemError,
  type EnrichedRental,
  type EnrichedRenter,
} from "../api/client";
import {
  formatDateOnly,
  formatDateTimeWIB,
  formatRupiah,
} from "../utils/format";
import { compressImageFile } from "../utils/imageCompress";
import {
  LicenseStatusLabel,
  RentalStatusLabel,
} from "../components/StatusText";

interface RentersViewProps {
  user: StaffUser;
  renters: EnrichedRenter[];
  globalQuery: string;
  isOnline: boolean;
  preselectedRenterId?: string | null;
  prefillNik?: string | null;
  onClearPreselect?: () => void;
  onRefresh: () => Promise<void>;
  onStartRentalForRenter: (renterId: string) => void;
}

export const RentersView: React.FC<RentersViewProps> = ({
  user,
  renters,
  globalQuery,
  isOnline,
  preselectedRenterId,
  prefillNik,
  onClearPreselect,
  onRefresh,
  onStartRentalForRenter,
}) => {
  const canTransact = user.role === "ADMIN" || user.role === "CASHIER";

  const [typeFilter, setTypeFilter] = useState<"ALL" | "REGULAR" | "MEMBER">(
    "ALL",
  );
  const [selectedRenterId, setSelectedRenterId] = useState<string | null>(
    preselectedRenterId ?? null,
  );
  const [renterHistory, setRenterHistory] = useState<EnrichedRental[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [showRegisterModal, setShowRegisterModal] = useState(
    Boolean(prefillNik),
  );
  const [regName, setRegName] = useState("");
  const [regNik, setRegNik] = useState(prefillNik ?? "");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regAddress, setRegAddress] = useState("");

  // SIM upload form
  const [simNumber, setSimNumber] = useState("");
  const [simClass, setSimClass] = useState<LicenseClass>("A");
  const [simExpiry, setSimExpiry] = useState("2029-12-31");
  const [simPhoto, setSimPhoto] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (preselectedRenterId) {
      void openDetail(preselectedRenterId);
      onClearPreselect?.();
    }
  }, [preselectedRenterId]);

  React.useEffect(() => {
    if (prefillNik) {
      setRegNik(prefillNik);
      setShowRegisterModal(true);
      onClearPreselect?.();
    }
  }, [prefillNik]);

  const selectedRenter = useMemo(
    () => renters.find((r) => r.id === selectedRenterId) ?? null,
    [renters, selectedRenterId],
  );

  const filtered = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    return renters.filter((r) => {
      if (typeFilter !== "ALL" && r.renterType !== typeFilter) return false;
      if (
        q &&
        !r.fullName.toLowerCase().includes(q) &&
        !r.nik.includes(q) &&
        !r.phone.toLowerCase().includes(q) &&
        !r.renterCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [renters, typeFilter, globalQuery]);

  const openDetail = async (renterId: string) => {
    setSelectedRenterId(renterId);
    setErrorMsg(null);
    setShowRejectInput(false);
    setRejectReason("");
    setSimNumber("");
    setSimPhoto(null);
    setHistoryLoading(true);
    try {
      const res = await api.getRenterRentals(renterId);
      setRenterHistory(res.items);
    } catch {
      setRenterHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await api.createRenter({
        fullName: regName,
        nik: regNik,
        phone: regPhone,
        email: regEmail,
        address: regAddress,
      });
      await onRefresh();
      setShowRegisterModal(false);
      setRegName("");
      setRegNik("");
      setRegPhone("");
      setRegEmail("");
      setRegAddress("");
      await openDetail(created.id);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal mendaftarkan penyewa.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeMember = async () => {
    if (!selectedRenter) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.upgradeMember(selectedRenter.id);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal upgrade member.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSimPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setSimPhoto(compressed);
  };

  const handleUploadSim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRenter) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.uploadLicense(selectedRenter.id, {
        licenseNumber: simNumber,
        licenseClass: simClass,
        expiryDate: simExpiry,
        photoDataUrl: simPhoto,
      });
      await onRefresh();
      setSimNumber("");
      setSimPhoto(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal mengunggah data SIM.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySim = async (licenseId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.verifyLicense(licenseId);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal memverifikasi SIM.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSim = async (licenseId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.rejectLicense(
        licenseId,
        rejectReason || "Data atau foto SIM tidak sesuai fisik",
      );
      await onRefresh();
      setShowRejectInput(false);
      setRejectReason("");
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal menolak SIM.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start"
          role="group"
          aria-label="Filter tipe penyewa"
        >
          {(
            [
              { key: "ALL", label: "Semua Penyewa" },
              { key: "MEMBER", label: "Member (10%)" },
              { key: "REGULAR", label: "Reguler" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                typeFilter === t.key
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {canTransact && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => {
              setErrorMsg(null);
              setShowRegisterModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Daftarkan Penyewa</span>
          </button>
        )}
      </div>

      {/* Renters List */}
      {filtered.length === 0 ? (
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            Penyewa tidak ditemukan
          </p>
          <p className="text-xs text-slate-500">
            Coba kata kunci NIK, telepon, atau nama lain — atau daftarkan
            penyewa baru.
          </p>
          {canTransact && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => setShowRegisterModal(true)}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Daftarkan Penyewa Baru</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden divide-y divide-slate-100">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono-num text-xs font-semibold text-slate-500">
                    {r.renterCode}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    {r.fullName}
                  </h3>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      r.renterType === "MEMBER"
                        ? "text-sky-700"
                        : "text-slate-500"
                    }`}
                  >
                    {r.renterType === "MEMBER"
                      ? `Member ${r.memberNumber}`
                      : "Reguler"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono-num">
                  <span>NIK {r.nik}</span>
                  <span aria-hidden="true">·</span>
                  <span>{r.phone}</span>
                  <span aria-hidden="true">·</span>
                  <span>{r.stats.totalRentals} sewa</span>
                </div>

                <div className="pt-0.5">
                  {r.latestLicense ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <LicenseStatusLabel
                        status={r.latestLicense.verificationStatus}
                      />
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-num text-slate-600">
                        SIM {r.latestLicense.licenseClass} (
                        {r.latestLicense.licenseNumber}) · exp{" "}
                        {r.latestLicense.expiryDate}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                      <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Belum ada data SIM</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void openDetail(r.id)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  Detail & SIM
                </button>
                {canTransact &&
                  r.latestLicense?.verificationStatus === "VERIFIED" && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onStartRentalForRenter(r.id)}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
                    >
                      Buat Sewa
                    </button>
                  )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Renter Detail & SIM Verification Modal/Drawer */}
      {selectedRenter && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="renter-detail-title"
        >
          <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl border border-slate-200 max-h-[92vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono-num text-slate-500">
                  {selectedRenter.renterCode} · NIK {selectedRenter.nik}
                </p>
                <h2
                  id="renter-detail-title"
                  className="font-display text-xl font-bold text-slate-900 mt-0.5"
                >
                  {selectedRenter.fullName}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {selectedRenter.phone}
                  {selectedRenter.email ? ` · ${selectedRenter.email}` : ""}
                  {selectedRenter.address ? ` · ${selectedRenter.address}` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail penyewa"
                onClick={() => setSelectedRenterId(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Membership + Summary Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Keanggotaan</p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {selectedRenter.renterType === "MEMBER"
                    ? "Member (10%)"
                    : "Reguler"}
                </p>
                {selectedRenter.memberNumber && (
                  <p className="text-[11px] font-mono-num text-sky-700">
                    {selectedRenter.memberNumber}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Sewa</p>
                <p className="mt-1 text-sm font-bold font-mono-num text-slate-900">
                  {selectedRenter.stats.totalRentals} kali
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Denda</p>
                <p className="mt-1 text-sm font-bold font-mono-num text-slate-900">
                  {formatRupiah(selectedRenter.stats.totalFines)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Keterlambatan</p>
                <p className="mt-1 text-sm font-bold font-mono-num text-slate-900">
                  {selectedRenter.stats.lateCount} kali
                </p>
              </div>
            </div>

            {canTransact && selectedRenter.renterType === "REGULAR" && (
              <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-sky-200 bg-sky-50/60">
                <div>
                  <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Award
                      className="w-4 h-4 text-sky-700"
                      aria-hidden="true"
                    />
                    <span>Upgrade ke Penyewa Member</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Member otomatis mendapat diskon 10% pada subtotal biaya sewa
                    berikutnya.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || !isOnline}
                  onClick={() => void handleUpgradeMember()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Jadikan Member
                </button>
              </div>
            )}

            {/* SIM Verification Section */}
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                Verifikasi Data & Foto SIM
              </h3>

              {selectedRenter.latestLicense && (
                <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <LicenseStatusLabel
                        status={selectedRenter.latestLicense.verificationStatus}
                      />
                      <p className="mt-1 font-mono-num text-sm font-semibold text-slate-900">
                        No. {selectedRenter.latestLicense.licenseNumber} ·
                        Golongan {selectedRenter.latestLicense.licenseClass}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Berlaku s.d.{" "}
                        {formatDateOnly(
                          selectedRenter.latestLicense.expiryDate,
                        )}
                      </p>
                      {selectedRenter.latestLicense.rejectionReason && (
                        <p className="text-xs text-rose-700 mt-1">
                          Alasan penolakan:{" "}
                          {selectedRenter.latestLicense.rejectionReason}
                        </p>
                      )}
                    </div>

                    {selectedRenter.latestLicense.photoDataUrl && (
                      <img
                        src={selectedRenter.latestLicense.photoDataUrl}
                        alt={`Foto SIM ${selectedRenter.fullName}`}
                        referrerPolicy="no-referrer"
                        className="w-28 h-20 object-cover rounded-lg border border-slate-200"
                      />
                    )}
                  </div>

                  {canTransact &&
                    selectedRenter.latestLicense.verificationStatus !==
                      "VERIFIED" && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={busy || !isOnline}
                          onClick={() =>
                            void handleVerifySim(
                              selectedRenter.latestLicense!.id,
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-40"
                        >
                          <CheckCircle2
                            className="w-4 h-4"
                            aria-hidden="true"
                          />
                          <span>Verifikasi SIM</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || !isOnline}
                          onClick={() => setShowRejectInput((v) => !v)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>Tolak SIM</span>
                        </button>

                        {showRejectInput && (
                          <div className="w-full flex gap-2 mt-2">
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Alasan penolakan SIM..."
                              className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleRejectSim(
                                  selectedRenter.latestLicense!.id,
                                )
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                            >
                              Kirim Tolak
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}

              {canTransact && (
                <form
                  onSubmit={handleUploadSim}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {selectedRenter.latestLicense
                      ? "Perbarui / Unggah SIM Baru"
                      : "Unggah Data SIM Penyewa"}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="sim-num"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Nomor SIM
                      </label>
                      <input
                        id="sim-num"
                        type="text"
                        required
                        value={simNumber}
                        onChange={(e) => setSimNumber(e.target.value)}
                        placeholder="9405347100291"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sim-class"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Golongan SIM
                      </label>
                      <select
                        id="sim-class"
                        value={simClass}
                        onChange={(e) =>
                          setSimClass(e.target.value as LicenseClass)
                        }
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                      >
                        <option value="C">C (Motor)</option>
                        <option value="A">A (Mobil Penumpang)</option>
                        <option value="B1">B1 (Mobil / Bus)</option>
                        <option value="B2">B2 (Bus / Berat)</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="sim-exp"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Kedaluwarsa
                      </label>
                      <input
                        id="sim-exp"
                        type="date"
                        required
                        value={simExpiry}
                        onChange={(e) => setSimExpiry(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Camera
                        className="w-4 h-4 text-sky-700"
                        aria-hidden="true"
                      />
                      <span>
                        {simPhoto
                          ? "Foto SIM terkompresi (Ganti)"
                          : "Foto Fisik SIM (Kamera)"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleSimPhotoPick}
                        className="sr-only"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={busy || !isOnline}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40"
                    >
                      {busy ? "Mengunggah..." : "Simpan Data SIM"}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Renter Rental History */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                Riwayat Penyewaan
              </h3>
              {historyLoading ? (
                <p className="text-xs text-slate-500">Memuat riwayat sewa...</p>
              ) : renterHistory.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Penyewa ini belum memiliki riwayat transaksi.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {renterHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          <span className="font-mono-num">{h.rentalCode}</span>{" "}
                          · {h.vehicle?.brand} {h.vehicle?.model} (
                          {h.vehicle?.plateNumber})
                        </p>
                        <p className="text-slate-500">
                          {formatDateTimeWIB(h.startAt)}
                        </p>
                        <RentalStatusLabel status={h.status} />
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <p className="font-bold text-slate-900">
                          {formatRupiah(h.totalAmount)}
                        </p>
                        {h.fineAmount > 0 && (
                          <p className="text-rose-700">
                            Denda {formatRupiah(h.fineAmount)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Register Renter Modal */}
      {showRegisterModal && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reg-renter-title"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-200 max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2
                id="reg-renter-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Daftarkan Penyewa Baru
              </h2>
              <button
                type="button"
                aria-label="Tutup form pendaftaran penyewa"
                onClick={() => setShowRegisterModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Lengkap (sesuai KTP)
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Andi Saputra"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-nik"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  NIK (16 digit)
                </label>
                <input
                  id="reg-nik"
                  type="text"
                  required
                  pattern="\d{16}"
                  maxLength={16}
                  value={regNik}
                  onChange={(e) => setRegNik(e.target.value.replace(/\D/g, ""))}
                  placeholder="3404011205950001"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="081234567890"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-num"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Email (opsional)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="andi@example.id"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-addr"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Alamat Domisili
                </label>
                <input
                  id="reg-addr"
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="Jl. Solo KM 8, Sleman"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50"
              >
                {busy ? "Mendaftarkan..." : "Simpan Penyewa Baru"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
