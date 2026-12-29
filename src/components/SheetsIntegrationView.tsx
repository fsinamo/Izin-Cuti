import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  RefreshCw,
  Upload,
  Link2,
  Save,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { SheetsConfigPublic } from '../types.ts';
import { formatDateTimeID } from '../utils/format.ts';

interface SheetsIntegrationViewProps {
  config: SheetsConfigPublic;
  apiFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
  onConfigUpdated: (next: SheetsConfigPublic) => void;
  onRefreshAll: () => Promise<void>;
}

export const SheetsIntegrationView: React.FC<SheetsIntegrationViewProps> = ({
  config,
  apiFetch,
  onConfigUpdated,
  onRefreshAll,
}) => {
  const [companyName, setCompanyName] = useState(config.companyName);
  const [companyAddress, setCompanyAddress] = useState(config.companyAddress);
  const [webAppUrl, setWebAppUrl] = useState(config.webAppUrl);
  const [syncToken, setSyncToken] = useState('');
  const [autoSync, setAutoSync] = useState(config.autoSync);
  const [scriptCode, setScriptCode] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (!isDirtyRef.current) {
      setCompanyName(config.companyName);
      setCompanyAddress(config.companyAddress);
      setWebAppUrl(config.webAppUrl);
      setAutoSync(config.autoSync);
    }
  }, [config.companyName, config.companyAddress, config.webAppUrl, config.autoSync]);

  useEffect(() => {
    void apiFetch<{ code: string }>('/api/sheets/apps-script-code')
      .then((res) => setScriptCode(res.code))
      .catch(() => {
        // ignore
      });
  }, [apiFetch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        companyName,
        companyAddress,
        webAppUrl,
        autoSync,
      };
      if (syncToken.trim()) {
        payload.syncToken = syncToken.trim();
      }
      const res = await apiFetch<{ config: SheetsConfigPublic }>('/api/sheets/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      isDirtyRef.current = false;
      setCompanyName(res.config.companyName);
      setCompanyAddress(res.config.companyAddress);
      setWebAppUrl(res.config.webAppUrl);
      setAutoSync(res.config.autoSync);
      onConfigUpdated(res.config);
      setSyncToken('');
      setFeedback({
        type: 'ok',
        text: 'Konfigurasi dan link Web App berhasil disimpan permanen di server (tidak terhapus saat clear cache browser).',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/sheets/test', {
        method: 'POST',
        body: JSON.stringify({
          webAppUrl,
          ...(syncToken.trim() ? { syncToken: syncToken.trim() } : {}),
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menguji koneksi Web App.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; config: SheetsConfigPublic }>(
        '/api/sheets/push',
        { method: 'POST' }
      );
      onConfigUpdated(res.config);
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; config: SheetsConfigPublic }>(
        '/api/sheets/pull',
        { method: 'POST' }
      );
      isDirtyRef.current = false;
      setCompanyName(res.config.companyName);
      setCompanyAddress(res.config.companyAddress);
      setWebAppUrl(res.config.webAppUrl);
      setAutoSync(res.config.autoSync);
      onConfigUpdated(res.config);
      await onRefreshAll();
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.',
      });
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      // ignore
    }
  };

  const downloadCodeGs = () => {
    const blob = new Blob([scriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <div>
        <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
          Integrasi Database Google Sheets & Apps Script
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
          Link Web App Google Apps Script disimpan langsung di server (bukan di cache browser), sehingga tidak akan terhapus meskipun pengguna membersihkan cache data.
        </p>
      </div>

      {/* Saved Web App URL Card */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4 sm:space-y-5"
      >
        {feedback && (
          <div
            className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sheets-company-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Perusahaan (Kop Surat / Laporan)
            </label>
            <input
              id="sheets-company-name"
              required
              value={companyName}
              onChange={(e) => {
                isDirtyRef.current = true;
                setCompanyName(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="sheets-company-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alamat Perusahaan
            </label>
            <input
              id="sheets-company-address"
              required
              value={companyAddress}
              onChange={(e) => {
                isDirtyRef.current = true;
                setCompanyAddress(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div>
            <label htmlFor="sheets-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Link Web App Google Apps Script
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sheets-url"
                  type="url"
                  value={webAppUrl}
                  onChange={(e) => {
                    isDirtyRef.current = true;
                    setWebAppUrl(e.target.value);
                  }}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              {config.webAppUrl && (
                <button
                  type="button"
                  onClick={() => void copyText(config.webAppUrl, setCopiedUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 shrink-0 cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Tersalin' : 'Salin'}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Tersimpan permanen di server backend & mendukung variabel lingkungan <code className="font-mono text-[11px]">GOOGLE_SCRIPT_WEBAPP_URL</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sheets-token" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Token Sinkronisasi (opsional)
              </label>
              <input
                id="sheets-token"
                type="password"
                value={syncToken}
                onChange={(e) => setSyncToken(e.target.value)}
                placeholder={config.hasSyncToken ? 'Sudah diatur (kosongkan jika tetap)' : 'Sesuai Script Property SYNC_TOKEN'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSync}
                  onChange={(e) => {
                    isDirtyRef.current = true;
                    setAutoSync(e.target.checked);
                  }}
                  className="rounded border-slate-300"
                />
                Sinkronisasi otomatis setiap ada perubahan data
              </label>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Pengaturan
            </button>
            <button
              type="button"
              disabled={busy || !webAppUrl}
              onClick={() => void handleTest()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              Uji Koneksi
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !config.webAppUrl}
              onClick={() => void handlePush()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Kirim ke Sheets
            </button>
            <button
              type="button"
              disabled={busy || !config.webAppUrl}
              onClick={() => void handlePull()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tarik dari Sheets
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-slate-800">Sinkronisasi Terakhir:</span>{' '}
            {config.lastSyncAt ? formatDateTimeID(config.lastSyncAt) : 'Belum pernah'} ·{' '}
            <span>{config.lastSyncMessage}</span>
          </div>
          {config.spreadsheetUrl && (
            <span className="inline-flex items-center gap-1 text-[#1D4ED8] font-medium">
              <ExternalLink className="w-3 h-3" />
              {config.spreadsheetName || 'Google Sheets'}
            </span>
          )}
        </div>
      </form>

      {/* Apps Script Setup & Code.gs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Kode Google Apps Script (Code.gs)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Salin kode berikut ke Ekstensi &rarr; Apps Script di Google Sheets, lalu Deploy sebagai Web App.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText(scriptCode, setCopiedCode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Kode Tersalin' : 'Salin Code.gs'}
            </button>
            <button
              type="button"
              onClick={downloadCodeGs}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh
            </button>
          </div>
        </div>
        <div className="p-6 space-y-4">
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>Buat Google Sheets baru, lalu klik menu <strong>Ekstensi &rarr; Apps Script</strong>.</li>
            <li>Hapus kode bawaan dan tempel seluruh kode <code className="font-mono">Code.gs</code> di bawah ini.</li>
            <li>Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>. Pilih <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.</li>
            <li>Salin <strong>Web app URL</strong> yang muncul, tempel di kolom di atas, lalu klik <strong>Simpan Pengaturan</strong> &amp; <strong>Kirim ke Sheets</strong>.</li>
          </ol>
          <pre className="max-h-72 overflow-auto rounded-lg bg-[#0F172A] text-slate-200 p-4 text-[11px] font-mono leading-relaxed">
            {scriptCode || 'Memuat template Code.gs...'}
          </pre>
        </div>
      </div>
    </div>
  );
};
