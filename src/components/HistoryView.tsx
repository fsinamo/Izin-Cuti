import React, { useMemo, useState } from 'react';
import { Search, Printer, FileSpreadsheet, FileText } from 'lucide-react';
import type { EmployeePublic, LeavePermitRequest, RequestStatus, RequestType } from '../types.ts';
import { formatDateID, getStatusLabel, getStatusTextClass } from '../utils/format.ts';
import { exportRequestsToExcel, exportRequestsToPDF } from '../utils/exportReports.ts';

interface HistoryViewProps {
  requests: LeavePermitRequest[];
  currentUser: EmployeePublic;
  departments: string[];
  companyName: string;
  companyAddress: string;
  onSelectRequest: (req: LeavePermitRequest) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  requests,
  currentUser,
  departments,
  companyName,
  companyAddress,
  onSelectRequest,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | RequestType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState<string>(String(new Date().getFullYear()));

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([String(new Date().getFullYear())]);
    requests.forEach((r) => {
      if (r.tanggalPengajuan) yrs.add(r.tanggalPengajuan.slice(0, 4));
      if (r.tanggalMulai) yrs.add(r.tanggalMulai.slice(0, 4));
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [requests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (typeFilter !== 'all' && r.jenis !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (deptFilter !== 'all' && r.bagian !== deptFilter) return false;
      if (
        yearFilter !== 'all' &&
        !r.tanggalMulai.startsWith(yearFilter) &&
        !r.tanggalPengajuan.startsWith(yearFilter)
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.noPengajuan} ${r.namaKaryawan} ${r.nik} ${r.bagian} ${r.jabatan} ${r.keperluan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, search, typeFilter, statusFilter, deptFilter, yearFilter]);

  const canFilterDept =
    currentUser.role === 'admin' ||
    currentUser.role === 'direksi' ||
    currentUser.role === 'payroll';

  const filterDesc = `Tahun: ${yearFilter === 'all' ? 'Semua' : yearFilter} · Jenis: ${
    typeFilter === 'all' ? 'Cuti & Izin' : typeFilter.toUpperCase()
  } · Status: ${statusFilter === 'all' ? 'Semua' : getStatusLabel(statusFilter)}`;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
            Riwayat Pengajuan Izin & Cuti
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
            Menampilkan <span className="font-semibold text-slate-700 tabular-nums">{filtered.length}</span> dokumen sesuai filter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportRequestsToExcel(
                filtered,
                'Riwayat Pengajuan',
                `Laporan_Izin_Cuti_${yearFilter}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportRequestsToPDF(
                filtered,
                companyName,
                companyAddress,
                'Laporan Riwayat Pengajuan Izin & Cuti',
                filterDesc,
                `Laporan_Izin_Cuti_${yearFilter}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. pengajuan, nama, NIK, atau keperluan..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'cuti', 'izin'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                typeFilter === t
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'all' ? 'Semua' : t === 'cuti' ? 'Cuti' : 'Izin'}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | RequestStatus)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Status</option>
          <option value="menunggu_kabag">Menunggu Kabag</option>
          <option value="menunggu_direksi">Menunggu Direksi</option>
          <option value="disetujui">Disetujui</option>
          <option value="ditolak_kabag">Ditolak Kabag</option>
          <option value="ditolak_direksi">Ditolak Direksi</option>
        </select>

        {canFilterDept && (
          <select
            aria-label="Filter bagian"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Bagian</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter tahun"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 tabular-nums"
        >
          <option value="all">Semua Tahun</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              Tahun {yr}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">No. Pengajuan</th>
                <th className="py-3 px-4 whitespace-nowrap">Jenis</th>
                <th className="py-3 px-4 whitespace-nowrap">Karyawan</th>
                <th className="py-3 px-4 whitespace-nowrap">Pelaksanaan</th>
                <th className="py-3 px-4 whitespace-nowrap">Durasi</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                    Tidak ada pengajuan izin atau cuti yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr
                    key={req.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {req.noPengajuan}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {formatDateID(req.tanggalPengajuan, true)}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900">
                        {req.jenis === 'cuti' ? 'Cuti' : 'Izin'}
                      </div>
                      {req.jenis === 'izin' && req.tipeIzin && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{req.tipeIzin}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {req.namaKaryawan}
                      </div>
                      <div className="text-[11px] text-slate-500 whitespace-nowrap mt-0.5">
                        {req.bagian} · {req.jabatan}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700 tabular-nums">
                      {req.jenis === 'cuti' ? (
                        <>
                          {formatDateID(req.tanggalMulai, true)}
                          {req.tanggalSelesai && req.tanggalSelesai !== req.tanggalMulai
                            ? ` – ${formatDateID(req.tanggalSelesai, true)}`
                            : ''}
                        </>
                      ) : (
                        <>
                          <div>{formatDateID(req.tanggalMulai, true)}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {req.jamMulai}
                            {req.jamSelesai ? ` - ${req.jamSelesai}` : ''} WIB
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-900 tabular-nums">
                      {req.jenis === 'cuti' ? `${req.lamaCuti} Hari` : req.lamaIzin || '-'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      <span className={getStatusTextClass(req.status)}>
                        {getStatusLabel(req.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectRequest(req)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Lihat / Cetak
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
