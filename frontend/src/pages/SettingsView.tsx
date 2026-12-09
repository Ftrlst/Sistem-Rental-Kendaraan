import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Save,
} from "lucide-react";
import type { AuditLog, CategoryCode, VehicleCategory } from "../domain/types";
import { api, ApiProblemError } from "../api/client";
import { formatDateTimeWIB } from "../utils/format";
import { GoogleSheetsCard } from "../components/GoogleSheetsCard";

export const SettingsView: React.FC<{
  isOnline: boolean;
  onRefresh?: () => Promise<void>;
}> = ({ isOnline, onRefresh }) => {
  const [categories, setCategories] = useState<VehicleCategory[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [githubJsonPreview, setGithubJsonPreview] = useState<string | null>(
    null,
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    const [catRes, logRes] = await Promise.all([
      api.getCategories(),
      api.getAuditLogs(),
    ]);
    setCategories(catRes.items);
    setAuditLogs(logRes.items);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleUpdateCat = async (
    code: CategoryCode,
    fineMultiplier: number,
    graceMinutes: number,
  ) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await api.updateCategory(code, { fineMultiplier, graceMinutes });
      await loadData();
      await onRefresh?.();
      setStatusMsg(`Parameter denda kategori ${code} berhasil diperbarui.`);
    } catch (err) {
      setStatusMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Gagal menyimpan parameter.",
      );
    } finally {
      setBusy(false);
    }
  };

  const applyPreset = async (mode: "blueprint" | "github") => {
    setBusy(true);
    setStatusMsg(null);
    try {
      if (mode === "blueprint") {
        await api.updateCategory("MOTOR", {
          fineMultiplier: 1.5,
          graceMinutes: 60,
        });
        await api.updateCategory("MOBIL", {
          fineMultiplier: 2.0,
          graceMinutes: 180,
        });
        await api.updateCategory("BUS", {
          fineMultiplier: 2.5,
          graceMinutes: 180,
        });
        setStatusMsg(
          "Preset Standar Blueprint DriveNusa (1.5× / 2.0× / 2.5×) diterapkan.",
        );
      } else {
        await api.updateCategory("MOTOR", {
          fineMultiplier: 0.25,
          graceMinutes: 0,
        });
        await api.updateCategory("MOBIL", {
          fineMultiplier: 0.25,
          graceMinutes: 0,
        });
        await api.updateCategory("BUS", {
          fineMultiplier: 0.25,
          graceMinutes: 0,
        });
        setStatusMsg(
          "Preset OOP GitHub Sistem-Rental-Kendaraan (0.25× tarif, toleransi 0 mnt) diterapkan.",
        );
      }
      await loadData();
      await onRefresh?.();
    } finally {
      setBusy(false);
    }
  };

  const handleInspectGitHubSnapshot = async () => {
    const snap = await api.getGitHubSnapshot();
    setGithubJsonPreview(JSON.stringify(snap, null, 2));
  };

  const handleDownloadGitHubSnapshot = async () => {
    const snap = await api.getGitHubSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sistem-rental-kendaraan-sync-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await api.resetDemoData();
      await loadData();
      await onRefresh?.();
      setStatusMsg("Data contoh lokal berhasil dikembalikan ke kondisi awal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900 flex items-center gap-2"
        >
          <CheckCircle2
            className="w-4 h-4 text-sky-700 shrink-0"
            aria-hidden="true"
          />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Google Spreadsheet Database Connector */}
      <GoogleSheetsCard
        isOnline={isOnline}
        onSynced={async () => {
          await loadData();
          await onRefresh?.();
        }}
      />

      {/* Fine Multiplier & Grace Period Config */}
      <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Parameter Denda & Toleransi per Kategori
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Konfigurasi disimpan di penyimpanan lokal dan disalin sebagai
              snapshot ke transaksi baru.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyPreset("blueprint")}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Preset Blueprint
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyPreset("github")}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Preset GitHub OOP (0.25×)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <CategoryPolicyCard
              key={cat.code}
              category={cat}
              busy={busy}
              onSave={handleUpdateCat}
            />
          ))}
        </div>
      </section>

      {/* Snapshot Export & Demo Data Reset */}
      <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>Ekspor Snapshot Data & Reset Demo</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Format DTO siap pakai untuk Kendaraan (Motor/Mobil/Bus), Penyewa
              (Reguler/Member), Penyewaan, dan Laporan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleInspectGitHubSnapshot()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pratinjau JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadGitHubSnapshot()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh Snapshot JSON</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleResetDemo()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 text-xs font-semibold hover:bg-rose-100"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Data Awal</span>
            </button>
          </div>
        </div>

        {githubJsonPreview && (
          <pre className="p-4 rounded-xl bg-sky-600 text-slate-100 text-[11px] font-mono-num overflow-x-auto max-h-72">
            {githubJsonPreview}
          </pre>
        )}
      </section>

      {/* Audit Logs */}
      <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-bold text-slate-900">
            Jejak Audit Operasional Terbaru
          </h2>
        </div>
        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  <span className="font-mono-num text-sky-800">
                    {log.action}
                  </span>{" "}
                  · {log.entity} ({log.entityId})
                </p>
                <p className="text-slate-500 mt-0.5">Oleh {log.actorName}</p>
              </div>
              <span className="font-mono-num text-slate-500 shrink-0">
                {formatDateTimeWIB(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

const CategoryPolicyCard: React.FC<{
  category: VehicleCategory;
  busy: boolean;
  onSave: (
    code: CategoryCode,
    fineMultiplier: number,
    graceMinutes: number,
  ) => Promise<void>;
}> = ({ category, busy, onSave }) => {
  const [mult, setMult] = useState(category.fineMultiplier);
  const [grace, setGrace] = useState(category.graceMinutes);

  useEffect(() => {
    setMult(category.fineMultiplier);
    setGrace(category.graceMinutes);
  }, [category]);

  return (
    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-bold text-slate-900">
          {category.name}
        </h3>
        <span className="text-[11px] font-mono-num text-slate-500">
          SIM: {category.acceptedLicenseClasses.join(", ")}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor={`mult-${category.code}`}
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Multiplier Denda
          </label>
          <input
            id={`mult-${category.code}`}
            type="number"
            step="0.05"
            min="0.1"
            max="10"
            value={mult}
            onChange={(e) => setMult(Number(e.target.value))}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
          />
        </div>
        <div>
          <label
            htmlFor={`grace-${category.code}`}
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Toleransi (menit)
          </label>
          <input
            id={`grace-${category.code}`}
            type="number"
            min="0"
            max="1440"
            value={grace}
            onChange={(e) => setGrace(Number(e.target.value))}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void onSave(category.code, mult, grace)}
        className="w-full min-h-[38px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
      >
        <Save className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Simpan {category.name}</span>
      </button>
    </div>
  );
};
