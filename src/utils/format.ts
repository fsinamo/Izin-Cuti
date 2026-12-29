import type { RequestStatus, UserRole } from '../types.ts';

const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const BULAN_PENDEK = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatDateID(isoDate: string, short = false): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return isoDate;
  const months = short ? BULAN_PENDEK : BULAN_ID;
  return `${day} ${months[monthIdx]} ${year}`;
}

export function formatDateTimeID(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const mon = BULAN_PENDEK[d.getMonth()];
  const yr = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hh}:${mm}`;
}

export function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  return formatDateID(iso, true);
}

export function calculateDaysInclusive(start: string, end: string): number {
  if (!start || !end) return 0;
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
  return Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

export function calculateTimeDurationLabel(start: string, end: string): string {
  if (!start || !end) return '';
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return '';
  const diffMin = eh * 60 + em - (sh * 60 + sm);
  if (diffMin <= 0) return '';
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours > 0 && mins > 0) return `${hours} Jam ${mins} Menit`;
  if (hours > 0) return `${hours} Jam`;
  return `${mins} Menit`;
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin HRD';
    case 'direksi':
      return 'Direksi';
    case 'kepala_bagian':
      return 'Kepala Bagian';
    case 'payroll':
      return 'Bagian Payroll';
    case 'karyawan':
      return 'Karyawan';
    default:
      return role;
  }
}

export function getStatusLabel(status: RequestStatus): string {
  switch (status) {
    case 'menunggu_kabag':
      return 'Menunggu Kabag';
    case 'menunggu_direksi':
      return 'Menunggu Direksi';
    case 'disetujui':
      return 'Disetujui';
    case 'ditolak_kabag':
      return 'Ditolak Kabag';
    case 'ditolak_direksi':
      return 'Ditolak Direksi';
    default:
      return status;
  }
}

export function getStatusTextClass(status: RequestStatus): string {
  switch (status) {
    case 'disetujui':
      return 'text-emerald-700 font-semibold';
    case 'menunggu_kabag':
    case 'menunggu_direksi':
      return 'text-amber-700 font-semibold';
    case 'ditolak_kabag':
    case 'ditolak_direksi':
      return 'text-red-700 font-semibold';
    default:
      return 'text-slate-600 font-medium';
  }
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
