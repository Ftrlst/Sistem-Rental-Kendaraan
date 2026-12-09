import React, { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  SearchCheck,
  X,
} from "lucide-react";
import { api, ApiProblemError } from "../api/client";
import {
  parseSpreadsheetId,
  parseSheetTablesToDatabase,
  serializeDatabaseToSheetTables,
  SHEET_TABS,
  type SheetSyncPayload,
  type SheetTables,
} from "../domain/sheetsMapper";
import {
  getSheetsAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
  inspectSpreadsheet,
  pullTablesFromSpreadsheet,
  pushTablesToSpreadsheet,
  type SpreadsheetMetadata,
} from "../services/googleSheets";

const STORAGE_SHEETS_LINK_KEY = "drivenusa_sheets_link_v1";

interface GoogleSheetsCardProps {
  isOnline: boolean;
  onSynced?: () => Promise<void>;
}

type ConfirmAction =
  | {
      kind: "push";
      spreadsheetId: string;
      metadata: SpreadsheetMetadata;
      tables: SheetTables;
      counts: Record<string, number>;
    }
  | {
      kind: "pull";
      spreadsheetId: string;
      metadata: SpreadsheetMetadata;
      parsed: Partial<SheetSyncPayload>;
      counts: Record<string, number>;
    };

export const GoogleSheetsCard: React.FC<GoogleSheetsCardProps> = ({
  isOnline,
  onSynced,
}) => {
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  const [sheetLinkInput, setSheetLinkInput] = useState(
    () => localStorage.getItem(STORAGE_SHEETS_LINK_KEY) ?? "",
  );
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null,
  );

  useEffect(() => {
    const unsub = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(!getSheetsAccessToken());
      },
    );
    return () => unsub();
  }, []);

  const parsedId = parseSpreadsheetId(sheetLinkInput);

  const handleLinkChange = (value: string) => {
    setSheetLinkInput(value);
    localStorage.setItem(STORAGE_SHEETS_LINK_KEY, value);
    setMetadata(null);
    setErrorMsg(null);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { user } = await googleSignIn();
      setGoogleUser(user);
      setNeedsAuth(false);
      setSuccessMsg(
        `Akun Google (${user.email ?? user.displayName ?? "terhubung"}) siap dipakai untuk sinkronisasi Spreadsheet.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal masuk dengan akun Google.",
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleSignOut();
    setGoogleUser(null);
    setNeedsAuth(true);
    setMetadata(null);
    setSuccessMsg(null);
  };

  const requireTokenAndId = (): {
    token: string;
    spreadsheetId: string;
  } | null => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const token = getSheetsAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setErrorMsg(
        'Silakan klik "Sign in with Google" terlebih dahulu untuk mengaktifkan akses Google Sheets.',
      );
      return null;
    }
    if (!parsedId) {
      setErrorMsg(
        "Link atau ID Google Spreadsheet belum valid. Tempel link lengkap dari address bar browser.",
      );
      return null;
    }
    return { token, spreadsheetId: parsedId };
  };

  const handleInspect = async (): Promise<SpreadsheetMetadata | null> => {
    const authInfo = requireTokenAndId();
    if (!authInfo) return null;
    setBusy(true);
    try {
      const meta = await inspectSpreadsheet(
        authInfo.spreadsheetId,
        authInfo.token,
      );
      setMetadata(meta);
      setSuccessMsg(
        `Spreadsheet "${meta.title}" berhasil dibaca (${meta.sheetTitles.length} tab ditemukan).`,
      );
      return meta;
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal membaca metadata spreadsheet.",
      );
      if (err instanceof Error && err.message.includes("kedaluwarsa")) {
        setNeedsAuth(true);
      }
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handlePreparePush = async () => {
    const authInfo = requireTokenAndId();
    if (!authInfo) return;
    setBusy(true);
    try {
      const meta =
        metadata?.spreadsheetId === authInfo.spreadsheetId
          ? metadata
          : await inspectSpreadsheet(authInfo.spreadsheetId, authInfo.token);
      setMetadata(meta);

      const exportData = await api.getSheetsDbExport();
      const tables = serializeDatabaseToSheetTables(exportData);
      setConfirmAction({
        kind: "push",
        spreadsheetId: authInfo.spreadsheetId,
        metadata: meta,
        tables,
        counts: {
          Kendaraan: exportData.vehicles.length,
          Penyewa: exportData.renters.length,
          SIM: exportData.licenses.length,
          Penyewaan: exportData.rentals.length,
          Kategori: exportData.categories.length,
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : err instanceof Error
            ? err.message
            : "Gagal menyiapkan data untuk dikirim ke Spreadsheet.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePreparePull = async () => {
    const authInfo = requireTokenAndId();
    if (!authInfo) return;
    setBusy(true);
    try {
      const meta =
        metadata?.spreadsheetId === authInfo.spreadsheetId
          ? metadata
          : await inspectSpreadsheet(authInfo.spreadsheetId, authInfo.token);
      setMetadata(meta);

      const rawTables = await pullTablesFromSpreadsheet(
        authInfo.spreadsheetId,
        meta.sheetTitles,
        authInfo.token,
      );
      const parsed = parseSheetTablesToDatabase(rawTables);
      const counts = {
        Kendaraan: parsed.vehicles?.length ?? 0,
        Penyewa: parsed.renters?.length ?? 0,
        SIM: parsed.licenses?.length ?? 0,
        Penyewaan: parsed.rentals?.length ?? 0,
        Kategori: parsed.categories?.length ?? 0,
      };
      if (Object.values(counts).every((n) => n === 0)) {
        throw new Error(
          'Tab Spreadsheet belum berisi baris data DriveNusa. Gunakan "Kirim ke Spreadsheet" terlebih dahulu untuk mengisi header & data awal.',
        );
      }

      setConfirmAction({
        kind: "pull",
        spreadsheetId: authInfo.spreadsheetId,
        metadata: meta,
        parsed,
        counts,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membaca isi Spreadsheet.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteConfirmed = async () => {
    if (!confirmAction) return;
    const token = getSheetsAccessToken();
    if (!token) {
      setConfirmAction(null);
      setNeedsAuth(true);
      setErrorMsg(
        "Sesi Google Sheets berakhir. Silakan Sign in with Google ulang.",
      );
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (confirmAction.kind === "push") {
        const res = await pushTablesToSpreadsheet(
          confirmAction.spreadsheetId,
          confirmAction.tables,
          confirmAction.metadata.sheetTitles,
          token,
        );
        const refreshedMeta = await inspectSpreadsheet(
          confirmAction.spreadsheetId,
          token,
        );
        setMetadata(refreshedMeta);
        setSuccessMsg(
          `Berhasil menulis ${res.writtenRows} baris ke "${refreshedMeta.title}"${
            res.createdTabs.length > 0
              ? ` (tab baru dibuat: ${res.createdTabs.join(", ")})`
              : ""
          }.`,
        );
      } else {
        const res = await api.importSheetsDb({
          spreadsheetId: confirmAction.spreadsheetId,
          ...confirmAction.parsed,
        });
        await onSynced?.();
        setSuccessMsg(
          `Database DriveNusa diperbarui dari "${confirmAction.metadata.title}" (${res.counts.vehicles} kendaraan, ${res.counts.renters} penyewa, ${res.counts.rentals} transaksi).`,
        );
      }
      setConfirmAction(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiProblemError
          ? err.problem.detail
          : err instanceof Error
            ? err.message
            : "Sinkronisasi Google Sheets gagal.",
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet
              className="w-4 h-4 text-emerald-700"
              aria-hidden="true"
            />
            <span>Database Google Spreadsheet</span>
          </h2>
          <p className="text-xs text-slate-500">
            Hubungkan link Google Spreadsheet Anda untuk menyimpan dan memuat
            tabel{" "}
            <span className="font-mono-num text-slate-700">
              {SHEET_TABS.join(", ")}
            </span>{" "}
            secara langsung.
          </p>
        </div>

        {/* Official Google Sign-In / Connected State */}
        <div className="shrink-0">
          {needsAuth ? (
            <button
              type="button"
              disabled={!isOnline || signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: "block" }}
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {signingIn ? "Menghubungkan..." : "Sign in with Google"}
                </span>
                <span style={{ display: "none" }}>Sign in with Google</span>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-emerald-900 truncate max-w-[200px]">
                  {googleUser?.email ?? "Google Sheets Terhubung"}
                </p>
                <p className="text-[11px] text-emerald-700">
                  Sesi Google aktif
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                aria-label="Putuskan koneksi Google"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-emerald-800 hover:bg-emerald-100"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
        >
          <AlertTriangle
            className="w-4 h-4 text-rose-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2"
        >
          <CheckCircle2
            className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Spreadsheet Link Input */}
      <div className="space-y-2">
        <label
          htmlFor="sheets-url-input"
          className="block text-xs font-semibold text-slate-700"
        >
          Link atau ID Google Spreadsheet
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="sheets-url-input"
            type="text"
            value={sheetLinkInput}
            onChange={(e) => handleLinkChange(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/1ABC...xyz/edit"
            className="flex-1 h-11 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono-num text-slate-900 focus:outline-none focus:border-sky-700"
          />
          <button
            type="button"
            disabled={busy || !isOnline || !parsedId}
            onClick={() => void handleInspect()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <SearchCheck className="w-4 h-4" aria-hidden="true" />
            <span>Periksa Spreadsheet</span>
          </button>
        </div>
        {sheetLinkInput.trim() !== "" && (
          <p className="text-[11px] font-mono-num text-slate-500">
            {parsedId ? (
              <>ID terdeteksi: {parsedId}</>
            ) : (
              <span className="text-rose-700">
                Format link tidak dikenali sebagai URL Google Spreadsheet.
              </span>
            )}
          </p>
        )}
      </div>

      {/* Discovered Metadata Preview */}
      {metadata && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              {metadata.title}
            </span>
            <a
              href={`https://docs.google.com/spreadsheets/d/${metadata.spreadsheetId}/edit`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline"
            >
              <span>Buka Spreadsheet</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
          <p className="text-slate-600">
            Tab ada:{" "}
            <span className="font-mono-num text-slate-800">
              {metadata.sheetTitles.join(", ")}
            </span>
          </p>
          {metadata.missingTabs.length > 0 ? (
            <p className="text-amber-800">
              Tab DriveNusa yang belum ada (otomatis dibuat saat Push):{" "}
              <span className="font-mono-num font-semibold">
                {metadata.missingTabs.join(", ")}
              </span>
            </p>
          ) : (
            <p className="text-emerald-700 font-medium">
              Semua 5 tab database DriveNusa tersedia di spreadsheet ini.
            </p>
          )}
        </div>
      )}

      {/* Sync Actions */}
      <div className="flex flex-col sm:flex-row gap-3 pt-1">
        <button
          type="button"
          disabled={busy || !isOnline || !parsedId}
          onClick={() => void handlePreparePush()}
          className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-40"
        >
          <ArrowUpFromLine className="w-4 h-4" aria-hidden="true" />
          <span>Kirim Data ke Spreadsheet (Push)</span>
        </button>

        <button
          type="button"
          disabled={busy || !isOnline || !parsedId}
          onClick={() => void handlePreparePull()}
          className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
        >
          <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
          <span>Tarik Data dari Spreadsheet (Pull)</span>
        </button>
      </div>

      {/* Explicit Confirmation Modal (Mandatory per Workspace Integration policy) */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-sky-600/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
        >
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className="w-5 h-5 text-amber-600 shrink-0"
                  aria-hidden="true"
                />
                <h3
                  id="sheets-confirm-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  {confirmAction.kind === "push"
                    ? "Konfirmasi Tulis ke Google Spreadsheet"
                    : "Konfirmasi Impor dari Google Spreadsheet"}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog konfirmasi"
                onClick={() => setConfirmAction(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmAction.kind === "push" ? (
                <>
                  Tindakan ini akan membersihkan dan menulis ulang tab database
                  pada spreadsheet{" "}
                  <strong className="text-slate-900">
                    "{confirmAction.metadata.title}"
                  </strong>{" "}
                  dengan data DriveNusa saat ini:
                </>
              ) : (
                <>
                  Tindakan ini akan mengganti data operasional di server
                  DriveNusa dengan baris yang dibaca dari spreadsheet{" "}
                  <strong className="text-slate-900">
                    "{confirmAction.metadata.title}"
                  </strong>
                  :
                </>
              )}
            </p>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              {Object.entries(confirmAction.counts).map(([tab, count]) => (
                <div key={tab} className="flex justify-between">
                  <span className="text-slate-600">Tab {tab}</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {count} baris
                  </span>
                </div>
              ))}
              {confirmAction.kind === "push" &&
                confirmAction.metadata.missingTabs.length > 0 && (
                  <p className="pt-2 border-t border-slate-200 text-amber-800">
                    Tab baru yang akan dibuat:{" "}
                    <span className="font-mono-num font-semibold">
                      {confirmAction.metadata.missingTabs.join(", ")}
                    </span>
                  </p>
                )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
                className="flex-1 min-h-[42px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExecuteConfirmed()}
                className="flex-1 min-h-[42px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40"
              >
                {busy
                  ? "Menyinkronkan..."
                  : confirmAction.kind === "push"
                    ? "Ya, Tulis ke Spreadsheet"
                    : "Ya, Impor ke DriveNusa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
