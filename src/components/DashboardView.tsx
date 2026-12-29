import React from 'react';
import {
  CalendarPlus,
  Clock,
  ArrowRight,
  Printer,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import type {
  EmployeePublic,
  LeaveBalanceRow,
  LeavePermitRequest,
  NavTab,
} from '../types.ts';
import {
  formatDateID,
  getRoleLabel,
  getStatusLabel,
  getStatusTextClass,
} from '../utils/format.ts';
import { exportRequestsToExcel, exportRequestsToPDF } from '../utils/exportReports.ts';

interface DashboardViewProps {
  currentUser: EmployeePublic;
  requests: LeavePermitRequest[];
  leaveBalances: LeaveBalanceRow[];
  employeesCount: number;
  companyName: string;
  companyAddress: string;
  onNavigate: (tab: NavTab) => void;
  onSelectRequest: (req: LeavePermitRequest) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  requests,
  leaveBalances,
  employeesCount,
  companyName,
  companyAddress,
  onNavigate,
  onSelectRequest,
}) => {
  const year = new Date().getFullYear();
  const myBalance = leaveBalances.find((b) => b.employeeId === currentUser.id);
  const yearReqs = requests.filter(
    (r) => r.tanggalPengajuan.startsWith(`${year}-`) || r.tanggalMulai.startsWith(`${year}-`)
  );

  const pendingForAction = requests.filter((r) => {
    if (currentUser.role === 'kepala_bagian') {
      return (
        r.status === 'menunggu_kabag' &&
        r.bagian.toLowerCase() === currentUser.bagian.toLowerCase()
      );
    }
    if (currentUser.role === 'direksi') {
      return r.status === 'menunggu_direksi';
    }
    if (currentUser.role === 'admin') {
      return r.status === 'menunggu_kabag' || r.status === 'menunggu_direksi';
    }
    return false;
  });

  const approvedCount = yearReqs.filter((r) => r.status === 'disetujui').length;
  const pendingAllCount = yearReqs.filter(
    (r) => r.status === 'menunggu_kabag' || r.status === 'menunggu_direksi'
  ).length;
  const cutiDisetujuiHari = yearReqs
    .filter((r) => r.jenis === 'cuti' && r.status === 'disetujui')
    .reduce((sum, r) => sum + Number(r.lamaCuti || 0), 0);

  const recentRequests = requests.slice(0, 6);
  const isExecutiveOrPayroll =
    currentUser.role === 'admin' ||
    currentUser.role === 'direksi' ||
    currentUser.role === 'payroll';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-500">
            {getRoleLabel(currentUser.role)} · {currentUser.bagian}
          </p>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            Selamat datang, {currentUser.nama}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('form_cuti')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold px-3 sm:px-4 py-2 sm:py-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Ajukan Cuti
          </button>
          <button
            type="button"
            onClick={() => onNavigate('form_izin')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3 sm:px-4 py-2 sm:py-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            Ajukan Izin
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Sisa Cuti ({year})
          </div>
          <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {myBalance ? myBalance.sisaCuti : currentUser.kuotaCutiTahunan}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500">
              / {myBalance ? myBalance.kuotaTahunan : currentUser.kuotaCutiTahunan} hr
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            Terpakai {myBalance?.cutiTerpakai || 0} · Pending {myBalance?.cutiPending || 0}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Menunggu Proses
          </div>
          <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-amber-700">
              {pendingForAction.length > 0 ? pendingForAction.length : pendingAllCount}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500">dok</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {pendingForAction.length > 0
              ? 'Perlu persetujuan Anda'
              : `Antrean tahun ${year}`}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Disetujui ({year})
          </div>
          <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-emerald-700">
              {approvedCount}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500">dok</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            Total {cutiDisetujuiHari} hari cuti
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            {isExecutiveOrPayroll ? 'Karyawan Aktif' : `Izin Disetujui (${year})`}
          </div>
          <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {isExecutiveOrPayroll ? employeesCount : myBalance?.totalIzin || 0}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500">
              {isExecutiveOrPayroll ? 'orang' : 'kali'}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {isExecutiveOrPayroll ? 'Data Master Aktif' : 'Pulang awal & terlambat'}
          </div>
        </div>
      </div>

      {/* Pending Action Queue for Approvers */}
      {pendingForAction.length > 0 && (
        <div className="bg-white rounded-xl border border-amber-200 overflow-hidden">
          <div className="px-5 py-3.5 bg-amber-50/70 border-b border-amber-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Pengajuan Menunggu Tanda Tangan Anda ({pendingForAction.length})
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Klik dokumen untuk meninjau rincian dan menandatangani persetujuan atau penolakan.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingForAction.map((req) => (
              <div
                key={req.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900">{req.noPengajuan}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-medium text-slate-700">{req.namaKaryawan}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500">{req.bagian}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 truncate max-w-xl">
                    {req.jenis === 'cuti'
                      ? `Cuti ${req.lamaCuti} hari (${formatDateID(req.tanggalMulai, true)} – ${formatDateID(req.tanggalSelesai, true)})`
                      : `${req.tipeIzin || 'Izin'} (${formatDateID(req.tanggalMulai, true)}, ${req.lamaIzin})`}
                    {' — '}
                    {req.keperluan}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectRequest(req)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Tinjau & Proses
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Submissions Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Pengajuan Terbaru</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses cepat untuk mencetak dokumen atau mengekspor laporan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportRequestsToExcel(yearReqs, `Laporan ${year}`, `Laporan_Izin_Cuti_${year}.xlsx`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Excel
            </button>
            <button
              type="button"
              onClick={() =>
                exportRequestsToPDF(
                  yearReqs,
                  companyName,
                  companyAddress,
                  `Laporan Izin & Cuti Tahun ${year}`,
                  `Ringkasan tahun ${year}`,
                  `Laporan_Izin_Cuti_${year}.pdf`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-700" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => onNavigate('riwayat')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] px-2 cursor-pointer"
            >
              Lihat Semua
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5 whitespace-nowrap">No. Pengajuan</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Karyawan</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Jenis & Durasi</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-5 text-right whitespace-nowrap">Dokumen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    Belum ada data pengajuan. Mulai dengan klik tombol Ajukan Cuti atau Ajukan Izin.
                  </td>
                </tr>
              ) : (
                recentRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                      {req.noPengajuan}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      <div className="font-semibold text-slate-900">{req.namaKaryawan}</div>
                      <div className="text-[11px] text-slate-500">{req.bagian}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700 tabular-nums">
                      {req.jenis === 'cuti' ? `Cuti · ${req.lamaCuti} hari` : `Izin · ${req.lamaIzin}`}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      <span className={getStatusTextClass(req.status)}>
                        {getStatusLabel(req.status)}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectRequest(req)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        Cetak
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
