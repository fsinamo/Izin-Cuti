export type UserRole =
  | 'admin'
  | 'karyawan'
  | 'kepala_bagian'
  | 'direksi'
  | 'payroll';

export type RequestType = 'cuti' | 'izin';

export type RequestStatus =
  | 'menunggu_kabag'
  | 'menunggu_direksi'
  | 'disetujui'
  | 'ditolak_kabag'
  | 'ditolak_direksi';

export type ApprovalStepStatus = 'menunggu' | 'disetujui' | 'ditolak';

export type PermitCategory =
  | 'Izin Pulang Awal'
  | 'Izin Keluar Sementara'
  | 'Izin Terlambat'
  | 'Izin Tidak Masuk';

export interface EmployeePublic {
  id: string;
  nik: string;
  username: string;
  nama: string;
  jabatan: string;
  bagian: string;
  role: UserRole;
  kuotaCutiTahunan: number;
  email: string;
  telepon: string;
  aktif: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicantSignature {
  nama: string;
  waktu: string;
  signatureData?: string;
}

export interface ApproverSignature {
  nama: string;
  userId: string;
  status: ApprovalStepStatus;
  catatan: string;
  waktu: string;
}

export interface LeavePermitRequest {
  id: string;
  noPengajuan: string;
  jenis: RequestType;
  tanggalPengajuan: string;
  employeeId: string;
  namaKaryawan: string;
  nik: string;
  jabatan: string;
  bagian: string;
  // Khusus Cuti
  tanggalMulai: string;
  tanggalSelesai: string;
  lamaCuti: number;
  // Khusus Izin
  jamMulai: string;
  jamSelesai: string;
  lamaIzin: string;
  tipeIzin: PermitCategory | '';
  keperluan: string;
  status: RequestStatus;
  ttdPemohon: ApplicantSignature;
  ttdKabag: ApproverSignature;
  ttdDireksi: ApproverSignature;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  targetUserIds: string[];
  targetRoles: UserRole[];
  targetBagian: string;
  judul: string;
  pesan: string;
  requestId: string;
  noPengajuan: string;
  jenis: RequestType | '';
  tipe: 'info' | 'success' | 'warning' | 'error';
  readBy: string[];
  createdAt: string;
}

export interface LeaveBalanceRow {
  employeeId: string;
  nik: string;
  nama: string;
  jabatan: string;
  bagian: string;
  role: UserRole;
  tahun: number;
  kuotaTahunan: number;
  cutiTerpakai: number;
  cutiPending: number;
  sisaCuti: number;
  totalIzin: number;
}

export interface SheetsConfigPublic {
  companyName: string;
  companyAddress: string;
  webAppUrl: string;
  hasSyncToken: boolean;
  autoSync: boolean;
  lastSyncAt: string;
  lastSyncStatus: 'idle' | 'ok' | 'error';
  lastSyncMessage: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
}

export interface AppBootstrapData {
  user: EmployeePublic;
  company: {
    companyName: string;
    companyAddress: string;
    webAppUrlConfigured: boolean;
    webAppUrl: string;
  };
  departments: string[];
  employees: EmployeePublic[];
  requests: LeavePermitRequest[];
  notifications: AppNotification[];
  leaveBalances: LeaveBalanceRow[];
  sheetsConfig: SheetsConfigPublic;
}

export type NavTab =
  | 'dashboard'
  | 'form_cuti'
  | 'form_izin'
  | 'riwayat'
  | 'saldo_cuti'
  | 'karyawan'
  | 'integrasi'
  | 'profil';
