import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

interface OnlineGuardProps {
  isOnline: boolean;
  checking: boolean;
  onRetry: () => void;
  children: React.ReactNode;
}

export const OnlineGuard: React.FC<OnlineGuardProps> = ({
  isOnline,
  checking,
  onRetry,
  children,
}) => {
  if (!isOnline) {
    return (
      <div className="min-h-screen w-full bg-[#0F172A] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white text-[#0F172A] rounded-xl p-8 border border-slate-200">
          <div className="w-12 h-12 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mb-6">
            <WifiOff className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Koneksi Internet Diperlukan
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            Aplikasi <span className="font-semibold text-slate-900">SimaCuti</span> hanya dapat dijalankan secara online agar data pengajuan, sisa cuti, dan notifikasi persetujuan selalu sinkron dengan server.
          </p>
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            Pastikan Wi-Fi atau data seluler perangkat Anda aktif, lalu coba hubungkan kembali.
          </p>
          <button
            type="button"
            onClick={onRetry}
            disabled={checking}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Memeriksa Koneksi...' : 'Coba Hubungkan Kembali'}
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
