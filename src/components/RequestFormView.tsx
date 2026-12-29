import React, { useEffect, useRef, useState } from 'react';
import { Send, Eraser, AlertCircle, CheckCircle2 } from 'lucide-react';
import type {
  EmployeePublic,
  LeaveBalanceRow,
  LeavePermitRequest,
  PermitCategory,
  RequestType,
} from '../types.ts';
import {
  calculateDaysInclusive,
  calculateTimeDurationLabel,
  todayISO,
} from '../utils/format.ts';

interface RequestFormViewProps {
  mode: RequestType;
  currentUser: EmployeePublic;
  employees: EmployeePublic[];
  leaveBalances: LeaveBalanceRow[];
  apiFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
  onCreated: (req: LeavePermitRequest) => void;
}

const PERMIT_CATEGORIES: PermitCategory[] = [
  'Izin Pulang Awal',
  'Izin Keluar Sementara',
  'Izin Terlambat',
  'Izin Tidak Masuk',
];

export const RequestFormView: React.FC<RequestFormViewProps> = ({
  mode,
  currentUser,
  employees,
  leaveBalances,
  apiFetch,
  onCreated,
}) => {
  const isCuti = mode === 'cuti';
  const [noPengajuan, setNoPengajuan] = useState('');
  const [employeeId, setEmployeeId] = useState(currentUser.id);
  const [tanggalPengajuan, setTanggalPengajuan] = useState(todayISO());
  const [tanggalMulai, setTanggalMulai] = useState(todayISO());
  const [tanggalSelesai, setTanggalSelesai] = useState(todayISO());
  const [lamaCuti, setLamaCuti] = useState(1);
  const [tipeIzin, setTipeIzin] = useState<PermitCategory>('Izin Pulang Awal');
  const [jamMulai, setJamMulai] = useState('13:00');
  const [jamSelesai, setJamSelesai] = useState('15:00');
  const [lamaIzin, setLamaIzin] = useState('2 Jam');
  const [keperluan, setKeperluan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Signature pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasSignature, setHasSignature] = useState(false);

  const selectedEmployee =
    employees.find((e) => e.id === employeeId) || currentUser;

  const leaveYear = new Date(`${tanggalMulai || todayISO()}T00:00:00`).getFullYear() || new Date().getFullYear();
  const balance = leaveBalances.find((b) => b.employeeId === selectedEmployee.id);
  const availableDays = balance
    ? Math.max(0, balance.sisaCuti - balance.cutiPending)
    : selectedEmployee.kuotaCutiTahunan;

  // Fetch auto-generated next request number
  useEffect(() => {
    let active = true;
    void apiFetch<{ noPengajuan: string }>(
      `/api/requests/next-number?jenis=${mode}&tanggal=${tanggalPengajuan}`
    )
      .then((res) => {
        if (active) setNoPengajuan(res.noPengajuan);
      })
      .catch(() => {
        // leave current
      });
    return () => {
      active = false;
    };
  }, [mode, tanggalPengajuan, apiFetch]);

  // Auto-calculate leave days
  useEffect(() => {
    if (isCuti) {
      const days = calculateDaysInclusive(tanggalMulai, tanggalSelesai);
      setLamaCuti(days > 0 ? days : 1);
    }
  }, [isCuti, tanggalMulai, tanggalSelesai]);

  // Auto-calculate permit duration
  useEffect(() => {
    if (!isCuti) {
      const label = calculateTimeDurationLabel(jamMulai, jamSelesai);
      if (label) setLamaIzin(label);
    }
  }, [isCuti, jamMulai, jamSelesai]);

  // Reset form errors when switching tab
  useEffect(() => {
    setError('');
    setSuccessMsg('');
    setKeperluan('');
    clearSignature();
  }, [mode]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasSignature(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (isCuti && lamaCuti > availableDays) {
      setError(`Sisa cuti tahun ${leaveYear} tidak mencukupi (tersedia ${availableDays} hari).`);
      return;
    }

    const signatureData =
      hasSignature && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : '';

    setSubmitting(true);
    try {
      const payload = {
        jenis: mode,
        noPengajuan,
        employeeId,
        tanggalPengajuan,
        tanggalMulai,
        tanggalSelesai: isCuti ? tanggalSelesai : tanggalMulai,
        lamaCuti: isCuti ? lamaCuti : 0,
        jamMulai: isCuti ? '' : jamMulai,
        jamSelesai: isCuti ? '' : jamSelesai,
        lamaIzin: isCuti ? '' : lamaIzin,
        tipeIzin: isCuti ? '' : tipeIzin,
        keperluan: keperluan.trim(),
        signatureData,
      };
      const res = await apiFetch<{ request: LeavePermitRequest }>('/api/requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccessMsg(`Pengajuan ${res.request.noPengajuan} berhasil dikirim dan notifikasi telah diteruskan.`);
      setKeperluan('');
      clearSignature();
      onCreated(res.request);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
            {isCuti ? 'Form Pengajuan Cuti' : 'Form Pengajuan Izin'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
            {isCuti
              ? 'Setelah diajukan, dokumen akan diteruskan ke Kepala Bagian dan Direksi secara real-time.'
              : 'Lengkapi jadwal jam izin atau keterlambatan untuk persetujuan Kepala Bagian dan Direksi.'}
          </p>
        </div>
        {isCuti && (
          <div className="sm:text-right">
            <div className="text-[11px] sm:text-xs text-slate-500">Sisa Cuti Tersedia ({leaveYear})</div>
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-slate-900">
              {availableDays} <span className="text-xs sm:text-sm font-normal text-slate-500">hari</span>
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-8 space-y-4 sm:space-y-6"
      >
        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Section 1: Header Dokumen */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="req-no" className="block text-xs font-semibold text-slate-700 mb-1.5">
              No. Pengajuan
            </label>
            <input
              id="req-no"
              type="text"
              value={noPengajuan}
              onChange={(e) => setNoPengajuan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              required
            />
          </div>
          <div>
            <label htmlFor="req-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tanggal Pengajuan
            </label>
            <input
              id="req-date"
              type="date"
              value={tanggalPengajuan}
              onChange={(e) => setTanggalPengajuan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              required
            />
          </div>
        </div>

        {/* Section 2: Data Karyawan */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="req-emp" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Karyawan
            </label>
            {currentUser.role === 'admin' ? (
              <select
                id="req-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              >
                {employees
                  .filter((e) => e.aktif)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nama} ({emp.nik})
                    </option>
                  ))}
              </select>
            ) : (
              <input
                id="req-emp"
                type="text"
                readOnly
                value={`${selectedEmployee.nama} (${selectedEmployee.nik})`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
              />
            )}
          </div>
          <div>
            <label htmlFor="req-bagian" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Bagian
            </label>
            <input
              id="req-bagian"
              type="text"
              readOnly
              value={selectedEmployee.bagian}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
            />
          </div>
          <div>
            <label htmlFor="req-jabatan" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jabatan
            </label>
            <input
              id="req-jabatan"
              type="text"
              readOnly
              value={selectedEmployee.jabatan}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
            />
          </div>
        </div>

        {/* Section 3: Jadwal */}
        {isCuti ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="cuti-mulai" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Cuti (Mulai)
              </label>
              <input
                id="cuti-mulai"
                type="date"
                value={tanggalMulai}
                onChange={(e) => {
                  const val = e.target.value;
                  setTanggalMulai(val);
                  if (tanggalSelesai < val) setTanggalSelesai(val);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                required
              />
            </div>
            <div>
              <label htmlFor="cuti-selesai" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sampai Tanggal
              </label>
              <input
                id="cuti-selesai"
                type="date"
                min={tanggalMulai}
                value={tanggalSelesai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                required
              />
            </div>
            <div>
              <label htmlFor="cuti-lama" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lama Cuti (Hari Kerja)
              </label>
              <input
                id="cuti-lama"
                type="number"
                min={1}
                max={365}
                value={lamaCuti}
                onChange={(e) => setLamaCuti(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                required
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="izin-kategori" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jenis Izin
              </label>
              <select
                id="izin-kategori"
                value={tipeIzin}
                onChange={(e) => setTipeIzin(e.target.value as PermitCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              >
                {PERMIT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="izin-tgl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Izin
              </label>
              <input
                id="izin-tgl"
                type="date"
                value={tanggalMulai}
                onChange={(e) => {
                  setTanggalMulai(e.target.value);
                  setTanggalSelesai(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                required
              />
            </div>
            <div>
              <label htmlFor="izin-jam-mulai" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jam Izin / Pulang
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="izin-jam-mulai"
                  type="time"
                  value={jamMulai}
                  onChange={(e) => setJamMulai(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  required
                />
                <span className="text-xs text-slate-400">s/d</span>
                <input
                  type="time"
                  aria-label="Jam selesai izin"
                  value={jamSelesai}
                  onChange={(e) => setJamSelesai(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="izin-lama" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lama Izin / Terlambat
              </label>
              <input
                id="izin-lama"
                type="text"
                value={lamaIzin}
                onChange={(e) => setLamaIzin(e.target.value)}
                placeholder="Contoh: 2 Jam 30 Menit"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                required
              />
            </div>
          </div>
        )}

        {/* Section 4: Keperluan */}
        <div className="pt-2 border-t border-slate-100">
          <label htmlFor="req-keperluan" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Keperluan / Alasan
          </label>
          <textarea
            id="req-keperluan"
            rows={3}
            required
            value={keperluan}
            onChange={(e) => setKeperluan(e.target.value)}
            placeholder={
              isCuti
                ? 'Jelaskan keperluan pengajuan cuti Anda...'
                : 'Jelaskan alasan izin, pulang awal, atau keterlambatan...'
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>

        {/* Section 5: Signature Pad */}
        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Tanda Tangan Pemohon (opsional, untuk tampilan cetak)
            </label>
            <button
              type="button"
              onClick={clearSignature}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Bersihkan
            </button>
          </div>
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 overflow-hidden">
            <canvas
              ref={canvasRef}
              width={560}
              height={130}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-32 touch-none cursor-crosshair block"
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Alur tanda tangan: 1) {selectedEmployee.nama} (Pemohon) · 2) Kepala Bagian · 3) Direksi
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Mengirim Pengajuan...' : `Kirim Pengajuan ${isCuti ? 'Cuti' : 'Izin'}`}
          </button>
        </div>
      </form>
    </div>
  );
};
