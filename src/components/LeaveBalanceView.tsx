import React, { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { LeaveBalanceRow } from '../types.ts';
import { getRoleLabel } from '../utils/format.ts';
import { exportLeaveBalancesToExcel, exportLeaveBalancesToPDF } from '../utils/exportReports.ts';

interface LeaveBalanceViewProps {
  balances: LeaveBalanceRow[];
  selectedYear: number;
  onYearChange: (year: number) => void;
  companyName: string;
  companyAddress: string;
}

export const LeaveBalanceView: React.FC<LeaveBalanceViewProps> = ({
  balances,
  selectedYear,
  onYearChange,
  companyName,
  companyAddress,
}) => {
  const currentYear = new Date().getFullYear();
  const years = [currentYear + 1, currentYear, currentYear - 1, currentYear - 2];
  const [search, setSearch] = useState('');

  const filtered = balances.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${b.nik} ${b.nama} ${b.bagian} ${b.jabatan}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
            Rekap Sisa Cuti Tahunan
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
            Perhitungan otomatis setiap tahun: Kuota Tahunan dikurangi total cuti yang telah disetujui Direksi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih tahun perhitungan cuti"
            value={selectedYear}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 tabular-nums"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              exportLeaveBalancesToExcel(
                filtered,
                selectedYear,
                `Rekap_Sisa_Cuti_${selectedYear}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportLeaveBalancesToPDF(
                filtered,
                companyName,
                companyAddress,
                selectedYear,
                `Rekap_Sisa_Cuti_${selectedYear}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {balances.length > 3 && (
        <div className="max-w-sm">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama karyawan atau bagian..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
          />
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Karyawan</th>
                <th className="py-3 px-4 whitespace-nowrap">Bagian</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Kuota</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Terpakai</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Menunggu</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Sisa Cuti</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Izin Disetujui</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => {
                const ratio = b.kuotaTahunan > 0 ? Math.min(100, (b.cutiTerpakai / b.kuotaTahunan) * 100) : 0;
                return (
                  <tr key={b.employeeId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">{b.nama}</div>
                      <div className="text-[11px] text-slate-500 whitespace-nowrap mt-0.5">
                        {b.nik} · {getRoleLabel(b.role)}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700">
                      <div>{b.bagian}</div>
                      <div className="text-[11px] text-slate-500">{b.jabatan}</div>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-700">
                      {b.kuotaTahunan} hari
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-900 font-medium">
                      {b.cutiTerpakai} hari
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-amber-700">
                      {b.cutiPending} hari
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <div className="text-sm font-bold text-slate-900">{b.sisaCuti} hari</div>
                      <div className="w-20 ml-auto h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-[#1D4ED8] rounded-full"
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-600">
                      {b.totalIzin} kali
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
