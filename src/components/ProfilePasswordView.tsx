import React, { useEffect, useRef, useState } from 'react';
import { Building2, KeyRound, CheckCircle2, AlertCircle, Save, Trash2, AlertTriangle } from 'lucide-react';
import type { EmployeePublic, SheetsConfigPublic } from '../types.ts';
import { getRoleLabel } from '../utils/format.ts';

interface ProfilePasswordViewProps {
  user: EmployeePublic;
  companyName: string;
  companyAddress: string;
  apiFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
  onCompanyUpdated: (next: SheetsConfigPublic) => void;
  onTokenUpdated?: (nextToken: string) => void;
  onDataReset?: () => Promise<void>;
}

export const ProfilePasswordView: React.FC<ProfilePasswordViewProps> = ({
  user,
  companyName,
  companyAddress,
  apiFetch,
  onCompanyUpdated,
  onTokenUpdated,
  onDataReset,
}) => {
  const [editCompanyName, setEditCompanyName] = useState(companyName);
  const [editCompanyAddress, setEditCompanyAddress] = useState(companyAddress);
  const [companyBusy, setCompanyBusy] = useState(false);
  const [companyFeedback, setCompanyFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const isCompanyDirtyRef = useRef(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [pendingResetMode, setPendingResetMode] = useState<'transactions_only' | 'full_factory' | null>(null);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isCompanyDirtyRef.current) {
      setEditCompanyName(companyName);
      setEditCompanyAddress(companyAddress);
    }
  }, [companyName, companyAddress]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyFeedback(null);
    setCompanyBusy(true);
    try {
      const res = await apiFetch<{ message: string; config: SheetsConfigPublic }>('/api/company', {
        method: 'PUT',
        body: JSON.stringify({
          companyName: editCompanyName.trim(),
          companyAddress: editCompanyAddress.trim(),
        }),
      });
      isCompanyDirtyRef.current = false;
      setEditCompanyName(res.config.companyName);
      setEditCompanyAddress(res.config.companyAddress);
      onCompanyUpdated(res.config);
      setCompanyFeedback({
        type: 'ok',
        text: res.message || 'Identitas perusahaan berhasil disimpan.',
      });
    } catch (err) {
      setCompanyFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan identitas perusahaan.',
      });
    } finally {
      setCompanyBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    if (newPassword.length < 4) {
      setFeedback({ type: 'err', text: 'Password baru minimal 4 karakter.' });
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; token?: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token && onTokenUpdated) {
        onTokenUpdated(res.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'ok', text: res.message || 'Password berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui password.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!pendingResetMode) return;
    setResetFeedback(null);
    setResetBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/admin/reset-data', {
        method: 'POST',
        body: JSON.stringify({
          mode: pendingResetMode,
          confirmText: resetConfirmText.trim(),
        }),
      });
      setPendingResetMode(null);
      setResetConfirmText('');
      setResetFeedback({ type: 'ok', text: res.message });
      if (onDataReset) {
        await onDataReset();
      }
    } catch (err) {
      setResetFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset data aplikasi.',
      });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-4 sm:space-y-6">
      <div>
        <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
          Profil Akun & Pengaturan
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
          Periksa informasi kepegawaian, identitas perusahaan, dan perbarui password akun.
        </p>
      </div>

      {/* Company Identity Card (Editable by Admin, read-only for others) */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
          <Building2 className="w-4 h-4 text-[#1D4ED8]" />
          <span>Identitas Perusahaan</span>
        </div>

        {user.role === 'admin' ? (
          <form onSubmit={(e) => void handleSaveCompany(e)} className="space-y-3.5">
            {companyFeedback && (
              <div
                className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                  companyFeedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {companyFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                )}
                <span>{companyFeedback.text}</span>
              </div>
            )}
            <div>
              <label htmlFor="company-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Perusahaan
              </label>
              <input
                id="company-name"
                type="text"
                required
                value={editCompanyName}
                onChange={(e) => {
                  isCompanyDirtyRef.current = true;
                  setEditCompanyName(e.target.value);
                }}
                placeholder="Contoh: PT Nusantara Karya Mandiri"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="company-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alamat Perusahaan
              </label>
              <textarea
                id="company-address"
                rows={2}
                required
                value={editCompanyAddress}
                onChange={(e) => {
                  isCompanyDirtyRef.current = true;
                  setEditCompanyAddress(e.target.value);
                }}
                placeholder="Contoh: Jl. Jenderal Sudirman No. 10, Jakarta"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-500">
                Tersimpan permanen di server &amp; otomatis tersinkron ke Google Sheets.
              </p>
              <button
                type="submit"
                disabled={companyBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {companyBusy ? 'Menyimpan...' : 'Simpan Identitas'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 text-xs sm:text-sm">
            <div>
              <div className="text-xs text-slate-500">Nama Perusahaan</div>
              <div className="font-semibold text-slate-900 mt-0.5">{companyName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Alamat Perusahaan</div>
              <div className="text-slate-700 mt-0.5">{companyAddress}</div>
            </div>
          </div>
        )}
      </div>

      {/* Profile info */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 text-xs sm:text-sm">
        <div>
          <div className="text-xs text-slate-500">Nama Lengkap</div>
          <div className="font-semibold text-slate-900 mt-0.5">{user.nama}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">NIK / Username</div>
          <div className="font-mono text-slate-900 mt-0.5">{user.nik} · @{user.username}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Bagian</div>
          <div className="font-medium text-slate-900 mt-0.5">{user.bagian}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Jabatan</div>
          <div className="font-medium text-slate-900 mt-0.5">{user.jabatan}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Hak Akses</div>
          <div className="font-medium text-slate-900 mt-0.5">{getRoleLabel(user.role)}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Kuota Cuti Tahunan</div>
          <div className="font-semibold text-slate-900 tabular-nums mt-0.5">{user.kuotaCutiTahunan} hari / tahun</div>
        </div>
      </div>

      {/* Change Password */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
          <KeyRound className="w-4 h-4 text-[#1D4ED8]" />
          <span>Ubah Password Sendiri</span>
        </div>

        {feedback && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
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

        <div>
          <label htmlFor="pw-old" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Password Lama
          </label>
          <input
            id="pw-old"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          <div>
            <label htmlFor="pw-new" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password Baru
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={4}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Konfirmasi Password Baru
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={4}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-semibold px-4 sm:px-5 py-2 sm:py-2.5 cursor-pointer"
          >
            {busy ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>
        </div>
      </form>

      {/* Admin Data Reset Section */}
      {user.role === 'admin' && (
        <div className="bg-white rounded-xl border border-red-200 p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-red-700 pb-2 border-b border-red-100">
            <Trash2 className="w-4 h-4 text-red-600" />
            <span>Reset Data Bawaan Aplikasi (Khusus Admin)</span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Gunakan fitur ini untuk membersihkan data contoh/bawaan aplikasi sebelum digunakan secara nyata. Nama, alamat perusahaan, dan link Google Sheets tidak akan dihapus.
          </p>

          {resetFeedback && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                resetFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {resetFeedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{resetFeedback.text}</span>
            </div>
          )}

          {!pendingResetMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">Hapus Pengajuan &amp; Notifikasi</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Menghapus semua riwayat cuti, izin, dan notifikasi. Seluruh data karyawan tetap disimpan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetFeedback(null);
                    setResetConfirmText('');
                    setPendingResetMode('transactions_only');
                  }}
                  className="w-full rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold px-3 py-2 cursor-pointer"
                >
                  Hapus Transaksi
                </button>
              </div>

              <div className="rounded-lg border border-red-200 bg-red-50/40 p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-red-900">Hapus Semua Data Bawaan</div>
                  <p className="text-[11px] text-red-700/80 mt-1">
                    Menghapus semua pengajuan, notifikasi, dan akun karyawan contoh. Hanya menyisakan akun Admin aktif.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetFeedback(null);
                    setResetConfirmText('');
                    setPendingResetMode('full_factory');
                  }}
                  className="w-full rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-2 cursor-pointer"
                >
                  Reset Total (Sisakan Admin)
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-red-300 bg-red-50 p-4 space-y-3">
              <div className="flex items-start gap-2 text-xs text-red-800">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
                <div>
                  <div className="font-bold">
                    {pendingResetMode === 'full_factory'
                      ? 'Konfirmasi Reset Total (Sisakan Akun Admin)'
                      : 'Konfirmasi Hapus Semua Pengajuan & Notifikasi'}
                  </div>
                  <p className="mt-1">
                    Tindakan ini tidak dapat dibatalkan dan akan ikut tersinkron ke Google Sheets jika terhubung. Ketik{' '}
                    <span className="font-mono font-bold">RESET</span> di bawah untuk melanjutkan.
                  </p>
                </div>
              </div>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="Ketik RESET"
                className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono uppercase focus:outline-none focus:border-red-600"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={resetBusy}
                  onClick={() => {
                    setPendingResetMode(null);
                    setResetConfirmText('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3.5 py-2 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={resetBusy || resetConfirmText.trim().toUpperCase() !== 'RESET'}
                  onClick={() => void handleConfirmReset()}
                  className="rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
                >
                  {resetBusy ? 'Menghapus Data...' : 'Ya, Hapus Data'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
