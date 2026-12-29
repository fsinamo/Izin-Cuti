import React, { useState } from 'react';
import { Printer, X, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import type { EmployeePublic, LeavePermitRequest } from '../types.ts';
import { formatDateID, formatDateTimeID, getStatusLabel } from '../utils/format.ts';

interface DocumentPrintModalProps {
  request: LeavePermitRequest;
  currentUser: EmployeePublic;
  companyName: string;
  companyAddress: string;
  onClose: () => void;
  onAction: (id: string, stage: 'kabag' | 'direksi', decision: 'approve' | 'reject', catatan: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const DocumentPrintModal: React.FC<DocumentPrintModalProps> = ({
  request,
  currentUser,
  companyName,
  companyAddress,
  onClose,
  onAction,
  onDelete,
}) => {
  const [catatan, setCatatan] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canKabagAct =
    request.status === 'menunggu_kabag' &&
    (currentUser.role === 'admin' ||
      (currentUser.role === 'kepala_bagian' &&
        currentUser.bagian.toLowerCase() === request.bagian.toLowerCase()));

  const canDireksiAct =
    (request.status === 'menunggu_direksi' &&
      (currentUser.role === 'direksi' || currentUser.role === 'admin')) ||
    (request.status === 'menunggu_kabag' && currentUser.role === 'admin');

  const canDelete =
    currentUser.role === 'admin' ||
    (request.employeeId === currentUser.id && request.status === 'menunggu_kabag');

  const handleDecision = async (stage: 'kabag' | 'direksi', decision: 'approve' | 'reject') => {
    setBusy(true);
    setError('');
    try {
      await onAction(request.id, stage, decision, catatan);
      setCatatan('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses persetujuan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await onDelete(request.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengajuan.');
      setBusy(false);
    }
  };

  const isCuti = request.jenis === 'cuti';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 overflow-hidden print-sheet">
        {/* Modal Toolbar (hidden when printing) */}
        <div className="no-print flex items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4 bg-slate-50 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              Dokumen · <span className="font-mono">{request.noPengajuan}</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              {getStatusLabel(request.status)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Formal Indonesian Document */}
        <div className="p-4 sm:p-10 text-slate-900">
          {/* Letterhead */}
          <div className="border-b-2 border-slate-900 pb-3 sm:pb-4 mb-4 sm:mb-6 flex flex-wrap items-start justify-between gap-2 sm:gap-4">
            <div>
              <h1 className="text-sm sm:text-lg font-bold tracking-tight uppercase text-slate-900">
                {companyName}
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 sm:mt-1">{companyAddress}</p>
            </div>
            <div className="sm:text-right shrink-0">
              <div className="text-[10px] sm:text-[11px] text-slate-500">Nomor Dokumen</div>
              <div className="text-xs sm:text-sm font-mono font-semibold text-slate-900">
                {request.noPengajuan}
              </div>
            </div>
          </div>

          <div className="text-center mb-5 sm:mb-7">
            <h2 className="text-xs sm:text-base font-bold tracking-wide uppercase underline underline-offset-4 text-slate-900">
              {isCuti ? 'FORMULIR PENGAJUAN CUTI KARYAWAN' : 'FORMULIR IZIN KARYAWAN'}
            </h2>
            {!isCuti && request.tipeIzin && (
              <p className="text-[11px] sm:text-xs text-slate-600 mt-1">Kategori: {request.tipeIzin}</p>
            )}
          </div>

          {/* Form Fields Table */}
          <table className="w-full border-collapse text-xs sm:text-sm mb-5 sm:mb-6">
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="py-2.5 pr-4 w-48 text-slate-600">No. Pengajuan</td>
                <td className="py-2.5 w-4 text-slate-400">:</td>
                <td className="py-2.5 font-mono font-semibold text-slate-900">{request.noPengajuan}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-2.5 pr-4 text-slate-600">Bagian</td>
                <td className="py-2.5 text-slate-400">:</td>
                <td className="py-2.5 font-medium text-slate-900">{request.bagian}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-2.5 pr-4 text-slate-600">Tanggal Pengajuan</td>
                <td className="py-2.5 text-slate-400">:</td>
                <td className="py-2.5 text-slate-900">{formatDateID(request.tanggalPengajuan)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-2.5 pr-4 text-slate-600">Nama Karyawan</td>
                <td className="py-2.5 text-slate-400">:</td>
                <td className="py-2.5 font-semibold text-slate-900">
                  {request.namaKaryawan} <span className="font-normal text-slate-500">({request.nik})</span>
                </td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="py-2.5 pr-4 text-slate-600">Jabatan</td>
                <td className="py-2.5 text-slate-400">:</td>
                <td className="py-2.5 text-slate-900">{request.jabatan}</td>
              </tr>

              {isCuti ? (
                <>
                  <tr className="border-b border-slate-200">
                    <td className="py-2.5 pr-4 text-slate-600">Tanggal Cuti</td>
                    <td className="py-2.5 text-slate-400">:</td>
                    <td className="py-2.5 font-medium text-slate-900">
                      {formatDateID(request.tanggalMulai)}
                      {request.tanggalSelesai && request.tanggalSelesai !== request.tanggalMulai
                        ? ` s/d ${formatDateID(request.tanggalSelesai)}`
                        : ''}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-2.5 pr-4 text-slate-600">Lama Cuti</td>
                    <td className="py-2.5 text-slate-400">:</td>
                    <td className="py-2.5 font-semibold text-slate-900 tabular-nums">
                      {request.lamaCuti} Hari
                    </td>
                  </tr>
                </>
              ) : (
                <>
                  <tr className="border-b border-slate-200">
                    <td className="py-2.5 pr-4 text-slate-600">Tanggal Izin</td>
                    <td className="py-2.5 text-slate-400">:</td>
                    <td className="py-2.5 font-medium text-slate-900">
                      {formatDateID(request.tanggalMulai)}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-2.5 pr-4 text-slate-600">Jam Izin / Pulang</td>
                    <td className="py-2.5 text-slate-400">:</td>
                    <td className="py-2.5 font-mono text-slate-900">
                      {request.jamMulai}
                      {request.jamSelesai ? ` - ${request.jamSelesai}` : ''} WIB
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-2.5 pr-4 text-slate-600">Lama Izin / Terlambat</td>
                    <td className="py-2.5 text-slate-400">:</td>
                    <td className="py-2.5 font-semibold text-slate-900">
                      {request.lamaIzin || '-'}
                    </td>
                  </tr>
                </>
              )}

              <tr className="border-b border-slate-200 align-top">
                <td className="py-3 pr-4 text-slate-600">Keperluan</td>
                <td className="py-3 text-slate-400">:</td>
                <td className="py-3 text-slate-900 whitespace-pre-wrap leading-relaxed">
                  {request.keperluan}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600">Status Dokumen</td>
                <td className="py-2.5 text-slate-400">:</td>
                <td className="py-2.5 font-semibold text-slate-900">
                  {getStatusLabel(request.status)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Notes if any */}
          {(request.ttdKabag.catatan || request.ttdDireksi.catatan) && (
            <div className="mb-7 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              {request.ttdKabag.catatan && (
                <p className="text-slate-700">
                  <span className="font-semibold">Catatan Kepala Bagian:</span> {request.ttdKabag.catatan}
                </p>
              )}
              {request.ttdDireksi.catatan && (
                <p className="text-slate-700">
                  <span className="font-semibold">Catatan Direksi:</span> {request.ttdDireksi.catatan}
                </p>
              )}
            </div>
          )}

          {/* 3 Signature Blocks */}
          <div className="mt-7 sm:mt-10 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 text-center text-xs">
            {/* Slot 1: Yang Mengajukan */}
            <div className="flex flex-col justify-between min-h-[140px]">
              <div>
                <p className="font-medium text-slate-700">Yang Mengajukan,</p>
              </div>
              <div className="my-3 flex items-center justify-center h-16">
                {request.ttdPemohon.signatureData ? (
                  <img
                    src={request.ttdPemohon.signatureData}
                    alt={`Tanda tangan ${request.ttdPemohon.nama}`}
                    className="max-h-14 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-mono text-emerald-700 border border-emerald-200 bg-emerald-50 px-2.5 py-1 rounded">
                    Diajukan Digital
                  </span>
                )}
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-4">
                  {request.ttdPemohon.nama || request.namaKaryawan}
                </p>
                <p className="text-[10px] text-slate-500 mt-1">
                  {formatDateTimeID(request.ttdPemohon.waktu)}
                </p>
              </div>
            </div>

            {/* Slot 2: Mengetahui / Diketahui Kepala Bagian */}
            <div className="flex flex-col justify-between min-h-[140px]">
              <div>
                <p className="font-medium text-slate-700">
                  {isCuti ? 'Mengetahui Kepala Bagian,' : 'Diketahui oleh Kepala Bagian,'}
                </p>
              </div>
              <div className="my-3 flex items-center justify-center h-16">
                {request.ttdKabag.status === 'disetujui' ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 border border-emerald-300 bg-emerald-50 px-2.5 py-1 rounded">
                    Disetujui
                  </span>
                ) : request.ttdKabag.status === 'ditolak' ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-red-700 border border-red-300 bg-red-50 px-2.5 py-1 rounded">
                    Ditolak
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 italic">Menunggu tanda tangan</span>
                )}
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-4">
                  {request.ttdKabag.nama || '____________________'}
                </p>
                <p className="text-[10px] text-slate-500 mt-1">
                  {request.ttdKabag.waktu ? formatDateTimeID(request.ttdKabag.waktu) : 'Kepala Bagian'}
                </p>
              </div>
            </div>

            {/* Slot 3: Disetujui oleh Direksi */}
            <div className="flex flex-col justify-between min-h-[140px]">
              <div>
                <p className="font-medium text-slate-700">Disetujui oleh Direksi,</p>
              </div>
              <div className="my-3 flex items-center justify-center h-16">
                {request.ttdDireksi.status === 'disetujui' ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 border border-emerald-300 bg-emerald-50 px-2.5 py-1 rounded">
                    Disetujui
                  </span>
                ) : request.ttdDireksi.status === 'ditolak' ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-red-700 border border-red-300 bg-red-50 px-2.5 py-1 rounded">
                    Ditolak
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 italic">Menunggu persetujuan</span>
                )}
              </div>
              <div>
                <p className="font-semibold text-slate-900 underline underline-offset-4">
                  {request.ttdDireksi.nama || '____________________'}
                </p>
                <p className="text-[10px] text-slate-500 mt-1">
                  {request.ttdDireksi.waktu ? formatDateTimeID(request.ttdDireksi.waktu) : 'Direksi'}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-10 pt-4 border-t border-slate-100 text-[10px] text-slate-400 text-center">
            Dokumen ini dicetak dari sistem SimaCuti · {companyName}
          </p>
        </div>

        {/* Approval / Delete Action Bar (hidden when printing) */}
        {(canKabagAct || canDireksiAct || canDelete) && (
          <div className="no-print px-6 py-4 bg-slate-50 border-t border-slate-200 space-y-3">
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            {(canKabagAct || canDireksiAct) && (
              <>
                <div>
                  <label htmlFor="approval-note" className="block text-xs font-medium text-slate-700 mb-1">
                    Catatan Persetujuan / Alasan Penolakan (opsional)
                  </label>
                  <input
                    id="approval-note"
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Tambahkan catatan jika diperlukan..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {canKabagAct && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecision('kabag', 'approve')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Tandatangani Kabag (Setuju)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecision('kabag', 'reject')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tolak (Kabag)
                        </button>
                      </>
                    )}
                    {canDireksiAct && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecision('direksi', 'approve')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Setujui Direksi (Final)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecision('direksi', 'reject')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 px-3.5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tolak (Direksi)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}

            {canDelete && (
              <div className="flex justify-end pt-1">
                {!confirmDelete ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Dokumen
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Yakin hapus dokumen ini?</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete()}
                      className="rounded-md bg-red-700 text-white px-2.5 py-1 font-semibold hover:bg-red-800 cursor-pointer"
                    >
                      Ya, Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
