import React, { useState } from 'react';
import { AlertCircle, ArrowRight, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { api, ApiProblemError, type StoredSession } from '../api/client';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface LoginViewProps {
  onSuccess: (session: StoredSession) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess }) => {
  const [username, setUsername] = useState('kasir');
  const [password, setPassword] = useState('kasir123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (user: string, pass: string) => {
    setError(null);
    setLoading(true);
    try {
      const session = await api.login(user, pass);
      onSuccess(session);
    } catch (err) {
      if (err instanceof ApiProblemError) {
        setError(err.problem.detail);
      } else {
        setError('Tidak dapat terhubung ke server API DriveNusa.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLogin(username, password);
  };

  const quickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    void performLogin(u, p);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="" className="w-8 h-8 rounded-lg" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            DriveNusa
          </span>
        </div>
        <PWAInstallButton />
      </div>

      <div className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Operational Context */}
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6 pr-0 lg:pr-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-teal-700 tracking-wide">
              Operasional Armada Motor · Mobil · Bus
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Satu meja kasir untuk sewa, verifikasi SIM, dan denda otomatis.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Perhitungan biaya sewa, diskon member 10%, serta denda keterlambatan berbasis snapshot
              tarif berjalan langsung di aplikasi agar transaksi cepat, konsisten, dan bebas sewa ganda.
            </p>
          </div>

          
          {/* <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>Validasi SIM Ketat</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Otomatis mencocokkan golongan SIM (C untuk Motor, A/B1/B2 untuk Mobil, B1/B2 untuk Bus) dan masa berlaku.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>Tanpa Backend · Siap Spreadsheet</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Berjalan langsung di peramban dengan penyimpanan lokal serta sinkronisasi opsional ke Google Spreadsheet.
              </p>
            </div>
          </div> */}
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 flex items-center">
          <div className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Masuk Staf Operasional
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Gunakan akun staf sesuai peran akses Anda.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-800"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                  placeholder="Contoh: kasir"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Kata Sandi
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                  placeholder="Masukkan kata sandi"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 flex items-center justify-center gap-2 transition-colors"
              >
                <span>{loading ? 'Memverifikasi...' : 'Masuk ke DriveNusa'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <p className="text-xs font-medium text-slate-500">
                Akses cepat peran staf (uji coba):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('kasir', 'kasir123')}
                  className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Staf Kasir</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('admin', 'admin123')}
                  className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Admin</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('manajer', 'manajer123')}
                  className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Manajer</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="max-w-5xl w-full mx-auto text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>DriveNusa PWA · Arsitektur Modular Monolith</span>
        <span>Disimpan UTC · Ditampilkan WIB</span>
      </footer>
    </div>
  );
};
