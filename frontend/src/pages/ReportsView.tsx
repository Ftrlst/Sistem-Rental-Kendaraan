import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import type { CategoryCode } from "../domain/types";
import { api, type EnrichedRental } from "../api/client";
import { formatDateOnly, formatRupiah } from "../utils/format";

type PeriodKey = "all" | "today" | "7d" | "month" | "custom";

function computeRange(period: PeriodKey, customFrom: string, customTo: string) {
  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  ).toISOString();
  if (period === "today") {
    const startToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).toISOString();
    return { from: startToday, to: endOfToday };
  }
  if (period === "7d") {
    const start7d = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    return { from: start7d, to: endOfToday };
  }
  if (period === "month") {
    const startMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
    ).toISOString();
    return { from: startMonth, to: endOfToday };
  }
  if (period === "custom") {
    return {
      from: customFrom ? `${customFrom}T00:00:00.000Z` : undefined,
      to: customTo ? `${customTo}T23:59:59.999Z` : undefined,
    };
  }
  return { from: undefined, to: undefined };
}

export const ReportsView: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [revenueByCategory, setRevenueByCategory] = useState<
    Array<{
      categoryCode: CategoryCode;
      categoryName: string;
      transactionCount: number;
      rentalRevenue: number;
      fineRevenue: number;
      totalRevenue: number;
    }>
  >([]);

  const [finesSummary, setFinesSummary] = useState<{
    totalFines: number;
    totalRevenue: number;
    completedCount: number;
    lateCount: number;
    items: EnrichedRental[];
  }>({
    totalFines: 0,
    totalRevenue: 0,
    completedCount: 0,
    lateCount: 0,
    items: [],
  });

  const [popularVehicles, setPopularVehicles] = useState<
    Array<{
      vehicleId: string;
      plateNumber: string;
      brand: string;
      model: string;
      categoryName: string;
      timesRented: number;
      totalDays: number;
      totalRevenue: number;
    }>
  >([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const { from, to } = computeRange(period, customFrom, customTo);

    Promise.all([
      api.getRevenueByCategory(from, to),
      api.getFinesReport(from, to),
      api.getPopularVehicles(from, to, 10),
    ])
      .then(([rev, fines, pop]) => {
        if (!active) return;
        setRevenueByCategory(rev.items);
        setFinesSummary(fines);
        setPopularVehicles(pop.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, customFrom, customTo]);

  const maxCategoryRevenue = Math.max(
    1,
    ...revenueByCategory.map((c) => c.totalRevenue),
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { from, to } = computeRange(period, customFrom, customTo);
      await api.exportReportsCsv(from, to);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Filters & CSV Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
            role="group"
            aria-label="Filter periode laporan"
          >
            {(
              [
                { key: "all", label: "Semua" },
                { key: "today", label: "Hari Ini" },
                { key: "7d", label: "7 Hari" },
                { key: "month", label: "Bulan Ini" },
                { key: "custom", label: "Kustom" },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  period === p.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Dari tanggal"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
              />
              <span className="text-xs text-slate-500">s.d.</span>
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={exporting || !isOnline}
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-600 disabled:opacity-40 whitespace-nowrap self-start lg:self-auto"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{exporting ? "Menyiapkan CSV..." : "Ekspor CSV"}</span>
        </button>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total Pendapatan</p>
          <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold font-mono-num text-slate-900 truncate">
            {formatRupiah(finesSummary.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Sewa bersih + denda</p>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total Denda</p>
          <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold font-mono-num text-rose-700 truncate">
            {formatRupiah(finesSummary.totalFines)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-num">
            {finesSummary.lateCount} transaksi terlambat
          </p>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Transaksi Selesai
          </p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-bold font-mono-num text-slate-900">
            {finesSummary.completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Status COMPLETED</p>
        </div>

        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Unit Terpopuler</p>
          <p className="mt-1.5 font-display text-lg font-bold font-mono-num text-slate-900 truncate">
            {popularVehicles[0]?.plateNumber ?? "-"}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {popularVehicles[0]
              ? `${popularVehicles[0].brand} (${popularVehicles[0].timesRented}× disewa)`
              : "Belum ada data"}
          </p>
        </div>
      </section>

      {loading ? (
        <div className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-slate-500">
          Memuat laporan pendapatan dan popularitas armada...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Bar Chart: Revenue by Vehicle Category */}
          <section className="lg:col-span-6 bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Pendapatan per Jenis Kendaraan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan pendapatan sewa pokok dan denda keterlambatan
                (Motor, Mobil, Bus)
              </p>
            </div>

            <div className="space-y-4">
              {revenueByCategory.map((cat) => {
                const totalPct = Math.round(
                  (cat.totalRevenue / maxCategoryRevenue) * 100,
                );
                const rentalPct =
                  cat.totalRevenue > 0
                    ? Math.round((cat.rentalRevenue / cat.totalRevenue) * 100)
                    : 0;
                return (
                  <div key={cat.categoryCode} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {cat.categoryName}{" "}
                        <span className="font-normal text-slate-500 font-mono-num">
                          ({cat.transactionCount} transaksi)
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-slate-900">
                        {formatRupiah(cat.totalRevenue)}
                      </span>
                    </div>

                    <div className="h-6 w-full bg-slate-100 rounded-md overflow-hidden flex">
                      <div
                        style={{
                          width: `${Math.max(cat.totalRevenue > 0 ? 4 : 0, totalPct)}%`,
                        }}
                        className="h-full flex overflow-hidden rounded-md transition-all"
                      >
                        <div
                          style={{ width: `${rentalPct}%` }}
                          className="h-full bg-sky-600"
                          title={`Sewa: ${formatRupiah(cat.rentalRevenue)}`}
                        />
                        <div
                          style={{ width: `${100 - rentalPct}%` }}
                          className="h-full bg-amber-500"
                          title={`Denda: ${formatRupiah(cat.fineRevenue)}`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500">
                      <span>Sewa: {formatRupiah(cat.rentalRevenue)}</span>
                      <span>Denda: {formatRupiah(cat.fineRevenue)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-5 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-xs bg-sky-600 inline-block"
                  aria-hidden="true"
                />
                Pendapatan Sewa
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-xs bg-amber-500 inline-block"
                  aria-hidden="true"
                />
                Denda Keterlambatan
              </span>
            </div>
          </section>

          {/* Popular Vehicles Leaderboard */}
          <section className="lg:col-span-6 bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                Kendaraan Terpopuler (10 Teratas)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Berdasarkan frekuensi transaksi ACTIVE & COMPLETED
              </p>
            </div>

            {popularVehicles.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                Belum ada transaksi pada rentang waktu ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <th className="py-2.5 px-4 font-semibold">#</th>
                      <th className="py-2.5 px-4 font-semibold">
                        Plat & Armada
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        Disewa
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        Hari
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        Pendapatan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {popularVehicles.map((pv, idx) => (
                      <tr key={pv.vehicleId} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono-num font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {pv.brand} {pv.model}
                          </p>
                          <p className="font-mono-num text-[11px] text-slate-500">
                            {pv.plateNumber} · {pv.categoryName}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                          {pv.timesRented}×
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                          {pv.totalDays} hr
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                          {formatRupiah(pv.totalRevenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Late Fines Detail Table */}
      {finesSummary.items.length > 0 && (
        <section className="bg-[#F1F5F9] border border-[#DCE4EE] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-slate-900">
              Rincian Transaksi Terkena Denda
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">Kode Sewa</th>
                  <th className="py-2.5 px-4 font-semibold">Penyewa & Unit</th>
                  <th className="py-2.5 px-4 font-semibold">Tanggal Kembali</th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    Telat
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    Denda
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finesSummary.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-mono-num font-semibold text-slate-900">
                      {item.rentalCode}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {item.renter?.fullName} ·{" "}
                      <span className="font-mono-num">
                        {item.vehicle?.plateNumber}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-500">
                      {formatDateOnly(item.returnedAt)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-rose-700 font-semibold">
                      {item.lateDays} hari
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-rose-700">
                      {formatRupiah(item.fineAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
