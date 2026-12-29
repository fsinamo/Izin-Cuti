/**
 * ============================================================================
 * SimaCuti — Google Apps Script Web App Backend (Google Sheets Database)
 * ============================================================================
 * Cara Pemasangan:
 * 1. Buka Google Sheets baru (https://sheets.google.com).
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus seluruh kode default, lalu salin & tempel seluruh isi file ini.
 * 4. (Opsional) Jika ingin mengunci akses dengan token, buka:
 *    Project Settings -> Script Properties -> Tambahkan property:
 *    Key: SYNC_TOKEN | Value: (token rahasia yang sama dengan di aplikasi)
 * 5. Klik tombol "Deploy" -> "New deployment".
 * 6. Pilih type: "Web app".
 *    - Description: SimaCuti Database API
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 7. Klik "Deploy", izinkan akses (Authorize access), lalu salin "Web app URL".
 * 8. Tempel Web app URL tersebut di halaman "Integrasi Google Sheets" dalam
 *    aplikasi SimaCuti (sebagai Admin). Link tersimpan permanen di server
 *    sehingga tidak akan hilang saat user melakukan clear cache browser.
 * ============================================================================
 */

var SHEET_NAMES = {
  EMPLOYEES: 'Karyawan',
  REQUESTS: 'Pengajuan',
  NOTIFICATIONS: 'Notifikasi',
  SETTINGS: 'Pengaturan',
};

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(name, headers) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureSheets_() {
  getOrCreateSheet_(SHEET_NAMES.EMPLOYEES, [
    'id', 'nik', 'username', 'nama', 'jabatan', 'bagian', 'role',
    'kuotaCutiTahunan', 'email', 'telepon', 'aktif', 'passwordHash',
    'createdAt', 'updatedAt'
  ]);
  getOrCreateSheet_(SHEET_NAMES.REQUESTS, [
    'id', 'noPengajuan', 'jenis', 'tanggalPengajuan', 'employeeId',
    'namaKaryawan', 'nik', 'jabatan', 'bagian', 'tanggalMulai',
    'tanggalSelesai', 'lamaCuti', 'jamMulai', 'jamSelesai', 'lamaIzin',
    'tipeIzin', 'keperluan', 'status',
    'ttdPemohonNama', 'ttdPemohonWaktu', 'ttdPemohonGambar',
    'ttdKabagNama', 'ttdKabagId', 'ttdKabagStatus', 'ttdKabagCatatan', 'ttdKabagWaktu',
    'ttdDireksiNama', 'ttdDireksiId', 'ttdDireksiStatus', 'ttdDireksiCatatan', 'ttdDireksiWaktu',
    'createdAt', 'updatedAt'
  ]);
  getOrCreateSheet_(SHEET_NAMES.NOTIFICATIONS, [
    'id', 'targetUserIds', 'targetRoles', 'targetBagian', 'judul', 'pesan',
    'requestId', 'noPengajuan', 'jenis', 'tipe', 'readBy', 'createdAt'
  ]);
  getOrCreateSheet_(SHEET_NAMES.SETTINGS, ['key', 'value', 'updatedAt']);
}

function isAuthorized_(providedToken) {
  var expected = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
  if (!expected || expected === '') return true;
  return providedToken === expected;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheetToObjects_(sheetName) {
  var sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && row[0] !== 0) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var key = String(headers[j]);
      var val = row[j];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      obj[key] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function parseJsonSafe_(val, fallback) {
  if (typeof val !== 'string' || val === '') return fallback;
  try {
    return JSON.parse(val);
  } catch (e) {
    return fallback;
  }
}

function writeAllRows_(sheetName, headers, records) {
  var sheet = getOrCreateSheet_(sheetName, headers);
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (!records || records.length === 0) return;
  var matrix = records.map(function (rec) {
    return headers.map(function (h) {
      var v = rec[h];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
  });
  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function flattenRequest_(r) {
  return {
    id: r.id || '',
    noPengajuan: r.noPengajuan || '',
    jenis: r.jenis || '',
    tanggalPengajuan: r.tanggalPengajuan || '',
    employeeId: r.employeeId || '',
    namaKaryawan: r.namaKaryawan || '',
    nik: r.nik || '',
    jabatan: r.jabatan || '',
    bagian: r.bagian || '',
    tanggalMulai: r.tanggalMulai || '',
    tanggalSelesai: r.tanggalSelesai || '',
    lamaCuti: r.lamaCuti !== undefined ? r.lamaCuti : '',
    jamMulai: r.jamMulai || '',
    jamSelesai: r.jamSelesai || '',
    lamaIzin: r.lamaIzin || '',
    tipeIzin: r.tipeIzin || '',
    keperluan: r.keperluan || '',
    status: r.status || '',
    ttdPemohonNama: (r.ttdPemohon && r.ttdPemohon.nama) || '',
    ttdPemohonWaktu: (r.ttdPemohon && r.ttdPemohon.waktu) || '',
    ttdPemohonGambar: (r.ttdPemohon && r.ttdPemohon.signatureData) || '',
    ttdKabagNama: (r.ttdKabag && r.ttdKabag.nama) || '',
    ttdKabagId: (r.ttdKabag && r.ttdKabag.userId) || '',
    ttdKabagStatus: (r.ttdKabag && r.ttdKabag.status) || '',
    ttdKabagCatatan: (r.ttdKabag && r.ttdKabag.catatan) || '',
    ttdKabagWaktu: (r.ttdKabag && r.ttdKabag.waktu) || '',
    ttdDireksiNama: (r.ttdDireksi && r.ttdDireksi.nama) || '',
    ttdDireksiId: (r.ttdDireksi && r.ttdDireksi.userId) || '',
    ttdDireksiStatus: (r.ttdDireksi && r.ttdDireksi.status) || '',
    ttdDireksiCatatan: (r.ttdDireksi && r.ttdDireksi.catatan) || '',
    ttdDireksiWaktu: (r.ttdDireksi && r.ttdDireksi.waktu) || '',
    createdAt: r.createdAt || '',
    updatedAt: r.updatedAt || '',
  };
}

function hydrateRequest_(row) {
  return {
    id: String(row.id || ''),
    noPengajuan: String(row.noPengajuan || ''),
    jenis: String(row.jenis || 'cuti'),
    tanggalPengajuan: String(row.tanggalPengajuan || ''),
    employeeId: String(row.employeeId || ''),
    namaKaryawan: String(row.namaKaryawan || ''),
    nik: String(row.nik || ''),
    jabatan: String(row.jabatan || ''),
    bagian: String(row.bagian || ''),
    tanggalMulai: String(row.tanggalMulai || ''),
    tanggalSelesai: String(row.tanggalSelesai || ''),
    lamaCuti: row.lamaCuti !== '' ? Number(row.lamaCuti) : 0,
    jamMulai: String(row.jamMulai || ''),
    jamSelesai: String(row.jamSelesai || ''),
    lamaIzin: String(row.lamaIzin || ''),
    tipeIzin: String(row.tipeIzin || ''),
    keperluan: String(row.keperluan || ''),
    status: String(row.status || 'menunggu_kabag'),
    ttdPemohon: {
      nama: String(row.ttdPemohonNama || row.namaKaryawan || ''),
      waktu: String(row.ttdPemohonWaktu || row.createdAt || ''),
      signatureData: String(row.ttdPemohonGambar || ''),
    },
    ttdKabag: {
      nama: String(row.ttdKabagNama || ''),
      userId: String(row.ttdKabagId || ''),
      status: String(row.ttdKabagStatus || 'menunggu'),
      catatan: String(row.ttdKabagCatatan || ''),
      waktu: String(row.ttdKabagWaktu || ''),
    },
    ttdDireksi: {
      nama: String(row.ttdDireksiNama || ''),
      userId: String(row.ttdDireksiId || ''),
      status: String(row.ttdDireksiStatus || 'menunggu'),
      catatan: String(row.ttdDireksiCatatan || ''),
      waktu: String(row.ttdDireksiWaktu || ''),
    },
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
  };
}

function doGet(e) {
  try {
    ensureSheets_();
    var params = (e && e.parameter) || {};
    var token = params.token || '';
    if (!isAuthorized_(token)) {
      return jsonResponse_({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }
    var action = params.action || 'health';
    if (action === 'health') {
      return jsonResponse_({
        ok: true,
        service: 'SimaCuti Google Sheets API',
        spreadsheetName: getSpreadsheet_().getName(),
        spreadsheetUrl: getSpreadsheet_().getUrl(),
        timestamp: new Date().toISOString(),
      });
    }
    if (action === 'pull') {
      var employees = sheetToObjects_(SHEET_NAMES.EMPLOYEES).map(function (r) {
        return {
          id: String(r.id),
          nik: String(r.nik || ''),
          username: String(r.username || ''),
          nama: String(r.nama || ''),
          jabatan: String(r.jabatan || ''),
          bagian: String(r.bagian || ''),
          role: String(r.role || 'karyawan'),
          kuotaCutiTahunan: Number(r.kuotaCutiTahunan || 12),
          email: String(r.email || ''),
          telepon: String(r.telepon || ''),
          aktif: r.aktif === true || String(r.aktif).toLowerCase() === 'true',
          passwordHash: String(r.passwordHash || ''),
          createdAt: String(r.createdAt || ''),
          updatedAt: String(r.updatedAt || ''),
        };
      });
      var requests = sheetToObjects_(SHEET_NAMES.REQUESTS).map(hydrateRequest_);
      var notifications = sheetToObjects_(SHEET_NAMES.NOTIFICATIONS).map(function (n) {
        return {
          id: String(n.id),
          targetUserIds: parseJsonSafe_(n.targetUserIds, []),
          targetRoles: parseJsonSafe_(n.targetRoles, []),
          targetBagian: String(n.targetBagian || ''),
          judul: String(n.judul || ''),
          pesan: String(n.pesan || ''),
          requestId: String(n.requestId || ''),
          noPengajuan: String(n.noPengajuan || ''),
          jenis: String(n.jenis || ''),
          tipe: String(n.tipe || 'info'),
          readBy: parseJsonSafe_(n.readBy, []),
          createdAt: String(n.createdAt || ''),
        };
      });
      var settingsRows = sheetToObjects_(SHEET_NAMES.SETTINGS);
      var settings = {};
      for (var s = 0; s < settingsRows.length; s++) {
        var sk = String(settingsRows[s].key || '');
        if (sk) settings[sk] = String(settingsRows[s].value || '');
      }
      return jsonResponse_({
        ok: true,
        spreadsheetName: getSpreadsheet_().getName(),
        spreadsheetUrl: getSpreadsheet_().getUrl(),
        employees: employees,
        requests: requests,
        notifications: notifications,
        settings: settings,
        timestamp: new Date().toISOString(),
      });
    }
    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureSheets_();
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!isAuthorized_(body.token || '')) {
      return jsonResponse_({ ok: false, error: 'Token sinkronisasi tidak valid.' });
    }
    var action = body.action || '';
    if (action === 'syncAll') {
      if (Array.isArray(body.employees)) {
        writeAllRows_(SHEET_NAMES.EMPLOYEES, [
          'id', 'nik', 'username', 'nama', 'jabatan', 'bagian', 'role',
          'kuotaCutiTahunan', 'email', 'telepon', 'aktif', 'passwordHash',
          'createdAt', 'updatedAt'
        ], body.employees);
      }
      if (Array.isArray(body.requests)) {
        writeAllRows_(SHEET_NAMES.REQUESTS, [
          'id', 'noPengajuan', 'jenis', 'tanggalPengajuan', 'employeeId',
          'namaKaryawan', 'nik', 'jabatan', 'bagian', 'tanggalMulai',
          'tanggalSelesai', 'lamaCuti', 'jamMulai', 'jamSelesai', 'lamaIzin',
          'tipeIzin', 'keperluan', 'status',
          'ttdPemohonNama', 'ttdPemohonWaktu', 'ttdPemohonGambar',
          'ttdKabagNama', 'ttdKabagId', 'ttdKabagStatus', 'ttdKabagCatatan', 'ttdKabagWaktu',
          'ttdDireksiNama', 'ttdDireksiId', 'ttdDireksiStatus', 'ttdDireksiCatatan', 'ttdDireksiWaktu',
          'createdAt', 'updatedAt'
        ], body.requests.map(flattenRequest_));
      }
      if (Array.isArray(body.notifications)) {
        writeAllRows_(SHEET_NAMES.NOTIFICATIONS, [
          'id', 'targetUserIds', 'targetRoles', 'targetBagian', 'judul', 'pesan',
          'requestId', 'noPengajuan', 'jenis', 'tipe', 'readBy', 'createdAt'
        ], body.notifications);
      }
      if (body.settings && typeof body.settings === 'object') {
        var rows = Object.keys(body.settings).map(function (k) {
          return { key: k, value: String(body.settings[k] || ''), updatedAt: new Date().toISOString() };
        });
        writeAllRows_(SHEET_NAMES.SETTINGS, ['key', 'value', 'updatedAt'], rows);
      }
      return jsonResponse_({
        ok: true,
        message: 'Sinkronisasi ke Google Sheets berhasil.',
        spreadsheetName: getSpreadsheet_().getName(),
        spreadsheetUrl: getSpreadsheet_().getUrl(),
        timestamp: new Date().toISOString(),
      });
    }
    return jsonResponse_({ ok: false, error: 'Aksi POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
