import React from 'react';
import { motion } from 'motion/react';
import { BarChart3, Clock, Home, Calendar, Settings, Users } from 'lucide-react';
import { spring } from '../lib/motion';

interface NavigationProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  timerRunning?: boolean;
}

const TABS = [
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'log', label: 'Log', icon: Clock },
  { id: 'home', label: 'Home', icon: Home },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'students', label: 'People', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings }
];

/** The tab bar floats over the page as a rounded pill, clear of the phone's home bar */
const Navigation: React.FC<NavigationProps> = ({ activeTab, onTabChange, timerRunning = false }) => (
  <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-40 px-3 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] pointer-events-none">
    <div className="pointer-events-auto max-w-md mx-auto grid grid-cols-6 p-1.5 rounded-card bg-white/90 backdrop-blur-xl border border-gray-900/[0.08] shadow-float">
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            aria-current={active ? 'page' : undefined}
            className={`relative h-[52px] rounded-[18px] flex flex-col items-center justify-center gap-[3px] text-[11px] ${
              active ? 'text-blue-700 font-bold' : 'text-gray-600 font-semibold hover:text-gray-800'
            }`}
          >
            {/* One highlight shared by every tab, so it slides to the new one rather
                than blinking out here and in over there */}
            {active && (
              <motion.span layoutId="nav-highlight" transition={spring} className="absolute inset-0 rounded-[18px] bg-blue-50" aria-hidden="true" />
            )}
            <span className="relative">
              <Icon size={22} aria-hidden="true" />
              {id === 'log' && timerRunning && (
                <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white" aria-label="Timer running">
                  <span className="absolute inset-0 bg-red-500 rounded-full animate-ping opacity-75" />
                </span>
              )}
            </span>
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  </nav>
);

export default Navigation;
