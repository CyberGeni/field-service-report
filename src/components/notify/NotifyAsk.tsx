import React, { useState } from 'react';
import { Bell, CalendarDays, FileText, Users } from 'lucide-react';
import BottomSheet from '../ui/BottomSheet';
import Button from '../ui/Button';
import { useToast } from '../ui/toast';
import { markAsked, turnOnNotifications } from '../../utils/notifications';
import { track } from '../../lib/analytics';

interface NotifyAskProps {
  open: boolean;
  onClose: () => void;
}

const POINTS = [
  { icon: CalendarDays, tone: 'bg-blue-50 text-blue-600', title: 'On your field days', detail: 'What today’s plan asks for, before you head out' },
  { icon: Users, tone: 'bg-purple-100 text-purple-700', title: 'When someone is due', detail: 'Return visits and Bible studies, on the day' },
  { icon: FileText, tone: 'bg-amber-50 text-amber-700', title: 'When your report is due', detail: 'On the 1st, until you mark it sent' }
];

/**
 * The one-time ask for reminders. Shown once to everyone, including people who used the
 * app before reminders existed; answering either way stops it coming back, and the
 * same switches live in Settings.
 */
const NotifyAsk: React.FC<NotifyAskProps> = ({ open, onClose }) => {
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();

  const close = () => {
    if (open) track('reminders_answered', { result: 'not_now' });
    markAsked();
    onClose();
  };

  const turnOn = async () => {
    setBusy(true);
    const result = await turnOnNotifications();
    setBusy(false);
    track('reminders_answered', { result });
    markAsked();
    if (result === 'on') {
      addToast({ type: 'success', title: 'Reminders on', description: 'Change them any time in Settings' });
    } else if (result === 'denied') {
      addToast({ type: 'info', title: 'Reminders are blocked', description: 'Allow notifications for trackah in your browser settings to turn them on' });
    } else if (result === 'install-first') {
      addToast({ type: 'info', title: 'Add trackah to your Home Screen', description: 'On iPhone, reminders work once the app is on your Home Screen. Share, then Add to Home Screen.' });
    } else {
      addToast({ type: 'info', title: 'Not on this browser', description: 'This browser can’t show reminders' });
    }
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={close} labelledBy="notify-ask-title">
      <div className="overflow-y-auto overscroll-contain">
        <div className="px-6 pt-6 pb-2 flex flex-col items-center gap-4 text-center">
          <span className="w-[72px] h-[72px] rounded-[22px] bg-blue-50 text-blue-600 flex items-center justify-center" aria-hidden="true">
            <Bell size={34} />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id="notify-ask-title" className="font-display text-2xl font-bold tracking-[-0.01em] text-ink">A nudge when it matters</h2>
            <p className="text-base leading-snug text-gray-600">A few quiet reminders, only on days that need one.</p>
          </div>
        </div>
        <ul className="px-7 pt-6 pb-2 flex flex-col gap-5">
          {POINTS.map(({ icon: Icon, tone, title, detail }) => (
            <li key={title} className="flex items-center gap-3.5">
              <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${tone}`} aria-hidden="true">
                <Icon size={20} />
              </span>
              <span className="flex flex-col gap-px">
                <span className="text-base font-semibold text-ink">{title}</span>
                <span className="text-sm text-gray-600">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="px-7 pt-4 text-[13px] leading-snug text-gray-600">You can change each one, or turn them all off, in Settings.</p>
      </div>
      <div className="px-6 pt-6 pb-5 flex flex-col gap-2">
        <Button onClick={turnOn} disabled={busy}>
          {busy ? 'Asking your phone…' : 'Turn on reminders'}
        </Button>
        <Button variant="text" size="md" onClick={close} disabled={busy} className="text-gray-700">
          Not now
        </Button>
      </div>
    </BottomSheet>
  );
};

export default NotifyAsk;
