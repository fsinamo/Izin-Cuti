import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User, ArrowRight, ShieldCheck } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface LoginScreenProps {
  companyName: string;
  companyAddress: string;
  sheetsConfigured: boolean;
  onLogin: (username: string, password: string) => Promise<void>;
}

const DEMO_ACCOUNTS = [
  { role: 'Admin HRD', user: 'admin', pass: 'admin' },
  { role: 'Direksi', user: 'direksi', pass: '123456' },
  { role: 'Kepala Bagian', user: 'kabag', pass: '123456' },
  { role: 'Payroll', user: 'payroll', pass: '123456' },
  { role: 'Karyawan', user: 'budi', pass: '123456' },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  companyName,
  companyAddress,
  sheetsConfigured,
  onLogin,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] flex items-stretch">
      {/* Left Architectural Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-[46%] relative bg-[#0F172A] overflow-hidden">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_office_architecture_1798527991385.jpg"
            alt="Ruang kerja modern perusahaan"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-80"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0F172A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/45 to-[#0F172A]/20 flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="Logo SimaCuti" className="w-9 h-9 rounded-lg" />
            <span className="text-lg font-bold tracking-tight text-white">SimaCuti</span>
          </div>
          <div className="max-w-md">
            <h2 className="text-3xl font-bold text-white leading-tight tracking-tight [text-wrap:balance]">
              Pengelolaan izin dan cuti karyawan yang tertib dan terukur.
            </h2>
            <p className="mt-4 text-sm text-slate-200 leading-relaxed">
              Alur persetujuan berjenjang dari karyawan, Kepala Bagian, hingga Direksi dengan notifikasi real-time, cetak dokumen resmi, dan sinkronisasi Google Sheets.
            </p>
            <div className="mt-8 pt-6 border-t border-white/15 flex items-center gap-2 text-xs text-slate-300">
              <span>{companyName}</span>
              <span aria-hidden="true">·</span>
              <span>{sheetsConfigured ? 'Terhubung Google Sheets' : 'Siap Integrasi Sheets'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex-1 flex flex-col justify-between p-5 sm:p-10 lg:p-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 lg:invisible">
            <img src="/icon.svg" alt="Logo SimaCuti" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg" />
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900">SimaCuti</span>
          </div>
          <PWAInstallButton variant="login" />
        </div>

        <div className="w-full max-w-md mx-auto py-5 sm:py-8">
          <p className="text-[11px] sm:text-xs font-medium text-[#1D4ED8] mb-1.5">{companyName}</p>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
            Masuk ke Akun Anda
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
            Gunakan username dan password yang didaftarkan oleh Admin HRD.
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 space-y-5">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: admin"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer"
            >
              {loading ? 'Memverifikasi...' : 'Masuk'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Compact first-run & role quick fill */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 mb-3">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Akses Awal & Simulasi Peran (klik untuk mengisi)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.user}
                  type="button"
                  onClick={() => {
                    setUsername(acc.user);
                    setPassword(acc.pass);
                    setError('');
                  }}
                  className="text-left rounded-lg border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 px-3 py-2 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">{acc.role}</div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {acc.user} / {acc.pass}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <footer className="text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{companyAddress}</span>
          <span>Mode Online · SimaCuti</span>
        </footer>
      </div>
    </div>
  );
};
