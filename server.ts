import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  EmployeePublic,
  LeavePermitRequest,
  AppNotification,
  LeaveBalanceRow,
  RequestType,
  UserRole,
  SheetsConfigPublic,
  PermitCategory,
} from './src/types.ts';

dotenv.config();

const IS_VERCEL = Boolean(process.env.VERCEL);
const PORT = Number(process.env.PORT || 3000);
const BUNDLED_DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'simacuti-data')
  : BUNDLED_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const BUNDLED_DB_FILE = path.join(BUNDLED_DATA_DIR, 'db.json');
const BUNDLED_CONFIG_FILE = path.join(BUNDLED_DATA_DIR, 'config.json');
const APPS_SCRIPT_FILE = path.resolve(process.cwd(), 'google-apps-script', 'Code.gs');

interface StoredEmployee extends EmployeePublic {
  passwordHash: string;
}

interface StoredConfig {
  companyName: string;
  companyAddress: string;
  webAppUrl: string;
  syncToken: string;
  autoSync: boolean;
  lastSyncAt: string;
  lastSyncStatus: 'idle' | 'ok' | 'error';
  lastSyncMessage: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
}

interface StoredDB {
  employees: StoredEmployee[];
  requests: LeavePermitRequest[];
  notifications: AppNotification[];
}

interface AuthRequest extends Request {
  authUser?: StoredEmployee;
  authToken?: string;
}

const VALID_ROLES: UserRole[] = ['admin', 'karyawan', 'kepala_bagian', 'direksi', 'payroll'];
const DEFAULT_DEPARTMENTS = [
  'Manajemen',
  'HRD & Umum',
  'Operasional',
  'Keuangan & Payroll',
  'Teknologi Informasi',
  'Pemasaran',
  'Logistik',
];

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32);
const revokedJtis = new Map<string, number>();

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const envSyncToken = process.env.GOOGLE_SCRIPT_SYNC_TOKEN?.trim();
  if (envSyncToken) {
    return crypto.createHmac('sha256', envSyncToken).update('simacuti-session-key-v1').digest();
  }
  // Derive a consistent server-only key across serverless instances from active admin password hashes
  if (Array.isArray(db?.employees) && db.employees.length > 0) {
    const adminHashes = db.employees
      .filter((e) => e.role === 'admin' && e.aktif && e.passwordHash)
      .map((e) => e.passwordHash)
      .sort()
      .join('|');
    if (adminHashes) {
      return crypto.createHash('sha256').update(`simacuti-v1::${adminHashes}`).digest();
    }
  }
  return FALLBACK_SESSION_SECRET;
}

function passwordTag(passwordHash: string): string {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 12);
}

function createSignedToken(user: StoredEmployee): string {
  const now = Date.now();
  const payload = {
    uid: user.id,
    pv: passwordTag(user.passwordHash),
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function verifySignedToken(
  token: string | undefined
): { uid: string; pv: string; jti: string; exp: number } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      uid?: string;
      pv?: string;
      jti?: string;
      exp?: number;
    };
    if (!payload.uid || !payload.pv || !payload.jti || typeof payload.exp !== 'number') {
      return null;
    }
    const now = Date.now();
    if (payload.exp < now) return null;
    const revokedExp = revokedJtis.get(payload.jti);
    if (revokedExp && revokedExp >= now) return null;
    return { uid: payload.uid, pv: payload.pv, jti: payload.jti, exp: payload.exp };
  } catch {
    return null;
  }
}

// Password hashing using scrypt with random salt
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function toPublicEmployee(emp: StoredEmployee): EmployeePublic {
  const { passwordHash: _omit, ...rest } = emp;
  return rest;
}

function ensureDataDir(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only fs errors in serverless environments
  }
}

function isValidAppsScriptUrl(rawUrl: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return true;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'script.google.com') return false;
    if (!parsed.pathname.startsWith('/macros/s/')) return false;
    return true;
  } catch {
    return false;
  }
}

function loadConfig(): StoredConfig {
  ensureDataDir();
  const envUrl = process.env.GOOGLE_SCRIPT_WEBAPP_URL || '';
  const envToken = process.env.GOOGLE_SCRIPT_SYNC_TOKEN || '';
  const defaults: StoredConfig = {
    companyName: 'PT Nusantara Karya Mandiri',
    companyAddress: 'Jl. Jenderal Sudirman Kav. 52-53, Jakarta Selatan',
    webAppUrl: envUrl && isValidAppsScriptUrl(envUrl) ? envUrl.trim() : '',
    syncToken: envToken,
    autoSync: true,
    lastSyncAt: '',
    lastSyncStatus: 'idle',
    lastSyncMessage: 'Belum disinkronkan dengan Google Sheets.',
    spreadsheetName: '',
    spreadsheetUrl: '',
  };
  const candidates = IS_VERCEL ? [CONFIG_FILE, BUNDLED_CONFIG_FILE] : [CONFIG_FILE];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const saved = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<StoredConfig>;
      const resolvedUrl =
        IS_VERCEL && defaults.webAppUrl
          ? defaults.webAppUrl
          : saved.webAppUrl || defaults.webAppUrl;
      const resolvedToken =
        IS_VERCEL && defaults.syncToken
          ? defaults.syncToken
          : saved.syncToken !== undefined
          ? saved.syncToken
          : defaults.syncToken;
      return {
        ...defaults,
        ...saved,
        webAppUrl: resolvedUrl,
        syncToken: resolvedToken,
      };
    } catch {
      // try next candidate
    }
  }
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(defaults, null, 2), 'utf-8');
  } catch {
    // ignore write failures on read-only fs
  }
  return defaults;
}

function saveConfig(next: StoredConfig): void {
  ensureDataDir();
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore write failures on read-only fs
  }
}

function toPublicConfig(c: StoredConfig): SheetsConfigPublic {
  return {
    companyName: c.companyName,
    companyAddress: c.companyAddress,
    webAppUrl: c.webAppUrl,
    hasSyncToken: Boolean(c.syncToken),
    autoSync: c.autoSync,
    lastSyncAt: c.lastSyncAt,
    lastSyncStatus: c.lastSyncStatus,
    lastSyncMessage: c.lastSyncMessage,
    spreadsheetName: c.spreadsheetName,
    spreadsheetUrl: c.spreadsheetUrl,
  };
}

function createInitialDB(): StoredDB {
  const now = new Date().toISOString();
  const currentYear = new Date().getFullYear();
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin';
  const defaultDemoPass = '123456';

  const employees: StoredEmployee[] = [
    {
      id: 'emp-admin',
      nik: 'ADM-001',
      username: 'admin',
      nama: 'Administrator HRD',
      jabatan: 'HR & System Administrator',
      bagian: 'HRD & Umum',
      role: 'admin',
      kuotaCutiTahunan: 12,
      email: 'admin@nusantarakarya.co.id',
      telepon: '0812-0000-0001',
      aktif: true,
      passwordHash: hashPassword(adminPassword),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-direksi',
      nik: 'DIR-001',
      username: 'direksi',
      nama: 'Hendra Wijaya',
      jabatan: 'Direktur Operasional',
      bagian: 'Manajemen',
      role: 'direksi',
      kuotaCutiTahunan: 12,
      email: 'hendra.wijaya@nusantarakarya.co.id',
      telepon: '0812-1100-0002',
      aktif: true,
      passwordHash: hashPassword(defaultDemoPass),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-kabag',
      nik: 'KBG-001',
      username: 'kabag',
      nama: 'Siti Rahmawati',
      jabatan: 'Kepala Bagian Operasional',
      bagian: 'Operasional',
      role: 'kepala_bagian',
      kuotaCutiTahunan: 12,
      email: 'siti.rahma@nusantarakarya.co.id',
      telepon: '0812-2200-0003',
      aktif: true,
      passwordHash: hashPassword(defaultDemoPass),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-payroll',
      nik: 'PAY-001',
      username: 'payroll',
      nama: 'Dewi Lestari',
      jabatan: 'Staf Senior Payroll',
      bagian: 'Keuangan & Payroll',
      role: 'payroll',
      kuotaCutiTahunan: 12,
      email: 'dewi.lestari@nusantarakarya.co.id',
      telepon: '0812-3300-0004',
      aktif: true,
      passwordHash: hashPassword(defaultDemoPass),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-budi',
      nik: 'KRY-001',
      username: 'budi',
      nama: 'Budi Santoso',
      jabatan: 'Staf Operasional Lapangan',
      bagian: 'Operasional',
      role: 'karyawan',
      kuotaCutiTahunan: 12,
      email: 'budi.santoso@nusantarakarya.co.id',
      telepon: '0812-4400-0005',
      aktif: true,
      passwordHash: hashPassword(defaultDemoPass),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const requests: LeavePermitRequest[] = [
    {
      id: 'req-seed-1',
      noPengajuan: `CUTI/${currentYear}/11/001`,
      jenis: 'cuti',
      tanggalPengajuan: `${currentYear}-11-05`,
      employeeId: 'emp-budi',
      namaKaryawan: 'Budi Santoso',
      nik: 'KRY-001',
      jabatan: 'Staf Operasional Lapangan',
      bagian: 'Operasional',
      tanggalMulai: `${currentYear}-11-12`,
      tanggalSelesai: `${currentYear}-11-14`,
      lamaCuti: 3,
      jamMulai: '',
      jamSelesai: '',
      lamaIzin: '',
      tipeIzin: '',
      keperluan: 'Keperluan keluarga di luar kota (pernikahan saudara kandung).',
      status: 'disetujui',
      ttdPemohon: {
        nama: 'Budi Santoso',
        waktu: `${currentYear}-11-05T08:30:00.000Z`,
      },
      ttdKabag: {
        nama: 'Siti Rahmawati',
        userId: 'emp-kabag',
        status: 'disetujui',
        catatan: 'Tugas operasional sudah didelegasikan.',
        waktu: `${currentYear}-11-05T10:15:00.000Z`,
      },
      ttdDireksi: {
        nama: 'Hendra Wijaya',
        userId: 'emp-direksi',
        status: 'disetujui',
        catatan: 'Disetujui, harap serah terima sebelum berangkat.',
        waktu: `${currentYear}-11-06T09:00:00.000Z`,
      },
      createdAt: `${currentYear}-11-05T08:30:00.000Z`,
      updatedAt: `${currentYear}-11-06T09:00:00.000Z`,
    },
    {
      id: 'req-seed-2',
      noPengajuan: `IZIN/${currentYear}/12/001`,
      jenis: 'izin',
      tanggalPengajuan: `${currentYear}-12-20`,
      employeeId: 'emp-budi',
      namaKaryawan: 'Budi Santoso',
      nik: 'KRY-001',
      jabatan: 'Staf Operasional Lapangan',
      bagian: 'Operasional',
      tanggalMulai: `${currentYear}-12-22`,
      tanggalSelesai: `${currentYear}-12-22`,
      lamaCuti: 0,
      jamMulai: '13:00',
      jamSelesai: '16:00',
      lamaIzin: '3 Jam',
      tipeIzin: 'Izin Pulang Awal',
      keperluan: 'Kontrol kesehatan rutin di rumah sakit.',
      status: 'menunggu_kabag',
      ttdPemohon: {
        nama: 'Budi Santoso',
        waktu: `${currentYear}-12-20T09:10:00.000Z`,
      },
      ttdKabag: {
        nama: '',
        userId: '',
        status: 'menunggu',
        catatan: '',
        waktu: '',
      },
      ttdDireksi: {
        nama: '',
        userId: '',
        status: 'menunggu',
        catatan: '',
        waktu: '',
      },
      createdAt: `${currentYear}-12-20T09:10:00.000Z`,
      updatedAt: `${currentYear}-12-20T09:10:00.000Z`,
    },
    {
      id: 'req-seed-3',
      noPengajuan: `CUTI/${currentYear}/12/002`,
      jenis: 'cuti',
      tanggalPengajuan: `${currentYear}-12-24`,
      employeeId: 'emp-kabag',
      namaKaryawan: 'Siti Rahmawati',
      nik: 'KBG-001',
      jabatan: 'Kepala Bagian Operasional',
      bagian: 'Operasional',
      tanggalMulai: `${currentYear}-12-29`,
      tanggalSelesai: `${currentYear}-12-30`,
      lamaCuti: 2,
      jamMulai: '',
      jamSelesai: '',
      lamaIzin: '',
      tipeIzin: '',
      keperluan: 'Cuti akhir tahun bersama keluarga.',
      status: 'menunggu_direksi',
      ttdPemohon: {
        nama: 'Siti Rahmawati',
        waktu: `${currentYear}-12-24T08:00:00.000Z`,
      },
      ttdKabag: {
        nama: 'Siti Rahmawati',
        userId: 'emp-kabag',
        status: 'disetujui',
        catatan: 'Pengajuan Kepala Bagian langsung ke Direksi.',
        waktu: `${currentYear}-12-24T08:00:00.000Z`,
      },
      ttdDireksi: {
        nama: '',
        userId: '',
        status: 'menunggu',
        catatan: '',
        waktu: '',
      },
      createdAt: `${currentYear}-12-24T08:00:00.000Z`,
      updatedAt: `${currentYear}-12-24T08:00:00.000Z`,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-seed-1',
      targetUserIds: [],
      targetRoles: ['kepala_bagian'],
      targetBagian: 'Operasional',
      judul: 'Pengajuan Izin Baru Menunggu Persetujuan',
      pesan: `Budi Santoso mengajukan IZIN/${currentYear}/12/001 (Izin Pulang Awal).`,
      requestId: 'req-seed-2',
      noPengajuan: `IZIN/${currentYear}/12/001`,
      jenis: 'izin',
      tipe: 'warning',
      readBy: [],
      createdAt: `${currentYear}-12-20T09:10:00.000Z`,
    },
    {
      id: 'notif-seed-2',
      targetUserIds: [],
      targetRoles: ['direksi'],
      targetBagian: '',
      judul: 'Pengajuan Cuti Menunggu Persetujuan Direksi',
      pesan: `Siti Rahmawati mengajukan CUTI/${currentYear}/12/002 selama 2 hari.`,
      requestId: 'req-seed-3',
      noPengajuan: `CUTI/${currentYear}/12/002`,
      jenis: 'cuti',
      tipe: 'info',
      readBy: [],
      createdAt: `${currentYear}-12-24T08:00:00.000Z`,
    },
    {
      id: 'notif-seed-3',
      targetUserIds: ['emp-budi'],
      targetRoles: [],
      targetBagian: '',
      judul: 'Pengajuan Cuti Anda Disetujui',
      pesan: `Pengajuan CUTI/${currentYear}/11/001 (3 hari) telah disetujui Direksi.`,
      requestId: 'req-seed-1',
      noPengajuan: `CUTI/${currentYear}/11/001`,
      jenis: 'cuti',
      tipe: 'success',
      readBy: [],
      createdAt: `${currentYear}-11-06T09:00:00.000Z`,
    },
    {
      id: 'notif-seed-4',
      targetUserIds: [],
      targetRoles: ['payroll'],
      targetBagian: '',
      judul: 'Cuti Disetujui untuk Rekap Payroll',
      pesan: `Pengajuan CUTI/${currentYear}/11/001 milik Budi Santoso (3 hari) telah disetujui Direksi.`,
      requestId: 'req-seed-1',
      noPengajuan: `CUTI/${currentYear}/11/001`,
      jenis: 'cuti',
      tipe: 'success',
      readBy: [],
      createdAt: `${currentYear}-11-06T09:00:00.000Z`,
    },
  ];

  return { employees, requests, notifications };
}

function loadDB(): StoredDB {
  ensureDataDir();
  const candidates = IS_VERCEL ? [DB_FILE, BUNDLED_DB_FILE] : [DB_FILE];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoredDB;
      if (Array.isArray(parsed.employees) && parsed.employees.length > 0) {
        return {
          employees: parsed.employees,
          requests: Array.isArray(parsed.requests) ? parsed.requests : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        };
      }
    } catch {
      // try next candidate
    }
  }
  const initial = createInitialDB();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  } catch {
    // ignore write failures on read-only fs
  }
  return initial;
}

function saveDB(next: StoredDB): void {
  ensureDataDir();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore write failures on read-only fs
  }
}

let db: StoredDB = loadDB();
let config: StoredConfig = loadConfig();

// Helper to ensure admin exists even if pulled from blank sheet
function ensureAdminAccount(): void {
  const hasAdmin = db.employees.some((e) => e.role === 'admin' && e.aktif);
  if (!hasAdmin) {
    const now = new Date().toISOString();
    const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin';
    db.employees.unshift({
      id: 'emp-admin',
      nik: 'ADM-001',
      username: 'admin',
      nama: 'Administrator HRD',
      jabatan: 'HR & System Administrator',
      bagian: 'HRD & Umum',
      role: 'admin',
      kuotaCutiTahunan: 12,
      email: 'admin@nusantarakarya.co.id',
      telepon: '-',
      aktif: true,
      passwordHash: hashPassword(adminPassword),
      createdAt: now,
      updatedAt: now,
    });
    saveDB(db);
  }
}

function computeLeaveBalances(year: number): LeaveBalanceRow[] {
  const prefix = `${year}-`;
  return db.employees.map((emp) => {
    const empReqs = db.requests.filter(
      (r) =>
        r.employeeId === emp.id &&
        (r.tanggalMulai.startsWith(prefix) || r.tanggalPengajuan.startsWith(prefix))
    );
    const cutiTerpakai = empReqs
      .filter((r) => r.jenis === 'cuti' && r.status === 'disetujui')
      .reduce((acc, r) => acc + Number(r.lamaCuti || 0), 0);
    const cutiPending = empReqs
      .filter(
        (r) =>
          r.jenis === 'cuti' &&
          (r.status === 'menunggu_kabag' || r.status === 'menunggu_direksi')
      )
      .reduce((acc, r) => acc + Number(r.lamaCuti || 0), 0);
    const totalIzin = empReqs.filter(
      (r) => r.jenis === 'izin' && r.status === 'disetujui'
    ).length;

    const kuota = Number(emp.kuotaCutiTahunan || 12);
    return {
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      jabatan: emp.jabatan,
      bagian: emp.bagian,
      role: emp.role,
      tahun: year,
      kuotaTahunan: kuota,
      cutiTerpakai,
      cutiPending,
      sisaCuti: Math.max(0, kuota - cutiTerpakai),
      totalIzin,
    };
  });
}

function generateRequestNumber(jenis: RequestType, dateStr: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const year = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  const month = String((Number.isNaN(d.getTime()) ? new Date().getMonth() : d.getMonth()) + 1).padStart(2, '0');
  const prefix = `${jenis.toUpperCase()}/${year}/${month}/`;
  const existingCount = db.requests.filter((r) => r.noPengajuan.startsWith(prefix)).length;
  return `${prefix}${String(existingCount + 1).padStart(3, '0')}`;
}

function canUserSeeNotification(user: StoredEmployee, notif: AppNotification): boolean {
  if (notif.targetUserIds.includes(user.id)) return true;
  if (notif.targetRoles.includes(user.role)) {
    if (user.role === 'kepala_bagian' && notif.targetBagian) {
      return notif.targetBagian.toLowerCase() === user.bagian.toLowerCase();
    }
    return true;
  }
  return false;
}

function getVisibleRequestsForUser(user: StoredEmployee): LeavePermitRequest[] {
  if (user.role === 'admin' || user.role === 'direksi' || user.role === 'payroll') {
    return db.requests;
  }
  if (user.role === 'kepala_bagian') {
    return db.requests.filter(
      (r) =>
        r.employeeId === user.id ||
        r.bagian.toLowerCase() === user.bagian.toLowerCase()
    );
  }
  return db.requests.filter((r) => r.employeeId === user.id);
}

function getVisibleNotificationsForUser(user: StoredEmployee): AppNotification[] {
  return db.notifications
    .filter((n) => canUserSeeNotification(user, n))
    .slice(0, 80);
}

function getDepartments(): string[] {
  const set = new Set<string>(DEFAULT_DEPARTMENTS);
  db.employees.forEach((e) => {
    if (e.bagian && e.bagian.trim()) set.add(e.bagian.trim());
  });
  return Array.from(set).sort();
}

// ============================================================================
// Google Sheets Apps Script Sync Engine
// ============================================================================
async function pushToGoogleSheets(): Promise<{ ok: boolean; message: string }> {
  if (!config.webAppUrl) {
    return { ok: false, message: 'URL Web App Google Sheets belum dikonfigurasi.' };
  }
  if (!isValidAppsScriptUrl(config.webAppUrl)) {
    return { ok: false, message: 'URL Web App harus menggunakan https://script.google.com/macros/s/...' };
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(config.webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        action: 'syncAll',
        token: config.syncToken || '',
        employees: db.employees,
        requests: db.requests,
        notifications: db.notifications,
        settings: {
          companyName: config.companyName,
          companyAddress: config.companyAddress,
          updatedAt: new Date().toISOString(),
        },
      }),
    });
    clearTimeout(timeout);
    const text = await res.text();
    let json: { ok?: boolean; error?: string; message?: string; spreadsheetName?: string; spreadsheetUrl?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Respons dari Google Apps Script bukan JSON valid. Pastikan Deploy sebagai Web App dengan akses "Anyone".');
    }
    if (!json.ok) {
      throw new Error(json.error || 'Sinkronisasi ditolak oleh Apps Script.');
    }
    config = {
      ...config,
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'ok',
      lastSyncMessage: json.message || 'Sinkronisasi ke Google Sheets berhasil.',
      spreadsheetName: json.spreadsheetName || config.spreadsheetName,
      spreadsheetUrl: json.spreadsheetUrl || config.spreadsheetUrl,
    };
    saveConfig(config);
    return { ok: true, message: config.lastSyncMessage };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets.';
    config = {
      ...config,
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'error',
      lastSyncMessage: msg,
    };
    saveConfig(config);
    return { ok: false, message: msg };
  }
}

async function pullFromGoogleSheets(): Promise<{ ok: boolean; message: string }> {
  if (!config.webAppUrl) {
    return { ok: false, message: 'URL Web App Google Sheets belum dikonfigurasi.' };
  }
  if (!isValidAppsScriptUrl(config.webAppUrl)) {
    return { ok: false, message: 'URL Web App tidak valid.' };
  }
  try {
    const url = new URL(config.webAppUrl);
    url.searchParams.set('action', 'pull');
    if (config.syncToken) {
      url.searchParams.set('token', config.syncToken);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    const text = await res.text();
    let json: {
      ok?: boolean;
      error?: string;
      spreadsheetName?: string;
      spreadsheetUrl?: string;
      employees?: StoredEmployee[];
      requests?: LeavePermitRequest[];
      notifications?: AppNotification[];
      settings?: { companyName?: string; companyAddress?: string };
    } = {};
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Respons dari Google Apps Script bukan JSON valid.');
    }
    if (!json.ok) {
      throw new Error(json.error || 'Gagal menarik data dari Google Sheets.');
    }
    if (Array.isArray(json.employees) && json.employees.length > 0) {
      db.employees = json.employees;
    }
    if (Array.isArray(json.requests)) {
      db.requests = json.requests;
    }
    if (Array.isArray(json.notifications)) {
      db.notifications = json.notifications;
    }
    ensureAdminAccount();
    saveDB(db);
    config = {
      ...config,
      companyName:
        json.settings?.companyName && String(json.settings.companyName).trim()
          ? String(json.settings.companyName).trim()
          : config.companyName,
      companyAddress:
        json.settings?.companyAddress && String(json.settings.companyAddress).trim()
          ? String(json.settings.companyAddress).trim()
          : config.companyAddress,
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'ok',
      lastSyncMessage: 'Data berhasil ditarik dari Google Sheets.',
      spreadsheetName: json.spreadsheetName || config.spreadsheetName,
      spreadsheetUrl: json.spreadsheetUrl || config.spreadsheetUrl,
    };
    saveConfig(config);
    return { ok: true, message: config.lastSyncMessage };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.';
    config = {
      ...config,
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'error',
      lastSyncMessage: msg,
    };
    saveConfig(config);
    return { ok: false, message: msg };
  }
}

function scheduleAutoSync(): void {
  if (!config.autoSync || !config.webAppUrl) return;
  void pushToGoogleSheets().then(() => {
    broadcastEvent('config:updated', toPublicConfig(config));
  });
}

async function syncNowIfVercel(): Promise<void> {
  if (!IS_VERCEL || !config.autoSync || !config.webAppUrl) return;
  try {
    await pushToGoogleSheets();
  } catch {
    // never crash HTTP response on sync errors
  }
}

let vercelHydrated = false;
let vercelHydratePromise: Promise<void> | null = null;
async function ensureHydratedOnVercel(): Promise<void> {
  if (!IS_VERCEL || vercelHydrated || !config.webAppUrl) return;
  if (!vercelHydratePromise) {
    vercelHydratePromise = pullFromGoogleSheets()
      .then(() => {
        vercelHydrated = true;
      })
      .catch(() => {
        vercelHydrated = true;
      })
      .finally(() => {
        vercelHydratePromise = null;
      });
  }
  await vercelHydratePromise;
}

// ============================================================================
// WebSocket Real-Time Server
// ============================================================================
interface AuthenticatedSocket extends WebSocket {
  userId?: string;
  isAlive?: boolean;
}

const wsClients = new Set<AuthenticatedSocket>();

function broadcastEvent(event: string, payload: unknown, filterUser?: (u: StoredEmployee) => boolean): void {
  const message = JSON.stringify({ event, payload, ts: Date.now() });
  for (const client of wsClients) {
    if (client.readyState !== WebSocket.OPEN || !client.userId) continue;
    const user = db.employees.find((e) => e.id === client.userId && e.aktif);
    if (!user) continue;
    if (filterUser && !filterUser(user)) continue;
    client.send(message);
  }
}

function emitNotification(notif: AppNotification): void {
  db.notifications.unshift(notif);
  if (db.notifications.length > 300) {
    db.notifications = db.notifications.slice(0, 300);
  }
  saveDB(db);
  broadcastEvent('notification:new', notif, (user) => canUserSeeNotification(user, notif));
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function validateToken(token: string | undefined): StoredEmployee | null {
  const payload = verifySignedToken(token);
  if (!payload) return null;
  const user = db.employees.find((e) => e.id === payload.uid && e.aktif);
  if (!user) return null;
  if (passwordTag(user.passwordHash) !== payload.pv) return null;
  return user;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = validateToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

function calcDaysBetween(startStr: string, endStr: string): number {
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diff = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(0, diff);
}

// ============================================================================
// Express Setup
// ============================================================================
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers & no-cache for API
app.use('/api', async (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  if (IS_VERCEL) {
    await ensureHydratedOnVercel();
  }
  next();
});

// Public health check for strict online-only guard
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    online: true,
    serverTime: new Date().toISOString(),
    companyName: config.companyName,
    webAppUrlConfigured: Boolean(config.webAppUrl),
  });
});

// Public branding (non-sensitive) for login screen
app.get('/api/public-info', (_req, res) => {
  res.json({
    companyName: config.companyName,
    companyAddress: config.companyAddress,
    webAppUrlConfigured: Boolean(config.webAppUrl),
  });
});

// Authentication routes
app.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }
  const user = db.employees.find(
    (e) => e.username.toLowerCase() === username && e.aktif
  );
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }
  const token = createSignedToken(user);
  res.json({
    token,
    user: toPublicEmployee(user),
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
  const now = Date.now();
  for (const [k, exp] of revokedJtis) {
    if (exp < now) revokedJtis.delete(k);
  }
  const payload = verifySignedToken(req.authToken);
  if (payload) {
    revokedJtis.set(payload.jti, payload.exp);
  }
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Password lama dan password baru wajib diisi.' });
    return;
  }
  if (newPassword.length < 4) {
    res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
    return;
  }
  const user = db.employees.find((e) => e.id === req.authUser!.id);
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Password lama tidak sesuai.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  user.updatedAt = new Date().toISOString();
  saveDB(db);
  if (IS_VERCEL) {
    await syncNowIfVercel();
  } else {
    scheduleAutoSync();
  }
  res.json({
    ok: true,
    token: createSignedToken(user),
    message: 'Password berhasil diperbarui.',
  });
});

// Bootstrap entire authorized workspace state
app.get('/api/bootstrap', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const year = Number(req.query.year) || new Date().getFullYear();
  const canSeeAllEmployees =
    user.role === 'admin' || user.role === 'direksi' || user.role === 'payroll';

  const employeesList = canSeeAllEmployees
    ? db.employees.map(toPublicEmployee)
    : user.role === 'kepala_bagian'
    ? db.employees
        .filter((e) => e.id === user.id || e.bagian.toLowerCase() === user.bagian.toLowerCase())
        .map(toPublicEmployee)
    : [toPublicEmployee(user)];

  const allBalances = computeLeaveBalances(year);
  const leaveBalances =
    canSeeAllEmployees
      ? allBalances
      : user.role === 'kepala_bagian'
      ? allBalances.filter(
          (b) => b.employeeId === user.id || b.bagian.toLowerCase() === user.bagian.toLowerCase()
        )
      : allBalances.filter((b) => b.employeeId === user.id);

  res.json({
    user: toPublicEmployee(user),
    company: {
      companyName: config.companyName,
      companyAddress: config.companyAddress,
      webAppUrlConfigured: Boolean(config.webAppUrl),
      // Expose Web App URL inside app for Admin (so always visible & preserved on server)
      webAppUrl: user.role === 'admin' ? config.webAppUrl : '',
    },
    departments: getDepartments(),
    employees: employeesList,
    requests: getVisibleRequestsForUser(user),
    notifications: getVisibleNotificationsForUser(user),
    leaveBalances,
    sheetsConfig:
      user.role === 'admin'
        ? toPublicConfig(config)
        : {
            ...toPublicConfig(config),
            webAppUrl: '',
            spreadsheetUrl: '',
          },
  });
});

// Leave balances by year
app.get('/api/leave-balances', requireAuth, (req: AuthRequest, res) => {
  const user = req.authUser!;
  const year = Number(req.query.year) || new Date().getFullYear();
  const all = computeLeaveBalances(year);
  const filtered =
    user.role === 'admin' || user.role === 'direksi' || user.role === 'payroll'
      ? all
      : user.role === 'kepala_bagian'
      ? all.filter(
          (b) => b.employeeId === user.id || b.bagian.toLowerCase() === user.bagian.toLowerCase()
        )
      : all.filter((b) => b.employeeId === user.id);
  res.json({ year, balances: filtered });
});

// Preview next request number
app.get('/api/requests/next-number', requireAuth, (req, res) => {
  const jenis = req.query.jenis === 'izin' ? 'izin' : 'cuti';
  const tanggal = String(req.query.tanggal || new Date().toISOString().slice(0, 10));
  res.json({ noPengajuan: generateRequestNumber(jenis, tanggal) });
});

// Requests CRUD
app.get('/api/requests', requireAuth, (req: AuthRequest, res) => {
  res.json({ requests: getVisibleRequestsForUser(req.authUser!) });
});

app.post('/api/requests', requireAuth, (req: AuthRequest, res) => {
  const actor = req.authUser!;
  if (actor.role === 'payroll') {
    // Allow payroll to submit their own leave/permit too!
  }
  const jenis: RequestType = req.body?.jenis === 'izin' ? 'izin' : 'cuti';
  const tanggalPengajuan = String(req.body?.tanggalPengajuan || new Date().toISOString().slice(0, 10));
  const requestedEmployeeId =
    actor.role === 'admin' && req.body?.employeeId
      ? String(req.body.employeeId)
      : actor.id;
  const employee = db.employees.find((e) => e.id === requestedEmployeeId && e.aktif);
  if (!employee) {
    res.status(400).json({ error: 'Data karyawan tidak ditemukan.' });
    return;
  }

  const tanggalMulai = String(req.body?.tanggalMulai || '').trim();
  const tanggalSelesai = String(req.body?.tanggalSelesai || tanggalMulai).trim();
  const keperluan = String(req.body?.keperluan || '').trim();
  if (!tanggalMulai || !keperluan) {
    res.status(400).json({ error: 'Tanggal dan keperluan wajib diisi.' });
    return;
  }

  let lamaCuti = 0;
  let jamMulai = '';
  let jamSelesai = '';
  let lamaIzin = '';
  let tipeIzin: PermitCategory | '' = '';

  if (jenis === 'cuti') {
    if (!tanggalSelesai) {
      res.status(400).json({ error: 'Tanggal selesai cuti wajib diisi.' });
      return;
    }
    const requestedDays = Number(req.body?.lamaCuti);
    lamaCuti = requestedDays > 0 ? requestedDays : calcDaysBetween(tanggalMulai, tanggalSelesai);
    if (lamaCuti <= 0) {
      res.status(400).json({ error: 'Lama cuti harus minimal 1 hari.' });
      return;
    }
    const leaveYear = new Date(`${tanggalMulai}T00:00:00`).getFullYear() || new Date().getFullYear();
    const balance = computeLeaveBalances(leaveYear).find((b) => b.employeeId === employee.id);
    if (balance && lamaCuti > balance.sisaCuti - balance.cutiPending) {
      res.status(400).json({
        error: `Sisa cuti tahun ${leaveYear} tidak mencukupi. Tersisa ${Math.max(0, balance.sisaCuti - balance.cutiPending)} hari (kuota ${balance.kuotaTahunan}, terpakai ${balance.cutiTerpakai}, menunggu ${balance.cutiPending}).`,
      });
      return;
    }
  } else {
    jamMulai = String(req.body?.jamMulai || '').trim();
    jamSelesai = String(req.body?.jamSelesai || '').trim();
    lamaIzin = String(req.body?.lamaIzin || '').trim();
    tipeIzin = (String(req.body?.tipeIzin || 'Izin Pulang Awal').trim() as PermitCategory);
    if (!jamMulai || !lamaIzin) {
      res.status(400).json({ error: 'Jam izin/pulang dan lama izin wajib diisi.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const customNo = String(req.body?.noPengajuan || '').trim();
  const noPengajuan =
    customNo && !db.requests.some((r) => r.noPengajuan === customNo)
      ? customNo
      : generateRequestNumber(jenis, tanggalPengajuan);

  // If submitted by Kepala Bagian or Direksi, skip Kepala Bagian step straight to Direksi
  const skipKabag = employee.role === 'kepala_bagian' || employee.role === 'direksi';
  const signatureData = String(req.body?.signatureData || '').slice(0, 150000);

  const newRequest: LeavePermitRequest = {
    id: createId('req'),
    noPengajuan,
    jenis,
    tanggalPengajuan,
    employeeId: employee.id,
    namaKaryawan: employee.nama,
    nik: employee.nik,
    jabatan: employee.jabatan,
    bagian: employee.bagian,
    tanggalMulai,
    tanggalSelesai: jenis === 'cuti' ? tanggalSelesai : tanggalMulai,
    lamaCuti,
    jamMulai,
    jamSelesai,
    lamaIzin,
    tipeIzin,
    keperluan,
    status: skipKabag ? 'menunggu_direksi' : 'menunggu_kabag',
    ttdPemohon: {
      nama: employee.nama,
      waktu: now,
      signatureData,
    },
    ttdKabag: skipKabag
      ? {
          nama: employee.nama,
          userId: employee.id,
          status: 'disetujui',
          catatan: 'Pengajuan langsung diteruskan ke Direksi.',
          waktu: now,
        }
      : {
          nama: '',
          userId: '',
          status: 'menunggu',
          catatan: '',
          waktu: '',
        },
    ttdDireksi: {
      nama: '',
      userId: '',
      status: 'menunggu',
      catatan: '',
      waktu: '',
    },
    createdAt: now,
    updatedAt: now,
  };

  db.requests.unshift(newRequest);
  saveDB(db);

  // Broadcast request update to relevant users
  broadcastEvent('request:created', newRequest, (u) => {
    if (u.role === 'admin' || u.role === 'direksi' || u.role === 'payroll') return true;
    if (u.id === employee.id) return true;
    if (u.role === 'kepala_bagian' && u.bagian.toLowerCase() === employee.bagian.toLowerCase()) return true;
    return false;
  });

  // Real-time notification strictly routed to the required approver
  const labelJenis = jenis === 'cuti' ? 'Cuti' : 'Izin';
  if (skipKabag) {
    const hasDireksi = db.employees.some((e) => e.aktif && e.role === 'direksi');
    emitNotification({
      id: createId('notif'),
      targetUserIds: [],
      targetRoles: hasDireksi ? ['direksi'] : ['admin'],
      targetBagian: '',
      judul: `Pengajuan ${labelJenis} Menunggu Persetujuan Direksi`,
      pesan: `${employee.nama} (${employee.bagian}) mengajukan ${noPengajuan}.`,
      requestId: newRequest.id,
      noPengajuan,
      jenis,
      tipe: 'warning',
      readBy: [],
      createdAt: now,
    });
  } else {
    const hasDeptKabag = db.employees.some(
      (e) =>
        e.aktif &&
        e.role === 'kepala_bagian' &&
        e.bagian.toLowerCase() === employee.bagian.toLowerCase()
    );
    emitNotification({
      id: createId('notif'),
      targetUserIds: [],
      targetRoles: hasDeptKabag ? ['kepala_bagian'] : ['admin'],
      targetBagian: hasDeptKabag ? employee.bagian : '',
      judul: `Pengajuan ${labelJenis} Menunggu Persetujuan Kabag`,
      pesan: `${employee.nama} mengajukan ${noPengajuan} — ${jenis === 'cuti' ? `${lamaCuti} hari` : lamaIzin}.`,
      requestId: newRequest.id,
      noPengajuan,
      jenis,
      tipe: 'warning',
      readBy: [],
      createdAt: now,
    });
  }

  scheduleAutoSync();
  res.status(201).json({ request: newRequest });
});

// Approval / Rejection endpoint
app.post('/api/requests/:id/action', requireAuth, (req: AuthRequest, res) => {
  const actor = req.authUser!;
  const target = db.requests.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Dokumen pengajuan tidak ditemukan.' });
    return;
  }

  const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
  const catatan = String(req.body?.catatan || '').trim();
  const stage: 'kabag' | 'direksi' =
    req.body?.stage === 'direksi' ? 'direksi' : 'kabag';
  const now = new Date().toISOString();
  const labelJenis = target.jenis === 'cuti' ? 'Cuti' : 'Izin';

  if (stage === 'kabag') {
    const allowed =
      actor.role === 'admin' ||
      (actor.role === 'kepala_bagian' &&
        actor.bagian.toLowerCase() === target.bagian.toLowerCase());
    if (!allowed) {
      res.status(403).json({ error: 'Hanya Kepala Bagian terkait atau Admin yang dapat menandatangani tahap ini.' });
      return;
    }
    if (target.status !== 'menunggu_kabag') {
      res.status(400).json({ error: 'Dokumen tidak berada pada tahap menunggu Kepala Bagian.' });
      return;
    }
    target.ttdKabag = {
      nama: actor.nama,
      userId: actor.id,
      status: decision === 'approve' ? 'disetujui' : 'ditolak',
      catatan,
      waktu: now,
    };
    target.status = decision === 'approve' ? 'menunggu_direksi' : 'ditolak_kabag';
    target.updatedAt = now;
    saveDB(db);

    if (decision === 'approve') {
      // Notify applicant only about status update
      emitNotification({
        id: createId('notif'),
        targetUserIds: [target.employeeId],
        targetRoles: [],
        targetBagian: '',
        judul: `Pengajuan ${labelJenis} Anda Diketahui Kabag`,
        pesan: `${target.noPengajuan} telah diketahui ${actor.nama} dan diteruskan ke Direksi.`,
        requestId: target.id,
        noPengajuan: target.noPengajuan,
        jenis: target.jenis,
        tipe: 'info',
        readBy: [],
        createdAt: now,
      });
      // Notify Direksi separately for approval action
      const hasDireksi = db.employees.some((e) => e.aktif && e.role === 'direksi');
      emitNotification({
        id: createId('notif'),
        targetUserIds: [],
        targetRoles: hasDireksi ? ['direksi'] : ['admin'],
        targetBagian: '',
        judul: `Pengajuan ${labelJenis} Menunggu Persetujuan Direksi`,
        pesan: `${target.noPengajuan} milik ${target.namaKaryawan} (${target.bagian}) menunggu persetujuan Anda.`,
        requestId: target.id,
        noPengajuan: target.noPengajuan,
        jenis: target.jenis,
        tipe: 'warning',
        readBy: [],
        createdAt: now,
      });
    } else {
      // Rejection by Kabag goes ONLY to the applicant
      emitNotification({
        id: createId('notif'),
        targetUserIds: [target.employeeId],
        targetRoles: [],
        targetBagian: '',
        judul: `Pengajuan ${labelJenis} Anda Ditolak Kabag`,
        pesan: `${target.noPengajuan} ditolak oleh ${actor.nama}${catatan ? `: ${catatan}` : '.'}`,
        requestId: target.id,
        noPengajuan: target.noPengajuan,
        jenis: target.jenis,
        tipe: 'error',
        readBy: [],
        createdAt: now,
      });
    }
  } else {
    const allowed = actor.role === 'direksi' || actor.role === 'admin';
    if (!allowed) {
      res.status(403).json({ error: 'Hanya Direksi atau Admin yang dapat memberikan persetujuan akhir.' });
      return;
    }
    if (target.status !== 'menunggu_direksi' && actor.role !== 'admin') {
      res.status(400).json({ error: 'Dokumen belum diketahui Kepala Bagian atau sudah diproses.' });
      return;
    }
    if (target.status === 'menunggu_kabag' && actor.role === 'admin') {
      target.ttdKabag = {
        nama: actor.nama,
        userId: actor.id,
        status: decision === 'approve' ? 'disetujui' : 'ditolak',
        catatan: catatan || 'Diverifikasi langsung oleh Admin.',
        waktu: now,
      };
    }
    target.ttdDireksi = {
      nama: actor.nama,
      userId: actor.id,
      status: decision === 'approve' ? 'disetujui' : 'ditolak',
      catatan,
      waktu: now,
    };
    target.status = decision === 'approve' ? 'disetujui' : 'ditolak_direksi';
    target.updatedAt = now;
    saveDB(db);

    // Notify applicant only
    emitNotification({
      id: createId('notif'),
      targetUserIds: [target.employeeId],
      targetRoles: [],
      targetBagian: '',
      judul:
        decision === 'approve'
          ? `Pengajuan ${labelJenis} Anda Disetujui Direksi`
          : `Pengajuan ${labelJenis} Anda Ditolak Direksi`,
      pesan: `${target.noPengajuan} ${
        decision === 'approve' ? 'telah disetujui penuh oleh Direksi' : 'ditolak oleh Direksi'
      }${catatan ? ` (${catatan})` : '.'}`,
      requestId: target.id,
      noPengajuan: target.noPengajuan,
      jenis: target.jenis,
      tipe: decision === 'approve' ? 'success' : 'error',
      readBy: [],
      createdAt: now,
    });
    // Notify Payroll only when finally approved
    if (decision === 'approve') {
      emitNotification({
        id: createId('notif'),
        targetUserIds: [],
        targetRoles: ['payroll'],
        targetBagian: '',
        judul: `${labelJenis} Disetujui untuk Rekap Payroll`,
        pesan: `${target.noPengajuan} milik ${target.namaKaryawan} (${target.bagian}) telah disetujui Direksi.`,
        requestId: target.id,
        noPengajuan: target.noPengajuan,
        jenis: target.jenis,
        tipe: 'success',
        readBy: [],
        createdAt: now,
      });
    }
  }

  broadcastEvent('request:updated', target, (u) => {
    if (u.role === 'admin' || u.role === 'direksi' || u.role === 'payroll') return true;
    if (u.id === target.employeeId) return true;
    if (u.role === 'kepala_bagian' && u.bagian.toLowerCase() === target.bagian.toLowerCase()) return true;
    return false;
  });

  scheduleAutoSync();
  res.json({ request: target });
});

app.delete('/api/requests/:id', requireAuth, (req: AuthRequest, res) => {
  const actor = req.authUser!;
  const idx = db.requests.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
    return;
  }
  const target = db.requests[idx];
  const isOwnerPending =
    target.employeeId === actor.id && target.status === 'menunggu_kabag';
  if (actor.role !== 'admin' && !isOwnerPending) {
    res.status(403).json({ error: 'Hanya pengajuan yang masih menunggu atau Admin yang dapat menghapus.' });
    return;
  }
  db.requests.splice(idx, 1);
  saveDB(db);
  broadcastEvent('request:deleted', { id: target.id });
  scheduleAutoSync();
  res.json({ ok: true });
});

// Notifications
app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  res.json({ notifications: getVisibleNotificationsForUser(req.authUser!) });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  const uid = req.authUser!.id;
  let changed = false;
  for (const n of db.notifications) {
    if (canUserSeeNotification(req.authUser!, n) && !n.readBy.includes(uid)) {
      n.readBy.push(uid);
      changed = true;
    }
  }
  if (changed) {
    saveDB(db);
    scheduleAutoSync();
  }
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
  const uid = req.authUser!.id;
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (n && !n.readBy.includes(uid)) {
    n.readBy.push(uid);
    saveDB(db);
  }
  res.json({ ok: true });
});

// Admin Master Data Karyawan CRUD
app.get('/api/employees', requireAuth, (req: AuthRequest, res) => {
  const actor = req.authUser!;
  if (actor.role === 'admin' || actor.role === 'direksi' || actor.role === 'payroll') {
    res.json({ employees: db.employees.map(toPublicEmployee) });
    return;
  }
  if (actor.role === 'kepala_bagian') {
    res.json({
      employees: db.employees
        .filter((e) => e.id === actor.id || e.bagian.toLowerCase() === actor.bagian.toLowerCase())
        .map(toPublicEmployee),
    });
    return;
  }
  res.json({ employees: [toPublicEmployee(actor)] });
});

app.post('/api/employees', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const nama = String(req.body?.nama || '').trim();
  const username = String(req.body?.username || '').trim().toLowerCase();
  const nik = String(req.body?.nik || '').trim();
  const jabatan = String(req.body?.jabatan || '').trim();
  const bagian = String(req.body?.bagian || '').trim();
  const role = VALID_ROLES.includes(req.body?.role) ? (req.body.role as UserRole) : 'karyawan';
  const password = String(req.body?.password || '');
  const kuotaCutiTahunan = Number(req.body?.kuotaCutiTahunan);
  const email = String(req.body?.email || '').trim();
  const telepon = String(req.body?.telepon || '').trim();

  if (!nama || !username || !nik || !jabatan || !bagian || !password) {
    res.status(400).json({ error: 'NIK, nama, username, password, jabatan, dan bagian wajib diisi.' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: 'Password minimal 4 karakter.' });
    return;
  }
  if (db.employees.some((e) => e.username.toLowerCase() === username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
    return;
  }
  if (db.employees.some((e) => e.nik.toLowerCase() === nik.toLowerCase())) {
    res.status(409).json({ error: `NIK "${nik}" sudah terdaftar.` });
    return;
  }

  const now = new Date().toISOString();
  const created: StoredEmployee = {
    id: createId('emp'),
    nik,
    username,
    nama,
    jabatan,
    bagian,
    role,
    kuotaCutiTahunan: Number.isFinite(kuotaCutiTahunan) && kuotaCutiTahunan >= 0 ? kuotaCutiTahunan : 12,
    email,
    telepon,
    aktif: true,
    passwordHash: hashPassword(password),
    createdAt: now,
    updatedAt: now,
  };
  db.employees.push(created);
  saveDB(db);
  broadcastEvent('employee:updated', toPublicEmployee(created));
  scheduleAutoSync();
  res.status(201).json({ employee: toPublicEmployee(created) });
});

app.put('/api/employees/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  const emp = db.employees.find((e) => e.id === req.params.id);
  if (!emp) {
    res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
    return;
  }
  const nama = String(req.body?.nama ?? emp.nama).trim();
  const nik = String(req.body?.nik ?? emp.nik).trim();
  const username = String(req.body?.username ?? emp.username).trim().toLowerCase();
  const jabatan = String(req.body?.jabatan ?? emp.jabatan).trim();
  const bagian = String(req.body?.bagian ?? emp.bagian).trim();
  const role = VALID_ROLES.includes(req.body?.role) ? (req.body.role as UserRole) : emp.role;
  const kuota = req.body?.kuotaCutiTahunan !== undefined ? Number(req.body.kuotaCutiTahunan) : emp.kuotaCutiTahunan;
  const email = String(req.body?.email ?? emp.email).trim();
  const telepon = String(req.body?.telepon ?? emp.telepon).trim();
  const aktif = req.body?.aktif !== undefined ? Boolean(req.body.aktif) : emp.aktif;
  const newPassword = String(req.body?.newPassword || '');

  if (db.employees.some((e) => e.id !== emp.id && e.username.toLowerCase() === username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
    return;
  }
  if (emp.role === 'admin' && (role !== 'admin' || !aktif)) {
    const otherAdmins = db.employees.filter((e) => e.id !== emp.id && e.role === 'admin' && e.aktif);
    if (otherAdmins.length === 0) {
      res.status(400).json({ error: 'Minimal harus ada satu akun Admin yang aktif.' });
      return;
    }
  }

  emp.nama = nama;
  emp.nik = nik;
  emp.username = username;
  emp.jabatan = jabatan;
  emp.bagian = bagian;
  emp.role = role;
  emp.kuotaCutiTahunan = Number.isFinite(kuota) && kuota >= 0 ? kuota : emp.kuotaCutiTahunan;
  emp.email = email;
  emp.telepon = telepon;
  emp.aktif = aktif;
  if (newPassword) {
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
      return;
    }
    emp.passwordHash = hashPassword(newPassword);
  }
  emp.updatedAt = new Date().toISOString();
  saveDB(db);
  broadcastEvent('employee:updated', toPublicEmployee(emp));
  scheduleAutoSync();
  res.json({ employee: toPublicEmployee(emp) });
});

app.delete('/api/employees/:id', requireAuth, requireRoles('admin'), (req: AuthRequest, res) => {
  if (req.params.id === req.authUser!.id) {
    res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' });
    return;
  }
  const idx = db.employees.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
    return;
  }
  const target = db.employees[idx];
  if (target.role === 'admin') {
    const otherAdmins = db.employees.filter((e) => e.id !== target.id && e.role === 'admin' && e.aktif);
    if (otherAdmins.length === 0) {
      res.status(400).json({ error: 'Minimal harus ada satu akun Admin yang aktif.' });
      return;
    }
  }
  db.employees.splice(idx, 1);
  saveDB(db);
  scheduleAutoSync();
  res.json({ ok: true });
});

// Dedicated endpoint to update & persist Company Name & Address directly
app.put('/api/company', requireAuth, requireRoles('admin'), async (req, res) => {
  const companyName = String(req.body?.companyName ?? '').trim();
  const companyAddress = String(req.body?.companyAddress ?? '').trim();
  if (!companyName || !companyAddress) {
    res.status(400).json({ error: 'Nama perusahaan dan alamat wajib diisi.' });
    return;
  }
  config = {
    ...config,
    companyName,
    companyAddress,
  };
  saveConfig(config);
  broadcastEvent('config:updated', toPublicConfig(config));
  if (IS_VERCEL) {
    await syncNowIfVercel();
  } else {
    scheduleAutoSync();
  }
  res.json({
    ok: true,
    message: 'Nama perusahaan dan alamat berhasil disimpan permanen.',
    config: toPublicConfig(config),
  });
});

// Admin-only reset default/seed data endpoint
app.post('/api/admin/reset-data', requireAuth, requireRoles('admin'), async (req, res) => {
  const mode = String(req.body?.mode || '');
  const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
  if (confirmText !== 'RESET') {
    res.status(400).json({ error: 'Ketik RESET untuk mengonfirmasi penghapusan data.' });
    return;
  }
  if (mode !== 'transactions_only' && mode !== 'full_factory') {
    res.status(400).json({ error: 'Mode reset tidak valid.' });
    return;
  }

  db.requests = [];
  db.notifications = [];
  let removedEmployees = 0;

  if (mode === 'full_factory') {
    const beforeCount = db.employees.length;
    db.employees = db.employees.filter((e) => e.role === 'admin' && e.aktif);
    ensureAdminAccount();
    removedEmployees = Math.max(0, beforeCount - db.employees.length);
  }

  saveDB(db);
  broadcastEvent('sync:pulled', { ts: Date.now() });

  let sheetsSyncNote = '';
  if (config.webAppUrl) {
    if (IS_VERCEL) {
      try {
        const syncRes = await pushToGoogleSheets();
        sheetsSyncNote = syncRes.ok
          ? ' Data di Google Sheets ikut dibersihkan.'
          : ` Catatan Google Sheets: ${syncRes.message}`;
      } catch {
        sheetsSyncNote = ' Gagal menyinkronkan ke Google Sheets secara otomatis.';
      }
    } else {
      scheduleAutoSync();
      sheetsSyncNote = ' Sinkronisasi pembersihan ke Google Sheets sedang berjalan.';
    }
  }

  const message =
    mode === 'full_factory'
      ? `Reset selesai. Seluruh pengajuan, notifikasi, dan ${removedEmployees} data karyawan non-admin telah dihapus. Akun Admin tetap aman.${sheetsSyncNote}`
      : `Reset selesai. Seluruh riwayat pengajuan cuti/izin dan notifikasi telah dihapus. Seluruh akun karyawan tetap aman.${sheetsSyncNote}`;

  res.json({
    ok: true,
    mode,
    removedEmployees,
    message,
  });
});

// Admin Google Sheets Apps Script Config & Sync
app.get('/api/sheets/config', requireAuth, requireRoles('admin'), (_req, res) => {
  res.json({ config: toPublicConfig(config) });
});

app.put('/api/sheets/config', requireAuth, requireRoles('admin'), async (req, res) => {
  const companyName = String(req.body?.companyName ?? config.companyName).trim();
  const companyAddress = String(req.body?.companyAddress ?? config.companyAddress).trim();
  const webAppUrl = String(req.body?.webAppUrl ?? config.webAppUrl).trim();
  const autoSync = req.body?.autoSync !== undefined ? Boolean(req.body.autoSync) : config.autoSync;
  const syncToken =
    req.body?.syncToken !== undefined ? String(req.body.syncToken).trim() : config.syncToken;

  if (webAppUrl && !isValidAppsScriptUrl(webAppUrl)) {
    res.status(400).json({
      error: 'URL Web App Google Apps Script tidak valid. Harus diawali https://script.google.com/macros/s/',
    });
    return;
  }
  config = {
    ...config,
    companyName: companyName || config.companyName,
    companyAddress: companyAddress || config.companyAddress,
    webAppUrl,
    syncToken,
    autoSync,
  };
  saveConfig(config);
  broadcastEvent('config:updated', toPublicConfig(config));
  if (IS_VERCEL) {
    await syncNowIfVercel();
  } else {
    scheduleAutoSync();
  }
  res.json({ config: toPublicConfig(config) });
});

app.post('/api/sheets/test', requireAuth, requireRoles('admin'), async (req, res) => {
  const urlToTest = String(req.body?.webAppUrl || config.webAppUrl || '').trim();
  const tokenToTest =
    req.body?.syncToken !== undefined ? String(req.body.syncToken).trim() : config.syncToken;
  if (!urlToTest || !isValidAppsScriptUrl(urlToTest)) {
    res.status(400).json({
      ok: false,
      error: 'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
    });
    return;
  }
  try {
    const u = new URL(urlToTest);
    u.searchParams.set('action', 'health');
    if (tokenToTest) u.searchParams.set('token', tokenToTest);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(u.toString(), { method: 'GET', redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    const text = await resp.text();
    const json = JSON.parse(text) as { ok?: boolean; error?: string; spreadsheetName?: string; spreadsheetUrl?: string };
    if (!json.ok) {
      res.status(400).json({ ok: false, error: json.error || 'Apps Script menolak koneksi.' });
      return;
    }
    res.json({
      ok: true,
      message: `Terhubung ke spreadsheet "${json.spreadsheetName || 'Google Sheets'}".`,
      spreadsheetName: json.spreadsheetName || '',
      spreadsheetUrl: json.spreadsheetUrl || '',
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? `Gagal menguji koneksi: ${err.message}` : 'Gagal menguji koneksi.',
    });
  }
});

app.post('/api/sheets/push', requireAuth, requireRoles('admin'), async (_req, res) => {
  const result = await pushToGoogleSheets();
  broadcastEvent('config:updated', toPublicConfig(config));
  res.status(result.ok ? 200 : 502).json({ ...result, config: toPublicConfig(config) });
});

app.post('/api/sheets/pull', requireAuth, requireRoles('admin'), async (_req, res) => {
  const result = await pullFromGoogleSheets();
  broadcastEvent('config:updated', toPublicConfig(config));
  if (result.ok) {
    broadcastEvent('sync:pulled', { ts: Date.now() });
  }
  res.status(result.ok ? 200 : 502).json({ ...result, config: toPublicConfig(config) });
});

app.get('/api/sheets/apps-script-code', requireAuth, requireRoles('admin'), (_req, res) => {
  if (fs.existsSync(APPS_SCRIPT_FILE)) {
    res.json({ code: fs.readFileSync(APPS_SCRIPT_FILE, 'utf-8') });
    return;
  }
  res.status(404).json({ error: 'Template Code.gs tidak ditemukan.' });
});

// ============================================================================
// HTTP + WebSocket Server + Vite Dev / Static Prod Middleware
// ============================================================================
async function start(): Promise<void> {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws: AuthenticatedSocket, req) => {
    ws.isAlive = true;
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const token = reqUrl.searchParams.get('token') || '';
      const user = validateToken(token);
      if (!user) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      ws.userId = user.id;
      wsClients.add(ws);
      ws.send(JSON.stringify({ event: 'ws:connected', payload: { userId: user.id } }));
    } catch {
      ws.close(4001, 'Unauthorized');
      return;
    }

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('close', () => {
      wsClients.delete(ws);
    });
  });

  // Only handle WebSocket upgrades for our app notification socket at /ws
  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  // Clean heartbeat for dropped connections
  const interval = setInterval(() => {
    for (const ws of wsClients) {
      if (ws.isAlive === false) {
        wsClients.delete(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);

  wss.on('close', () => clearInterval(interval));

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd && !IS_VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-vite-hmr-websocket',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return code
                .replace('await wsTransport.connect(handlers);', 'return;')
                .replace(
                  'ws.send(JSON.stringify(data));',
                  'if (ws?.readyState === 1) ws.send(JSON.stringify(data));'
                )
                .replace(
                  'wsTransport.send(data);',
                  'try { wsTransport.send(data); } catch {}'
                );
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SimaCuti server running on http://localhost:${PORT}`);
    if (config.webAppUrl) {
      console.log('Google Sheets Web App URL is configured on server.');
      void pullFromGoogleSheets();
    }
  });
}

export { app };
export default app;

if (!IS_VERCEL) {
  void start();
}
