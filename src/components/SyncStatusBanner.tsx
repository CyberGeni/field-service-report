import React from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';

interface SyncStatusBannerProps {
  online: boolean;
  syncing: boolean;
  pendingChanges: number;
}

/**
 * Says out loud when work is only on the phone.
 *
 * Hours are the whole point of this app, so a user who logs time on a doorstep with
 * no signal needs to see that it was kept and that it has not gone up yet - silence
 * would read as either "lost" or "sent", and it is neither.
 */
const SyncStatusBanner: React.FC<SyncStatusBannerProps> = ({
  online,
  syncing,
  pendingChanges
}) => {
  if (online && pendingChanges === 0) return null;

  const waiting = pendingChanges === 1 ? '1 change' : `${pendingChanges} changes`;

  return (
    <div
      role="status"
      className={`min-h-[44px] flex items-center gap-2.5 rounded-control px-3.5 py-2.5 mb-4 text-sm font-semibold ${
        online ? 'bg-blue-50 text-blue-800' : 'bg-amber-50 text-amber-900'
      }`}
    >
      {online ? (
        <RefreshCw size={16} className={`flex-shrink-0 ${syncing ? 'animate-spin' : ''}`} />
      ) : (
        <CloudOff size={16} className="flex-shrink-0" />
      )}
      <p>
        {online
          ? syncing
            ? `Syncing ${waiting}…`
            : `${waiting} waiting to sync`
          : pendingChanges > 0
            ? `Offline · ${waiting} saved on this phone`
            : 'Offline · everything is saved on this phone'}
      </p>
    </div>
  );
};

export default SyncStatusBanner;
