import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../store/notificationsSlice';
import { formatDateTime } from '../../utils/formatters';

export function NotificationsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { items, unreadCount, loading, socketConnected } = useSelector(
    (state) => state.notifications
  );
  const [unreadOnly, setUnreadOnly] = useState(false);

  useEffect(() => {
    dispatch(fetchNotifications({ page: 1, limit: 40, ...(unreadOnly ? { unreadOnly: true } : {}) }));
  }, [dispatch, unreadOnly]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">REAL-TIME ALERTS</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold">Notification Center</h1>
          <p className="mt-1 text-xs text-(--ug-text-muted)">
            Socket.IO status: {socketConnected ? 'Connected (Live)' : 'Disconnected (REST Sync)'} •{' '}
            {unreadCount} unread
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={unreadOnly ? 'primary' : 'outline'}
            onClick={() => setUnreadOnly((prev) => !prev)}
          >
            {unreadOnly ? 'Showing Unread' : 'Filter Unread'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              dispatch(
                fetchNotifications({ page: 1, limit: 40, ...(unreadOnly ? { unreadOnly: true } : {}) })
              )
            }
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </Button>
          {unreadCount > 0 && (
            <Button size="sm" onClick={() => dispatch(markAllNotificationsRead())}>
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </Button>
          )}
        </div>
      </div>

      {loading && items.length === 0 ? (
        <CardListSkeleton count={2} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="Emergency requests, supplier quotes, stock confirmations, and reservation updates appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n._id}
              className={`flex flex-wrap items-center justify-between gap-3 ${
                !n.isRead ? 'border-(--ug-accent)/60 bg-(--ug-accent-soft)/30' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge tone={!n.isRead ? 'amber' : 'neutral'}>{n.type}</Badge>
                  <span className="font-mono text-[11px] text-(--ug-text-muted)">
                    {formatDateTime(n.createdAt)}
                  </span>
                </div>
                <div className="font-display text-sm font-bold">{n.title}</div>
                <p className="text-xs text-(--ug-text-muted)">{n.message}</p>
              </div>

              <div className="flex items-center gap-2">
                {!n.isRead && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => dispatch(markNotificationRead(n._id))}
                  >
                    Mark Read
                  </Button>
                )}
                {n.resourceType === 'EmergencyRequest' && n.resourceId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/app/emergency/${n.resourceId}`)}
                  >
                    Open SOS →
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
