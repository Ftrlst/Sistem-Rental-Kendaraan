import React from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  KeyRound,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  LicenseVerificationStatus,
  RentalStatus,
  VehicleStatus,
} from "../domain/types";

export const VehicleStatusLabel: React.FC<{ status: VehicleStatus }> = ({
  status,
}) => {
  switch (status) {
    case "AVAILABLE":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Tersedia</span>
        </span>
      );
    case "RENTED":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Disewa</span>
        </span>
      );
    case "MAINTENANCE":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Perawatan</span>
        </span>
      );
    case "INACTIVE":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Nonaktif</span>
        </span>
      );
  }
};

export const LicenseStatusLabel: React.FC<{
  status: LicenseVerificationStatus;
}> = ({ status }) => {
  switch (status) {
    case "VERIFIED":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>SIM Terverifikasi</span>
        </span>
      );
    case "PENDING":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Menunggu Verifikasi</span>
        </span>
      );
    case "REJECTED":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>SIM Ditolak</span>
        </span>
      );
  }
};

export const RentalStatusLabel: React.FC<{
  status: RentalStatus;
  isOverdue?: boolean;
}> = ({ status, isOverdue = false }) => {
  if (status === "ACTIVE" && isOverdue) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Aktif · Terlambat</span>
      </span>
    );
  }
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Sedang Berjalan</span>
      </span>
    );
  }
  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        <CheckCircle2
          className="w-3.5 h-3.5 text-emerald-700 shrink-0"
          aria-hidden="true"
        />
        <span>Selesai</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
      <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Dibatalkan</span>
    </span>
  );
};
