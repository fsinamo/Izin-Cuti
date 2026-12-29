import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarPlus,
  Clock,
  History,
  PieChart,
  Users,
  Database,
  KeyRound,
  Bell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type {
  AppBootstrapData,
  AppNotification,
  EmployeePublic,
  LeaveBalanceRow,
  LeavePermitRequest,
  NavTab,
  SheetsConfigPublic,
} from './types.ts';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import { OnlineGuard } from './components/OnlineGuard.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { RequestFormView } from './components/RequestFormView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { LeaveBalanceView } from './components/LeaveBalanceView.tsx';
import { EmployeesView } from './components/EmployeesView.tsx';
import { SheetsIntegrationView } from './components/SheetsIntegrationView.tsx';
import { ProfilePasswordView } from './components/ProfilePasswordView.tsx';
import { NotificationDrawer } from './components/NotificationDrawer.tsx';
import { DocumentPrintModal } from './components/DocumentPrintModal.tsx';
import { getRoleLabel } from './utils/format.ts';

interface ToastMessage {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

const DEFAULT_CONFIG: SheetsConfigPublic = {
  companyName: 'PT Nusantara Karya Mandiri',
  companyAddress: 'Jl. Jenderal Sudirman Kav. 52-53, Jakarta Selatan',
  webAppUrl: '',
  hasSyncToken: false,
  autoSync: true,
  lastSyncAt: '',
  lastSyncStatus: 'idle',
  lastSyncMessage: '',
  spreadsheetName: '',
  spreadsheetUrl: '',
};

export default function App() {
  const { isOnline, checking, recheck, markOffline } = useOnlineStatus();

  // Auth token kept in JS/React memory only (never localStorage)
  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<EmployeePublic | null>(null);
  const [authNotice, setAuthNotice] = useState<string>('');
  const [publicInfo, setPublicInfo] = useState({
    companyName: DEFAULT_CONFIG.companyName,
    companyAddress: DEFAULT_CONFIG.companyAddress,
    webAppUrlConfigured: false,
  });

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<LeavePermitRequest | null>(null);

  const [departments, setDepartments] = useState<string[]>([]);
  const [employees, setEmployees] = useState<EmployeePublic[]>([]);
  const [requests, setRequests] = useState<LeavePermitRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalanceRow[]>([]);
  const [balanceYear, setBalanceYear] = useState<number>(new Date().getFullYear());
  const [sheetsConfig, setSheetsConfig] = useState<SheetsConfigPublic>(DEFAULT_CONFIG);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string>(token);
  tokenRef.current = token;
  const bootstrapSeqRef = useRef<number>(0);
  const balanceYearRef = useRef(balanceYear);
  const userRoleRef = useRef(currentUser?.role);
  balanceYearRef.current = balanceYear;
  userRoleRef.current = currentUser?.role;

  const pushToast = useCallback((title: string, body: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, title, body, tone }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  // Load non-sensitive company info for login screen
  useEffect(() => {
    if (!isOnline) return;
    void fetch('/api/public-info', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.companyName) setPublicInfo(data);
      })
      .catch(() => {
        // online guard handles disconnect
      });
  }, [isOnline]);

  const apiFetch = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        markOffline();
        throw new Error('Koneksi internet terputus.');
      }
      const activeToken = tokenRef.current;
      let res: Response;
      try {
        res = await fetch(path, {
          ...options,
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
            ...(options.headers || {}),
          },
        });
      } catch {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          markOffline();
        }
        throw new Error('Tidak dapat terhubung ke server. Pastikan koneksi internet aktif.');
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && path !== '/api/auth/login') {
        if (tokenRef.current === activeToken || !tokenRef.current) {
          tokenRef.current = '';
          setToken('');
          setCurrentUser(null);
          setAuthNotice('Sesi Anda telah berakhir. Silakan login kembali.');
        }
      }
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Permintaan gagal (${res.status}).`);
      }
      return data as T;
    },
    [markOffline]
  );

  const loadBootstrap = useCallback(
    async (yearOverride?: number) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      const seq = ++bootstrapSeqRef.current;
      const yr = yearOverride ?? balanceYear;
      const data = await apiFetch<AppBootstrapData>(`/api/bootstrap?year=${yr}`);
      if (tokenRef.current !== activeToken || bootstrapSeqRef.current !== seq) return;
      setCurrentUser(data.user);
      setDepartments(data.departments);
      setEmployees(data.employees);
      setRequests(data.requests);
      setNotifications(data.notifications);
      setLeaveBalances(data.leaveBalances);
      setSheetsConfig(data.sheetsConfig);
      setPublicInfo({
        companyName: data.company.companyName,
        companyAddress: data.company.companyAddress,
        webAppUrlConfigured: data.company.webAppUrlConfigured,
      });
    },
    [balanceYear, apiFetch]
  );

  const loadBalances = useCallback(
    async (yr: number) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      const res = await apiFetch<{ balances: LeaveBalanceRow[] }>(`/api/leave-balances?year=${yr}`);
      if (tokenRef.current !== activeToken) return;
      setLeaveBalances(res.balances);
    },
    [apiFetch]
  );

  const loadBootstrapRef = useRef(loadBootstrap);
  const loadBalancesRef = useRef(loadBalances);
  const pushToastRef = useRef(pushToast);
  loadBootstrapRef.current = loadBootstrap;
  loadBalancesRef.current = loadBalances;
  pushToastRef.current = pushToast;

  useEffect(() => {
    if (token && isOnline) {
      void loadBootstrapRef.current().catch(() => {
        // handled inside apiFetch (e.g. 401 notice or network error)
      });
    }
  }, [token, isOnline, balanceYear]);

  // Real-time WebSocket connection for instant notifications & live table updates
  // Gracefully falls back to silent HTTP polling when WS is unavailable (e.g., Vercel serverless)
  useEffect(() => {
    if (!token || !isOnline) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let closedIntentionally = false;
    let reconnectTimer: number | undefined;
    let pollTimer: number | undefined;
    let wsOpened = false;
    let wsFailCount = 0;

    const startPolling = () => {
      if (pollTimer || closedIntentionally) return;
      pollTimer = window.setInterval(async () => {
        const activeToken = tokenRef.current;
        if (closedIntentionally || !activeToken) return;
        try {
          const [notifRes, reqRes] = await Promise.all([
            fetch('/api/notifications', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${activeToken}` },
            }),
            fetch('/api/requests', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${activeToken}` },
            }),
          ]);
          if (tokenRef.current !== activeToken) return;
          if (notifRes.ok) {
            const notifData = (await notifRes.json()) as { notifications?: AppNotification[] };
            if (Array.isArray(notifData.notifications)) {
              setNotifications(notifData.notifications);
            }
          }
          if (reqRes.ok) {
            const reqData = (await reqRes.json()) as { requests?: LeavePermitRequest[] };
            if (Array.isArray(reqData.requests)) {
              setRequests(reqData.requests);
            }
          }
        } catch {
          // ignore transient polling errors
        }
      }, 20000);
    };

    const connect = () => {
      if (closedIntentionally) return;
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
        ws = new WebSocket(wsUrl);
      } catch {
        startPolling();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        wsOpened = true;
        wsFailCount = 0;
        if (pollTimer) {
          window.clearInterval(pollTimer);
          pollTimer = undefined;
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { event: string; payload: unknown };
          if (msg.event === 'notification:new') {
            const notif = msg.payload as AppNotification;
            setNotifications((prev) =>
              prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
            );
            pushToastRef.current(notif.judul, notif.pesan, notif.tipe);
          } else if (msg.event === 'request:created') {
            const created = msg.payload as LeavePermitRequest;
            setRequests((prev) =>
              prev.some((r) => r.id === created.id) ? prev : [created, ...prev]
            );
            void loadBalancesRef.current(balanceYearRef.current).catch(() => {});
          } else if (msg.event === 'request:updated') {
            const updated = msg.payload as LeavePermitRequest;
            setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
            setSelectedRequest((curr) => (curr?.id === updated.id ? updated : curr));
            void loadBalancesRef.current(balanceYearRef.current).catch(() => {});
          } else if (msg.event === 'request:deleted') {
            const { id } = msg.payload as { id: string };
            setRequests((prev) => prev.filter((r) => r.id !== id));
            setSelectedRequest((curr) => (curr?.id === id ? null : curr));
            void loadBalancesRef.current(balanceYearRef.current).catch(() => {});
          } else if (msg.event === 'employee:updated') {
            void loadBootstrapRef.current().catch(() => {});
          } else if (msg.event === 'config:updated') {
            const cfg = msg.payload as SheetsConfigPublic;
            setSheetsConfig((prev) => ({
              ...prev,
              companyName: cfg.companyName,
              companyAddress: cfg.companyAddress,
              lastSyncAt: cfg.lastSyncAt,
              lastSyncStatus: cfg.lastSyncStatus,
              lastSyncMessage: cfg.lastSyncMessage,
              ...(userRoleRef.current === 'admin' ? cfg : {}),
            }));
            setPublicInfo((prev) => ({
              ...prev,
              companyName: cfg.companyName || prev.companyName,
              companyAddress: cfg.companyAddress || prev.companyAddress,
            }));
          } else if (msg.event === 'sync:pulled') {
            void loadBootstrapRef.current().catch(() => {});
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (closedIntentionally) return;
        if (!wsOpened) {
          wsFailCount += 1;
          if (wsFailCount >= 2) {
            startPolling();
            return;
          }
          reconnectTimer = window.setTimeout(connect, 2500);
          return;
        }
        reconnectTimer = window.setTimeout(connect, 4000);
      };
    };

    connect();
    return () => {
      closedIntentionally = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token, isOnline]);

  const handleLogin = async (username: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Gagal login.');
    }
    const { token: nextToken, user } = data as { token: string; user: EmployeePublic };
    setAuthNotice('');
    tokenRef.current = nextToken;
    setToken(nextToken);
    setCurrentUser(user);
    setActiveTab('dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear locally anyway
    }
    setAuthNotice('');
    tokenRef.current = '';
    setToken('');
    setCurrentUser(null);
    setSelectedRequest(null);
    setNotifOpen(false);
    setRequests([]);
    setNotifications([]);
  };

  const handleRequestAction = async (
    id: string,
    stage: 'kabag' | 'direksi',
    decision: 'approve' | 'reject',
    catatan: string
  ) => {
    const res = await apiFetch<{ request: LeavePermitRequest }>(`/api/requests/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ stage, decision, catatan }),
    });
    setRequests((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
    setSelectedRequest(res.request);
    void loadBalances(balanceYear);
  };

  const handleDeleteRequest = async (id: string) => {
    await apiFetch(`/api/requests/${id}`, { method: 'DELETE' });
    setRequests((prev) => prev.filter((r) => r.id !== id));
    void loadBalances(balanceYear);
  };

  const handleMarkAllRead = async () => {
    if (!currentUser) return;
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) =>
      prev.map((n) =>
        n.readBy.includes(currentUser.id)
          ? n
          : { ...n, readBy: [...n.readBy, currentUser.id] }
      )
    );
  };

  const handleClickNotification = async (notif: AppNotification) => {
    if (!currentUser) return;
    if (!notif.readBy.includes(currentUser.id)) {
      void apiFetch(`/api/notifications/${notif.id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notif.id ? { ...n, readBy: [...n.readBy, currentUser.id] } : n
        )
      );
    }
    const target = requests.find((r) => r.id === notif.requestId);
    if (target) {
      setSelectedRequest(target);
      setNotifOpen(false);
    } else {
      setActiveTab('riwayat');
      setNotifOpen(false);
    }
  };

  const unreadCount = currentUser
    ? notifications.filter((n) => !n.readBy.includes(currentUser.id)).length
    : 0;

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard; show: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { id: 'form_cuti', label: 'Form Cuti', icon: CalendarPlus, show: true },
    { id: 'form_izin', label: 'Form Izin', icon: Clock, show: true },
    { id: 'riwayat', label: 'Riwayat & Laporan', icon: History, show: true },
    { id: 'saldo_cuti', label: 'Sisa Cuti Tahunan', icon: PieChart, show: true },
    {
      id: 'karyawan',
      label: 'Master Karyawan',
      icon: Users,
      show: currentUser?.role === 'admin',
    },
    {
      id: 'integrasi',
      label: 'Google Sheets',
      icon: Database,
      show: currentUser?.role === 'admin',
    },
    { id: 'profil', label: 'Akun & Perusahaan', icon: KeyRound, show: true },
  ];

  const handleNav = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const pageTitle = navItems.find((i) => i.id === activeTab)?.label || 'Dashboard';

  return (
    <OnlineGuard isOnline={isOnline} checking={checking} onRetry={() => void recheck()}>
      {!currentUser ? (
        <LoginScreen
          companyName={publicInfo.companyName}
          companyAddress={publicInfo.companyAddress}
          sheetsConfigured={publicInfo.webAppUrlConfigured}
          notice={authNotice}
          onLogin={handleLogin}
        />
      ) : (
        <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
          {/* Mobile sidebar backdrop */}
          {mobileMenuOpen && (
            <div
              className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
          )}

          {/* Sidebar */}
          <aside
            className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-[236px] sm:w-[256px] shrink-0 bg-[#0F172A] text-slate-200 flex flex-col justify-between transition-transform duration-200 ${
              mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
            }`}
          >
            <div className="flex flex-col min-h-0 flex-1">
              <div className="px-4 py-4 sm:px-5 sm:py-5 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src="/icon.svg" alt="SimaCuti" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shrink-0" />
                  <span className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                    SimaCuti
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Tutup menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="p-3 space-y-1 overflow-y-auto flex-1">
                {navItems
                  .filter((item) => item.show)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#1D4ED8] text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
              </nav>
            </div>

            <div className="p-4 border-t border-slate-800 space-y-3">
              <PWAInstallButton variant="sidebar" />
              <div className="text-xs">
                <div className="font-semibold text-white truncate">{currentUser.nama}</div>
                <div className="text-slate-400 truncate mt-0.5">
                  {getRoleLabel(currentUser.role)} · {currentUser.bagian}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>

          {/* Main Workspace */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Top Bar */}
            <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-white border-b border-slate-200 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Buka menu navigasi"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm">
                  <span className="hidden sm:inline text-slate-400 whitespace-nowrap truncate max-w-[200px]">
                    {sheetsConfig.companyName}
                  </span>
                  <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
                  <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
                    {pageTitle}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:block">
                  <PWAInstallButton variant="header" />
                </div>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className="relative inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Buka notifikasi"
                >
                  <Bell className="w-4 h-4 text-slate-600" />
                  <span className="hidden sm:inline">Notifikasi</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </div>
            </header>

            {/* Content */}
            <main className="no-print flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
              {activeTab === 'dashboard' && (
                <DashboardView
                  currentUser={currentUser}
                  requests={requests}
                  leaveBalances={leaveBalances}
                  employeesCount={employees.filter((e) => e.aktif).length}
                  companyName={sheetsConfig.companyName}
                  companyAddress={sheetsConfig.companyAddress}
                  onNavigate={handleNav}
                  onSelectRequest={setSelectedRequest}
                />
              )}

              {activeTab === 'form_cuti' && (
                <RequestFormView
                  mode="cuti"
                  currentUser={currentUser}
                  employees={employees}
                  leaveBalances={leaveBalances}
                  apiFetch={apiFetch}
                  onCreated={(req) => {
                    setRequests((prev) =>
                      prev.some((r) => r.id === req.id) ? prev : [req, ...prev]
                    );
                    void loadBalances(balanceYear);
                  }}
                />
              )}

              {activeTab === 'form_izin' && (
                <RequestFormView
                  mode="izin"
                  currentUser={currentUser}
                  employees={employees}
                  leaveBalances={leaveBalances}
                  apiFetch={apiFetch}
                  onCreated={(req) => {
                    setRequests((prev) =>
                      prev.some((r) => r.id === req.id) ? prev : [req, ...prev]
                    );
                  }}
                />
              )}

              {activeTab === 'riwayat' && (
                <HistoryView
                  requests={requests}
                  currentUser={currentUser}
                  departments={departments}
                  companyName={sheetsConfig.companyName}
                  companyAddress={sheetsConfig.companyAddress}
                  onSelectRequest={setSelectedRequest}
                />
              )}

              {activeTab === 'saldo_cuti' && (
                <LeaveBalanceView
                  balances={leaveBalances}
                  selectedYear={balanceYear}
                  onYearChange={(yr) => {
                    setBalanceYear(yr);
                    void loadBalances(yr);
                  }}
                  companyName={sheetsConfig.companyName}
                  companyAddress={sheetsConfig.companyAddress}
                />
              )}

              {activeTab === 'karyawan' && currentUser.role === 'admin' && (
                <EmployeesView
                  employees={employees}
                  currentUser={currentUser}
                  departments={departments}
                  apiFetch={apiFetch}
                  onRefresh={() => loadBootstrap()}
                />
              )}

              {activeTab === 'integrasi' && currentUser.role === 'admin' && (
                <SheetsIntegrationView
                  config={sheetsConfig}
                  apiFetch={apiFetch}
                  onConfigUpdated={(next) => {
                    bootstrapSeqRef.current += 1;
                    setSheetsConfig(next);
                    setPublicInfo((prev) => ({
                      ...prev,
                      companyName: next.companyName || prev.companyName,
                      companyAddress: next.companyAddress || prev.companyAddress,
                      webAppUrlConfigured: Boolean(next.webAppUrl),
                    }));
                  }}
                  onRefreshAll={() => loadBootstrap()}
                />
              )}

              {activeTab === 'profil' && (
                <ProfilePasswordView
                  user={currentUser}
                  companyName={sheetsConfig.companyName}
                  companyAddress={sheetsConfig.companyAddress}
                  apiFetch={apiFetch}
                  onCompanyUpdated={(next) => {
                    bootstrapSeqRef.current += 1;
                    setSheetsConfig(next);
                    setPublicInfo((prev) => ({
                      ...prev,
                      companyName: next.companyName || prev.companyName,
                      companyAddress: next.companyAddress || prev.companyAddress,
                    }));
                  }}
                  onTokenUpdated={(nextToken) => {
                    tokenRef.current = nextToken;
                    setToken(nextToken);
                  }}
                  onDataReset={async () => {
                    await loadBootstrap();
                  }}
                />
              )}
            </main>

            <footer className="no-print border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-3 text-[11px] sm:text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-semibold text-slate-700">{sheetsConfig.companyName}</span>
                <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                <span>{sheetsConfig.companyAddress}</span>
              </div>
              <span className="text-slate-400 whitespace-nowrap">SimaCuti</span>
            </footer>
          </div>

          {/* Real-Time Notification Drawer */}
          <NotificationDrawer
            open={notifOpen}
            notifications={notifications}
            currentUserId={currentUser.id}
            onClose={() => setNotifOpen(false)}
            onMarkAllRead={() => void handleMarkAllRead()}
            onClickNotification={(n) => void handleClickNotification(n)}
          />

          {/* Printable Formal Document & Approval Modal */}
          {selectedRequest && (
            <DocumentPrintModal
              request={selectedRequest}
              currentUser={currentUser}
              companyName={sheetsConfig.companyName}
              companyAddress={sheetsConfig.companyAddress}
              onClose={() => setSelectedRequest(null)}
              onAction={handleRequestAction}
              onDelete={handleDeleteRequest}
            />
          )}

          {/* Live Toast Notifications */}
          {toasts.length > 0 && (
            <div className="no-print fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-4 sm:right-4 z-50 space-y-2 sm:max-w-sm sm:w-full pointer-events-none">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  className="pointer-events-auto rounded-xl border border-slate-200 bg-white p-3 sm:p-4 shadow-lg text-xs"
                >
                  <div className="font-semibold text-slate-900 text-xs">{t.title}</div>
                  <div className="text-[11px] sm:text-xs text-slate-600 mt-0.5">{t.body}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </OnlineGuard>
  );
}
