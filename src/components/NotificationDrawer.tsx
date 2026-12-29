import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import type { AppNotification } from '../types.ts';
import { formatRelativeTime } from '../utils/format.ts';

interface NotificationDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  currentUserId: string;
  onClose: () => void;
  onMarkAllRead: () => void;
  onClickNotification: (notif: AppNotification) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  notifications,
  currentUserId,
  onClose,
  onMarkAllRead,
  onClickNotification,
}) => {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.readBy.includes(currentUserId)).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-sm sm:max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-slate-700" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">Notifikasi Real-Time</h3>
            {unreadCount > 0 && (
              <span className="text-xs font-mono text-[#1D4ED8] font-semibold">
                ({unreadCount})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tandai dibaca
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada notifikasi pembaruan status pengajuan.
            </div>
          ) : (
            notifications.map((n) => {
              const unread = !n.readBy.includes(currentUserId);
              const toneClass =
                n.tipe === 'success'
                  ? 'text-emerald-700'
                  : n.tipe === 'error'
                  ? 'text-red-700'
                  : n.tipe === 'warning'
                  ? 'text-amber-700'
                  : 'text-[#1D4ED8]';
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onClickNotification(n)}
                  className={`w-full text-left px-5 py-4 hover:bg-slate-50 transition-colors cursor-pointer ${
                    unread ? 'bg-blue-50/40' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className={`text-xs font-semibold ${toneClass}`}>{n.judul}</p>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed">{n.pesan}</p>
                  {n.noPengajuan && (
                    <div className="text-[11px] font-mono text-slate-500 mt-1.5">
                      {n.noPengajuan} · Klik untuk lihat dokumen
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
