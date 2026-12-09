import React from "react";
import {
  BarChart3,
  Car,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Users,
  WifiOff,
} from "lucide-react";
import type { StaffUser } from "../domain/types";
import { PWAInstallButton } from "./PWAInstallButton";

export type NavTab =
  | "dashboard"
  | "fleet"
  | "rentals"
  | "renters"
  | "reports"
  | "settings";

interface AppShellProps {
  user: StaffUser;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNewRental: () => void;
  onLogout: () => void;
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  isOnline: boolean;
  pendingDraftCount: number;
  needRefresh: boolean;
  onApplyUpdate: () => void;
  children: React.ReactNode;
}

const ROLE_LABEL: Record<StaffUser["role"], string> = {
  ADMIN: "Admin Sistem",
  CASHIER: "Staf Kasir",
  MANAGER: "Manajer",
};

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: "Dasbor Operasional",
  fleet: "Daftar Armada",
  rentals: "Penyewaan & Pengembalian",
  renters: "Penyewa & Verifikasi SIM",
  reports: "Laporan Pendapatan",
  settings: "Pengaturan & Sinkronisasi",
};

export const AppShell: React.FC<AppShellProps> = ({
  user,
  activeTab,
  onSelectTab,
  onNewRental,
  onLogout,
  globalQuery,
  onGlobalQueryChange,
  isOnline,
  pendingDraftCount,
  needRefresh,
  onApplyUpdate,
  children,
}) => {
  const canTransact = user.role === "ADMIN" || user.role === "CASHIER";
  const canViewReports = user.role === "ADMIN" || user.role === "MANAGER";
  const isAdmin = user.role === "ADMIN";

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "dashboard", label: "Dasbor", icon: LayoutDashboard },
    { id: "fleet", label: "Armada", icon: Car },
    { id: "rentals", label: "Sewa", icon: ClipboardList },
    { id: "renters", label: "Penyewa", icon: Users },
    ...(canViewReports
      ? [{ id: "reports" as NavTab, label: "Laporan", icon: BarChart3 }]
      : []),
    ...(isAdmin
      ? [{ id: "settings" as NavTab, label: "Pengaturan", icon: Settings }]
      : []),
  ];

  // Mobile bottom navigation strictly 4 core destinations per Blueprint §5 ("Armada, Sewa, Penyewa, Laporan/Dasbor")
  const mobileNavItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "fleet", label: "Armada", icon: Car },
    { id: "rentals", label: "Sewa", icon: ClipboardList },
    { id: "renters", label: "Penyewa", icon: Users },
    canViewReports
      ? { id: "reports", label: "Laporan", icon: BarChart3 }
      : { id: "dashboard", label: "Dasbor", icon: LayoutDashboard },
  ];

  return (
    <div className="min-h-screen bg-[#F0F7FF] text-slate-900 flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#F1F5F9] border-r border-[#DCE4EE] z-30">
        <div className="h-16 px-6 flex items-center border-b border-[#DCE4EE]">
          <button
            type="button"
            onClick={() => onSelectTab("dashboard")}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img
              src="/icon.svg"
              alt=""
              className="w-7 h-7 rounded-md shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              DriveNusa
            </span>
          </button>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
          aria-label="Navigasi utama"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? "text-sky-400" : "text-slate-500"}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#DCE4EE] space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {user.fullName}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {ROLE_LABEL[user.role]} · @{user.username}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#DCE4EE] text-xs font-semibold text-slate-700 hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Desktop 64px / Mobile 56px) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-[#F1F5F9]/95 backdrop-blur-md border-b border-[#DCE4EE] px-4 lg:px-8 flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab("dashboard")}
              className="lg:hidden flex items-center gap-2 shrink-0"
              aria-label="Ke Dasbor"
            >
              <img src="/icon.svg" alt="" className="w-7 h-7 rounded-md" />
            </button>
            <h1 className="font-display text-base lg:text-lg font-bold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          {/* Search input on desktop */}
          <div className="hidden md:flex flex-1 max-w-md relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => onGlobalQueryChange(e.target.value)}
              placeholder="Cari plat nomor, NIK, atau kode sewa..."
              aria-label="Pencarian cepat plat, NIK, atau kode sewa"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-700"
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            {canTransact && (
              <button
                type="button"
                onClick={onNewRental}
                disabled={!isOnline}
                title={
                  !isOnline
                    ? "Transaksi sewa baru dinonaktifkan saat offline"
                    : undefined
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] lg:min-h-[42px] px-3.5 lg:px-4 py-2 rounded-lg bg-sky-600 text-white text-xs lg:text-sm font-semibold hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Sewa Baru</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar sesi"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Offline / Service Worker Update Notification Strip (non-sticky so never violates 15% cap) */}
        {!isOnline && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-amber-900"
          >
            <div className="flex items-center gap-2">
              <WifiOff
                className="w-4 h-4 text-amber-700 shrink-0"
                aria-hidden="true"
              />
              <span>
                Koneksi terputus (Mode Offline) — Data baca memakai cache.
                Transaksi sewa & pengembalian dinonaktifkan demi mencegah sewa
                ganda.
              </span>
            </div>
            {pendingDraftCount > 0 && (
              <span className="font-mono-num shrink-0">
                {pendingDraftCount} draf antre
              </span>
            )}
          </div>
        )}

        {needRefresh && (
          <div
            role="alert"
            className="bg-sky-600 text-white px-4 lg:px-8 py-2.5 flex items-center justify-between gap-4 text-xs"
          >
            <span>Versi baru aplikasi DriveNusa sudah siap diterapkan.</span>
            <button
              type="button"
              onClick={onApplyUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 font-semibold whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        )}

        {/* Mobile Quick Search & Secondary Links */}
        <div className="md:hidden px-4 pt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => onGlobalQueryChange(e.target.value)}
              placeholder="Cari plat, NIK, kode sewa..."
              aria-label="Pencarian cepat"
              className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-700"
            />
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectTab("settings")}
              aria-label="Pengaturan & Sinkronisasi"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border ${
                activeTab === "settings"
                  ? "bg-sky-600 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main Viewport */}
        <main className="flex-1 px-4 lg:px-8 py-5 lg:py-7 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (64px <= 15% viewport cap) */}
      <nav
        aria-label="Navigasi bawah ponsel"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#F1F5F9]/95 backdrop-blur-md border-b border-[#DCE4EE] grid grid-cols-4 pb-safe"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive ? "text-sky-700 font-semibold" : "text-slate-500"
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
