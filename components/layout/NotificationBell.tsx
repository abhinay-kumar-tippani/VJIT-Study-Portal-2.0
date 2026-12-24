'use client';

import { useEffect, useState, useRef } from 'react';
import { Bell, Check, Clock } from 'lucide-react';

export interface NotificationItem {
  _id: string;
  notificationId: string;
  studentRollNo: string;
  message: string;
  isRead: boolean;
  relatedReportId: string;
  createdAt: string;
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (notificationId: string) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.notificationId === notificationId ? { ...n, isRead: true } : n))
        );
        window.dispatchEvent(new Event('notifications-updated'));
      }
    } catch {
      // silent
    }
  };

  const markAllAsRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        window.dispatchEvent(new Event('notifications-updated'));
      }
    } catch {
      // silent
    }
  };

  return (
    <div className="relative z-40" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-study text-secondary hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#B91C1C] text-white text-[11px] font-semibold leading-none tabular-nums ring-2 ring-surface">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="region"
          aria-label="Notifications"
          className="absolute md:left-0 md:right-auto right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] bg-surface rounded-study border border-border shadow-elevated overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
            <span className="font-semibold text-sm text-primary">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[13px] font-medium text-accent hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-border">
            {notifications.length === 0 ? (
              <div className="p-6 text-center study-meta space-y-2">
                <Bell className="w-6 h-6 text-secondary mx-auto opacity-60" aria-hidden="true" />
                <p>No notifications yet.</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif._id}
                  className={`p-3.5 flex gap-3 ${notif.isRead ? 'opacity-70' : 'bg-surface-hover/60'}`}
                >
                  <div className="flex-1 space-y-1 min-w-0">
                    <p className="text-sm text-primary leading-snug break-words">{notif.message}</p>
                    <div className="flex items-center gap-1.5 study-meta tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{new Date(notif.createdAt).toLocaleDateString('en-IN')}</span>
                    </div>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => markAsRead(notif.notificationId)}
                      className="min-w-[36px] min-h-[36px] rounded-lg border border-border bg-surface hover:bg-surface-hover text-accent flex items-center justify-center flex-shrink-0 cursor-pointer"
                      aria-label="Mark notification as read"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
