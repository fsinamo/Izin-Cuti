import React, { useState } from 'react';
import { UserPlus, Edit3, Trash2, X, KeyRound } from 'lucide-react';
import type { EmployeePublic, UserRole } from '../types.ts';
import { getRoleLabel } from '../utils/format.ts';

interface EmployeesViewProps {
  employees: EmployeePublic[];
  currentUser: EmployeePublic;
  departments: string[];
  apiFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
  onRefresh: () => Promise<void>;
}

const ALL_ROLES: { value: UserRole; label: string }[] = [
  { value: 'karyawan', label: 'Karyawan (User Biasa)' },
  { value: 'kepala_bagian', label: 'Kepala Bagian' },
  { value: 'direksi', label: 'Direksi' },
  { value: 'payroll', label: 'Bagian Payroll' },
  { value: 'admin', label: 'Admin HRD' },
];

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  employees,
  currentUser,
  departments,
  apiFetch,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeePublic | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [nik, setNik] = useState('');
  const [nama, setNama] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [bagian, setBagian] = useState(departments[0] || 'Operasional');
  const [role, setRole] = useState<UserRole>('karyawan');
  const [kuotaCutiTahunan, setKuotaCutiTahunan] = useState(12);
  const [email, setEmail] = useState('');
  const [telepon, setTelepon] = useState('');
  const [aktif, setAktif] = useState(true);

  const openCreate = () => {
    setEditing(null);
    setNik('');
    setNama('');
    setUsername('');
    setPassword('');
    setJabatan('');
    setBagian(departments[0] || 'Operasional');
    setRole('karyawan');
    setKuotaCutiTahunan(12);
    setEmail('');
    setTelepon('');
    setAktif(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeePublic) => {
    setEditing(emp);
    setNik(emp.nik);
    setNama(emp.nama);
    setUsername(emp.username);
    setPassword('');
    setJabatan(emp.jabatan);
    setBagian(emp.bagian);
    setRole(emp.role);
    setKuotaCutiTahunan(emp.kuotaCutiTahunan);
    setEmail(emp.email);
    setTelepon(emp.telepon);
    setAktif(emp.aktif);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/employees/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nik,
            nama,
            username,
            jabatan,
            bagian,
            role,
            kuotaCutiTahunan,
            email,
            telepon,
            aktif,
            ...(password.trim() ? { newPassword: password } : {}),
          }),
        });
      } else {
        await apiFetch('/api/employees', {
          method: 'POST',
          body: JSON.stringify({
            nik,
            nama,
            username,
            password,
            jabatan,
            bagian,
            role,
            kuotaCutiTahunan,
            email,
            telepon,
          }),
        });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data karyawan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/employees/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus karyawan.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = employees.filter((e) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${e.nik} ${e.nama} ${e.username} ${e.jabatan} ${e.bagian} ${e.role}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900">
            Master Data Karyawan & Hak Akses
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
            Daftarkan seluruh karyawan, atur jabatan, kuota cuti tahunan, hak akses, dan password awal.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold px-4 py-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Karyawan
        </button>
      </div>

      <div className="max-w-sm">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari NIK, nama, username, atau bagian..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">NIK / Username</th>
                <th className="py-3 px-4 whitespace-nowrap">Nama & Jabatan</th>
                <th className="py-3 px-4 whitespace-nowrap">Bagian</th>
                <th className="py-3 px-4 whitespace-nowrap">Hak Akses</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Kuota Cuti</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono text-xs font-semibold text-slate-900">{emp.nik}</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">@{emp.username}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">{emp.nama}</div>
                    <div className="text-[11px] text-slate-500 whitespace-nowrap mt-0.5">{emp.jabatan}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700">{emp.bagian}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-800">
                    {getRoleLabel(emp.role)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums text-xs text-slate-700">
                    {emp.kuotaCutiTahunan} hr/thn
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs">
                    <span className={emp.aktif ? 'text-emerald-700 font-semibold' : 'text-slate-400 font-medium'}>
                      {emp.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(emp)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 text-xs font-medium cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Ubah / Password
                      </button>
                      {emp.id !== currentUser.id && (
                        confirmDeleteId === emp.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDelete(emp.id)}
                              className="rounded-md bg-red-700 text-white px-2 py-1 text-xs font-semibold cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(emp.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label={`Hapus ${emp.nama}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 overflow-y-auto p-4 flex items-center justify-center">
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                {editing ? `Ubah Data Karyawan · ${editing.nama}` : 'Daftarkan Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIK</label>
                  <input
                    required
                    value={nik}
                    onChange={(e) => setNik(e.target.value)}
                    placeholder="KRY-002"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Nama lengkap karyawan"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username Login</label>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                    placeholder="andi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-slate-500" />
                    {editing ? 'Reset Password (opsional)' : 'Password Awal'}
                  </label>
                  <input
                    type="password"
                    required={!editing}
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={editing ? 'Kosongkan jika tidak diubah' : 'Min. 4 karakter'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bagian / Departemen</label>
                  <input
                    list="dept-options"
                    required
                    value={bagian}
                    onChange={(e) => setBagian(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <datalist id="dept-options">
                    {departments.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan</label>
                  <input
                    required
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    placeholder="Staf Administrasi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hak Akses (Role)</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kuota Cuti / Tahun (Hari)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={kuotaCutiTahunan}
                    onChange={(e) => setKuotaCutiTahunan(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@perusahaan.co.id"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon</label>
                  <input
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              {editing && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={aktif}
                    onChange={(e) => setAktif(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Akun aktif (dapat login ke aplikasi)
                </label>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  {busy ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Daftarkan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
