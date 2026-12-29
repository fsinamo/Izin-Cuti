import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import type { LeaveBalanceRow, LeavePermitRequest } from '../types.ts';
import { formatDateID, getRoleLabel, getStatusLabel } from './format.ts';

async function triggerExcelDownload(
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31));

  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const r of rows) {
    ws.addRow(r);
  }

  headers.forEach((h, idx) => {
    const col = ws.getColumn(idx + 1);
    const maxLen = Math.max(
      h.length,
      ...rows.map((r) => String(r[idx] ?? '').length)
    );
    col.width = Math.min(Math.max(maxLen + 3, 12), 42);
  });

  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRequestsToExcel(
  requests: LeavePermitRequest[],
  title: string,
  filename: string
): void {
  const headers = [
    'No',
    'No. Pengajuan',
    'Jenis',
    'Tanggal Pengajuan',
    'NIK',
    'Nama Karyawan',
    'Jabatan',
    'Bagian',
    'Tanggal Cuti / Izin',
    'Jam Izin / Pulang',
    'Lama Cuti / Izin',
    'Keperluan',
    'Status',
    'Kepala Bagian',
    'Direksi',
  ];
  const rows = requests.map((r, i) => [
    i + 1,
    r.noPengajuan,
    r.jenis === 'cuti' ? 'Cuti' : `Izin (${r.tipeIzin || 'Izin'})`,
    formatDateID(r.tanggalPengajuan, true),
    r.nik,
    r.namaKaryawan,
    r.jabatan,
    r.bagian,
    r.jenis === 'cuti'
      ? `${formatDateID(r.tanggalMulai, true)} s/d ${formatDateID(r.tanggalSelesai, true)}`
      : formatDateID(r.tanggalMulai, true),
    r.jenis === 'izin' ? `${r.jamMulai}${r.jamSelesai ? ` - ${r.jamSelesai}` : ''}` : '-',
    r.jenis === 'cuti' ? `${r.lamaCuti} Hari` : r.lamaIzin || '-',
    r.keperluan,
    getStatusLabel(r.status),
    r.ttdKabag.nama || '-',
    r.ttdDireksi.nama || '-',
  ]);
  void triggerExcelDownload(title, headers, rows, filename);
}

export function exportRequestsToPDF(
  requests: LeavePermitRequest[],
  companyName: string,
  companyAddress: string,
  reportTitle: string,
  filterSummary: string,
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(companyName, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 90, 105);
  doc.text(companyAddress, 14, 20);

  doc.setDrawColor(200, 208, 220);
  doc.line(14, 23, 283, 23);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(reportTitle, 14, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${filterSummary}  |  Total Dokumen: ${requests.length}  |  Dicetak: ${formatDateID(new Date().toISOString())}`,
    14,
    35
  );

  autoTable(doc, {
    startY: 39,
    head: [[
      'No',
      'No. Pengajuan',
      'Jenis',
      'Tgl Ajuan',
      'Nama Karyawan',
      'Bagian / Jabatan',
      'Pelaksanaan',
      'Durasi',
      'Keperluan',
      'Status',
    ]],
    body: requests.map((r, idx) => [
      String(idx + 1),
      r.noPengajuan,
      r.jenis === 'cuti' ? 'Cuti' : 'Izin',
      formatDateID(r.tanggalPengajuan, true),
      `${r.namaKaryawan}\n(${r.nik})`,
      `${r.bagian}\n${r.jabatan}`,
      r.jenis === 'cuti'
        ? `${formatDateID(r.tanggalMulai, true)} s/d\n${formatDateID(r.tanggalSelesai, true)}`
        : `${formatDateID(r.tanggalMulai, true)}\n${r.jamMulai}${r.jamSelesai ? ` - ${r.jamSelesai}` : ''}`,
      r.jenis === 'cuti' ? `${r.lamaCuti} Hari` : r.lamaIzin || '-',
      r.keperluan,
      getStatusLabel(r.status),
    ]),
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 32 },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 21 },
      4: { cellWidth: 32 },
      5: { cellWidth: 34 },
      6: { cellWidth: 32 },
      7: { cellWidth: 20 },
      8: { cellWidth: 50 },
      9: { cellWidth: 25 },
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(filename);
}

export function exportLeaveBalancesToExcel(
  balances: LeaveBalanceRow[],
  year: number,
  filename: string
): void {
  const headers = [
    'No',
    'NIK',
    'Nama Karyawan',
    'Jabatan',
    'Bagian',
    'Hak Akses',
    'Tahun',
    'Kuota Tahunan (Hari)',
    'Cuti Terpakai (Hari)',
    'Cuti Menunggu (Hari)',
    'Sisa Cuti (Hari)',
    'Total Izin Disetujui',
  ];
  const rows = balances.map((b, i) => [
    i + 1,
    b.nik,
    b.nama,
    b.jabatan,
    b.bagian,
    getRoleLabel(b.role),
    b.tahun,
    b.kuotaTahunan,
    b.cutiTerpakai,
    b.cutiPending,
    b.sisaCuti,
    b.totalIzin,
  ]);
  void triggerExcelDownload(`Saldo Cuti ${year}`, headers, rows, filename);
}

export function exportLeaveBalancesToPDF(
  balances: LeaveBalanceRow[],
  companyName: string,
  companyAddress: string,
  year: number,
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(companyName, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(companyAddress, 14, 20);
  doc.line(14, 23, 196, 23);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(`Rekapitulasi Sisa Cuti Tahunan — Tahun ${year}`, 14, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Dicetak: ${formatDateID(new Date().toISOString())}  |  Jumlah Karyawan: ${balances.length}`,
    14,
    35
  );

  autoTable(doc, {
    startY: 39,
    head: [['No', 'NIK', 'Nama Karyawan', 'Bagian', 'Kuota', 'Terpakai', 'Pending', 'Sisa', 'Izin']],
    body: balances.map((b, i) => [
      String(i + 1),
      b.nik,
      `${b.nama}\n${b.jabatan}`,
      b.bagian,
      `${b.kuotaTahunan} hr`,
      `${b.cutiTerpakai} hr`,
      `${b.cutiPending} hr`,
      `${b.sisaCuti} hr`,
      `${b.totalIzin}x`,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
      8: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  doc.save(filename);
}
