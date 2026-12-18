import React, { useState } from 'react';
import { Bell, CheckCheck, Mail, X } from 'lucide-react';
import { useBdc } from '../context/BdcContext';
import { formatShortDate, formatTimeOnly } from '../utils/calculations';

interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({ open, onClose }) => {
  const { db, currentUser, markNotificationRead, markAllNotificationsRead } = useBdc();
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  if (!open || !currentUser) return null;

  const myNotifications = db.notifications.filter((n) => n.userId === currentUser.id);
  const unreadCount = myNotifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-white h-full border-l border-slate-200/90 flex flex-col"
        onClick={(e) => e.stopPropagation()}
        aria-label="Centro de notificaciones y recordatorios"
      >
        <div aria-hidden="true" className="h-1 w-full wohrx-top-strip shrink-0" />
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#003f9b]" />
            <h2 className="text-base font-semibold text-[#002863]">
              Recordatorios y avisos
            </h2>
            {unreadCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-teal-700 font-medium">
                · {unreadCount} sin leer
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            aria-label="Cerrar notificaciones"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {unreadCount > 0 && (
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={() => markAllNotificationsRead(currentUser.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Marcar todas como leídas</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {myNotifications.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No tenés avisos pendientes</p>
              <p className="text-xs text-slate-500 mt-1">
                Acá vas a ver recordatorios de BDC, revisiones listas y avisos por correo simulado.
              </p>
            </div>
          ) : (
            myNotifications.map((notif) => {
              const showEmail = selectedEmailId === notif.id;
              return (
                <div
                  key={notif.id}
                  className={`px-6 py-4 transition-colors ${notif.read ? 'bg-white' : 'bg-[#eef3fb]/70'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{notif.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {formatShortDate(notif.createdAt)} · {formatTimeOnly(notif.createdAt)}
                        {!notif.read ? ' · Nuevo' : ''}
                      </p>
                    </div>
                    {!notif.read && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(notif.id)}
                        className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        Marcar leída
                      </button>
                    )}
                  </div>

                  <p className="mt-2 text-sm text-slate-700 leading-relaxed">{notif.message}</p>

                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setSelectedEmailId(showEmail ? null : notif.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{showEmail ? 'Ocultar simulación de email' : 'Ver email simulado'}</span>
                    </button>

                    {showEmail && (
                      <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                        <p className="font-medium text-slate-900">Para: {currentUser.name}</p>
                        <p className="font-medium text-slate-800">Asunto: {notif.emailSubject}</p>
                        <p className="text-slate-600 pt-1 leading-relaxed">{notif.emailPreview}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
