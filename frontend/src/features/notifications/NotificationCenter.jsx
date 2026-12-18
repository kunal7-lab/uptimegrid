import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Wifi, WifiOff } from 'lucide-react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../store/notificationsSlice';
import { formatRelativeTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';

export function NotificationCenter() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const { items, unreadCount, socketConnected, loading } = useSelector(
    (state) => state.notifications
  );
  const { user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const handleOpenToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && user?.organizationId) {
      dispatch(fetchNotifications({ page: 1, limit: 20 }));
    }
  };

  const handleClickItem = (notif) => {
    if (!notif.isRead) {
      dispatch(markNotificationRead(notif._id));
    }
    setOpen(false);
    if (notif.resourceType === 'EmergencyRequest' && notif.resourceId) {
      navigate(`/app/emergency/${notif.resourceId}`);
    } else if (notif.resourceType === 'Reservation') {
      navigate('/app/reservations');
    } else if (notif.resourceType === 'Inventory') {
      navigate('/app/inventory');
    } else if (notif.resourceType === 'ResourceTransfer') {
      navigate('/app/resources');
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={handleOpenToggle}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center border border-[var(--ug-border)] bg-[var(--ug-surface)] text-[var(--ug-text)] transition-colors hover:border-[var(--ug-accent)] hover:text-[var(--ug-accent)] cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center bg-[var(--ug-emergency)] px-1 font-mono text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notification Center"
          className="absolute right-0 mt-2 w-80 sm:w-96 border border-[var(--ug-border-strong)] bg-[var(--ug-surface)] shadow-2xl z-50"
        >
          <div className="flex items-center justify-between border-b border-[var(--ug-border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold">Notifications</span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase ${
                  socketConnected ? 'text-[var(--ug-success)]' : 'text-[var(--ug-text-muted)]'
                }`}
                title={socketConnected ? 'Live Socket.IO connected' : 'Socket offline; REST sync'}
              >
                {socketConnected ? (
                  <Wifi className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                )}
                {socketConnected ? 'Live' : 'Sync'}
              </span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => dispatch(markAllNotificationsRead())}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ug-accent)] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--ug-border)]">
            {!user?.organizationId ? (
              <div className="p-4 text-xs text-[var(--ug-text-muted)]">
                Complete organization onboarding to receive organization alerts.
              </div>
            ) : loading && items.length === 0 ? (
              <div className="p-4 text-xs text-[var(--ug-text-muted)]">Loading notifications...</div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--ug-text-muted)]">
                No notifications yet. Real-time emergency &amp; reservation updates appear here.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => handleClickItem(item)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[var(--ug-surface-elevated)] cursor-pointer ${
                    !item.isRead ? 'bg-[var(--ug-accent-soft)]/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[var(--ug-text)]">
                      {item.title}
                    </span>
                    {!item.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 bg-[var(--ug-accent)]" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--ug-text-muted)]">{item.message}</p>
                  <div className="mt-1.5 font-mono text-[10px] text-[var(--ug-text-muted)]">
                    {formatRelativeTime(item.createdAt)}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-[var(--ug-border)] px-4 py-2 text-right">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setOpen(false);
                navigate('/app/notifications');
              }}
            >
              View All Notifications
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
