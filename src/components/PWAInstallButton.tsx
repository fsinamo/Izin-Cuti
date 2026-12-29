import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'sidebar'
      ? 'w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'login'
      ? 'inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={baseClass}>
        <Download className="w-3.5 h-3.5" />
        Install Aplikasi
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={baseClass}>
          <Smartphone className="w-3.5 h-3.5" />
          Install di iPhone
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 text-slate-900 border border-slate-200">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-base font-bold">Install SimaCuti di iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Tutup panduan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
                <li>Buka halaman ini di browser <strong>Safari</strong>.</li>
                <li>Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah.</li>
                <li>Pilih <strong>Tambahkan ke Layar Utama</strong> (Add to Home Screen).</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0F172A] text-white py-2 text-sm font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
