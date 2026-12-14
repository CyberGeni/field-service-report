import React from 'react';
import { CalendarCheck, Copy, Timer } from 'lucide-react';
import { AuthShell } from './AuthParts';

interface SplashScreenProps {
  onSignIn: () => void;
  onSignUp: () => void;
}

const PROMISES = [
  { icon: CalendarCheck, tone: 'bg-blue-50 text-blue-600', title: 'A plan for every month', detail: 'Your target, spread over the days you go out' },
  { icon: Timer, tone: 'bg-purple-50 text-purple-600', title: 'Log as you go', detail: 'A timer, return visits and studies in one place' },
  { icon: Copy, tone: 'bg-emerald-50 text-emerald-600', title: 'Report in one tap', detail: 'Copy the month’s report, ready to send' }
];

/** Brand, what the app is for in one line, three plain promises, and the two ways in */
const SplashScreen: React.FC<SplashScreenProps> = ({ onSignIn, onSignUp }) => (
  <AuthShell className="pt-[max(72px,env(safe-area-inset-top))]">
    <div className="flex flex-col gap-5">
      <img src="/icon-192.png" alt="" width={64} height={64} className="w-16 h-16 rounded-[20px] shadow-[0_8px_20px_rgba(37,99,235,0.28)]" />
      <div className="flex flex-col gap-3.5">
        <h1 className="font-display text-[40px] leading-none font-bold tracking-[-0.03em] text-ink">trackah</h1>
        <p className="text-[19px] leading-snug text-gray-700">Your ministry hours, planned for and counted, without the paperwork.</p>
      </div>
    </div>

    <ul className="mt-11 flex flex-col gap-7">
      {PROMISES.map(({ icon: Icon, tone, title, detail }) => (
        <li key={title} className="flex items-start gap-3.5">
          <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${tone}`} aria-hidden="true">
            <Icon size={20} />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[17px] font-semibold text-ink">{title}</span>
            <span className="text-[15px] leading-snug text-gray-600">{detail}</span>
          </span>
        </li>
      ))}
    </ul>

    <div className="mt-auto pt-10 flex flex-col gap-3.5">
      <button onClick={onSignUp} className="h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-[17px] font-semibold">
        Create an account
      </button>
      <button onClick={onSignIn} className="h-14 rounded-2xl bg-page hover:bg-gray-200 text-ink text-[17px] font-semibold">
        I already have an account
      </button>
      <p className="mt-2 text-center text-sm text-gray-600">Works offline, and syncs when you’re back online</p>
    </div>
  </AuthShell>
);

export default SplashScreen;
