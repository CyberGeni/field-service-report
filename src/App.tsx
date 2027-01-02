import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import Navigation from './components/Navigation';
import { dur, ease } from './lib/motion';
import LogTab from './components/LogTab';
import HomeTab from './components/HomeTab';
import CalendarTab from './components/CalendarTab';
import PeopleTab from './components/PeopleTab';
import StatsPage from './components/StatsPage';
import ErrorBoundary from './components/ErrorBoundary';
import SettingsTab from './components/SettingsTab';
import MonthlyReportPrompt from './components/MonthlyReportPrompt';
import SyncStatusBanner from './components/SyncStatusBanner';
import SplashScreen from './components/auth/SplashScreen';
import SignInForm from './components/auth/SignInForm';
import SignUpForm from './components/auth/SignUpForm';
import ForgotPasswordForm from './components/auth/ForgotPasswordForm';
import ProfileSetup from './components/ProfileSetup';
import NotifyAsk from './components/notify/NotifyAsk';
import { ensurePushSubscription, hasBeenAsked } from './utils/notifications';
import { useStorage } from './hooks/useStorage';
import { getPendingReportMonth, useReportSubmissions } from './hooks/useReportSubmissions';
import { useTimer } from './hooks/useTimer';
import { useAuth } from './hooks/useAuth';
import { useProfile } from './hooks/useProfile';
import { hasHourRequirement } from './utils/serviceTypes';
import { getMonthPlanToSave } from './utils/calculations';
import { usePlanClock } from './hooks/usePlanClock';
import { identifyUser, track } from './lib/analytics';

type AuthView = 'splash' | 'signin' | 'signup' | 'forgot-password';

function App() {
  const [activeTab, setActiveTab] = useState('home');
  // A person tapped somewhere else (today's visit list) to open on the People tab
  const [openPersonId, setOpenPersonId] = useState<string | null>(null);
  const [authView, setAuthView] = useState<AuthView>('splash');
  // Dismissing only quiets the report prompt for this visit - it is deliberately not
  // persisted, so an unsent report is waiting again next time the app opens.
  const [reportPromptDismissed, setReportPromptDismissed] = useState(false);
  const {
    records,
    settings,
    loading: storageLoading,
    online,
    syncing,
    pendingChanges,
    saveRecord,
    deleteRecord,
    updateSettings
  } = useStorage();
  const { timerState, startTimer, pauseTimer, stopTimer, setServiceType } = useTimer();
  const { user, loading: authLoading, signIn, signUp, signOut, resetPassword } = useAuth();
  const { profile, loading: profileLoading, createProfile, updateProfile, uploadAvatar, getDefaultTargets } = useProfile(user);
  const { isSubmitted, markSubmitted, getCarryoverInto, trackingStartMonth } =
    useReportSubmissions(user?.id);

  // Events belong to the account by its id alone; service type helps split usage
  const userId = user?.id;
  const serviceType = profile?.service_type;
  useEffect(() => {
    if (userId) identifyUser(userId, serviceType ? { service_type: serviceType } : undefined);
  }, [userId, serviceType]);

  const signedInWithProfile = Boolean(user && profile);
  useEffect(() => {
    if (signedInWithProfile) track('tab_viewed', { tab: activeTab });
  }, [activeTab, signedInWithProfile]);

  const pendingReportMonth = getPendingReportMonth(records, isSubmitted, trackingStartMonth);

  // The reminders opt-in, asked once of everyone - people who used the app before
  // reminders existed included - a moment after the app has opened
  const [notifyAskOpen, setNotifyAskOpen] = useState(false);
  useEffect(() => {
    if (!user || !profile || hasBeenAsked()) return;
    const timer = window.setTimeout(() => setNotifyAskOpen(true), 1200);
    return () => window.clearTimeout(timer);
  }, [user, profile]);

  // A phone with reminders on stays subscribed, with its settings and time zone up to date
  useEffect(() => {
    if (user) void ensurePushSubscription();
  }, [user]);

  // A tapped reminder opens the screen it is about: ?tab=log, ?tab=students&person=…
  // On a cold start that arrives as the page address; with the app already open, the
  // service worker passes it along as a message.
  useEffect(() => {
    const TABS = ['home', 'calendar', 'log', 'stats', 'students', 'settings'];
    const open = (href: string) => {
      let url: URL;
      try {
        url = new URL(href, window.location.origin);
      } catch {
        return;
      }
      const person = url.searchParams.get('person');
      const tab = url.searchParams.get('tab');
      if (person) {
        setOpenPersonId(person);
        setActiveTab('students');
      } else if (tab && TABS.includes(tab)) {
        setActiveTab(tab);
      }
    };

    const here = new URL(window.location.href);
    if (here.searchParams.has('tab') || here.searchParams.has('person')) {
      open(here.href);
      here.searchParams.delete('tab');
      here.searchParams.delete('person');
      window.history.replaceState(window.history.state, '', here.pathname + here.search + here.hash);
    }

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'notification-open' && typeof event.data.url === 'string') open(event.data.url);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);

  // Register service worker for PWA (production only). In dev the SW would
  // cache Vite's source modules and serve a stale, half-broken module graph,
  // so instead we tear down any SW/caches a previous build left behind.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js')
        .then(registration => {
          console.log('SW registered: ', registration);
        })
        .catch(registrationError => {
          console.log('SW registration failed: ', registrationError);
        });
      return;
    }

    navigator.serviceWorker.getRegistrations()
      .then(registrations => Promise.all(registrations.map(r => r.unregister())))
      .then(() => (typeof caches !== 'undefined' ? caches.keys() : []))
      .then(keys => Promise.all(keys.map(key => caches.delete(key))))
      .catch(err => console.warn('SW cleanup failed:', err));
  }, []);

  // Update settings when profile changes (only for service types with requirements)
  useEffect(() => {
    // Never before the user's own settings have loaded: applying a service type's
    // default targets to the placeholder settings would write the default field
    // service days over whatever they had actually saved.
    if (storageLoading) return;

    if (profile && profile.service_type && hasHourRequirement(profile.service_type)) {
      const defaultTargets = getDefaultTargets(profile.service_type);
      // Only update if current targets match old defaults (haven't been customized)
      if (settings.monthlyTarget === 10 || settings.monthlyTarget === 30 || settings.monthlyTarget === 50) {
        updateSettings({
          monthlyTarget: defaultTargets.monthlyTarget,
          yearlyTarget: defaultTargets.yearlyTarget
        });
      }
    }
  }, [profile?.service_type, storageLoading]);

  // A front-loaded plan holds steady only if it is kept. Whenever the running month's
  // plan has to be laid out afresh - first switched on, behind its pace, or the days
  // or target it was built from changed - save the new one, once, for every screen
  // and device to read. planPeriod re-checks at the evening cutoff and at midnight,
  // when a planned day that went unworked puts the user behind.
  const planPeriod = usePlanClock();
  useEffect(() => {
    if (storageLoading || !user || !profile || !settings.frontLoad) return;
    const toSave = getMonthPlanToSave(records, settings, profile);
    if (toSave && JSON.stringify(toSave) !== JSON.stringify(settings.monthPlan ?? null)) {
      updateSettings({ monthPlan: toSave });
    }
    // updateSettings is a fresh function each render; the inputs below are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, settings, profile, storageLoading, user, planPeriod]);

  // Show loading screen while checking auth or loading data
  if (authLoading || (user && (profileLoading || storageLoading))) {
    return (
      <div className="min-h-[100dvh] bg-page flex items-center justify-center">
        <div className="text-center" role="status">
          <div className="w-10 h-10 border-[3px] border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" aria-hidden="true"></div>
          <p className="text-gray-600">Loading…</p>
        </div>
      </div>
    );
  }

  // Show auth screens if user is not authenticated
  if (!user) {
    switch (authView) {
      case 'signin':
        return (
          <SignInForm
            onBack={() => setAuthView('splash')}
            onSignIn={signIn}
            onForgotPassword={() => setAuthView('forgot-password')}
            onSignUp={() => setAuthView('signup')}
          />
        );
      case 'signup':
        return (
          <SignUpForm
            onBack={() => setAuthView('splash')}
            onSignUp={signUp}
            onSignIn={() => setAuthView('signin')}
          />
        );
      case 'forgot-password':
        return (
          <ForgotPasswordForm
            onBack={() => setAuthView('signin')}
            onResetPassword={resetPassword}
          />
        );
      default:
        return (
          <SplashScreen
            onSignIn={() => setAuthView('signin')}
            onSignUp={() => setAuthView('signup')}
          />
        );
    }
  }

  // Show profile setup if user is authenticated but has no profile
  if (user && !profile) {
    const handleProfileComplete = async (profileData: {
      name: string;
      service_type: 'publisher' | 'auxiliary_pioneer' | 'regular_pioneer';
      avatar_url?: string;
      is_volunteer: boolean;
    }) => {
      await createProfile(profileData);
      track('profile_created', { service_type: profileData.service_type, with_photo: Boolean(profileData.avatar_url) });
      
      // Only update settings with default targets for service types with requirements
      if (hasHourRequirement(profileData.service_type)) {
        const defaultTargets = getDefaultTargets(profileData.service_type);
        updateSettings({
          monthlyTarget: defaultTargets.monthlyTarget,
          yearlyTarget: defaultTargets.yearlyTarget
        });
      }
      // For publishers, keep their existing custom targets
    };

    return (
      <ProfileSetup
        onComplete={handleProfileComplete}
        onUploadAvatar={uploadAvatar}
        loading={profileLoading}
      />
    );
  }
  const openPerson = (personId: string) => {
    setOpenPersonId(personId);
    setActiveTab('students');
  };
  const clearOpenPerson = () => setOpenPersonId(null);

  // Going back to publisher from pioneering ends the pioneer requirement, so the
  // target goes back to an open goal rather than carrying 50h/600h along. Done here,
  // at the switch, so a target a publisher later sets for themselves is left alone.
  const updateProfileAndTargets: typeof updateProfile = async updates => {
    const wasPioneer = Boolean(profile?.service_type && hasHourRequirement(profile.service_type));
    const result = await updateProfile(updates);
    if (wasPioneer && updates.service_type === 'publisher') {
      await updateSettings({ monthlyTarget: 0, yearlyTarget: 0 });
    }
    return result;
  };

  const homeTab = (
    <HomeTab
      records={records}
      settings={settings}
      profile={profile}
      timerState={timerState}
      onOpenPerson={openPerson}
      onUpdateSettings={updateSettings}
      onOpenSettings={() => setActiveTab('settings')}
      onOpenCalendar={() => setActiveTab('calendar')}
      onOpenLog={() => setActiveTab('log')}
      onStartToday={type => {
        setServiceType(type);
        startTimer();
        setActiveTab('log');
      }}
    />
  );

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'log':
        return (
          <LogTab 
            records={records} 
            settings={settings} 
            profile={profile}
            onSaveRecord={saveRecord}
            timerState={timerState}
            onStartTimer={startTimer}
            onPauseTimer={pauseTimer}
            onStopTimer={stopTimer}
            onSetServiceType={setServiceType}
            onOpenPerson={openPerson}
            onOpenPeople={() => setActiveTab('students')}
          />
        );
      case 'home':
        return homeTab;
      case 'calendar':
        return <CalendarTab records={records} settings={settings} profile={profile} onSaveRecord={saveRecord} onDeleteRecord={deleteRecord} onUpdateSettings={updateSettings} />;
      case 'stats':
        return <StatsPage records={records} settings={settings} profile={profile} userId={user?.id} />;
      case 'students':
        return <PeopleTab openPersonId={openPersonId} onOpenPersonHandled={clearOpenPerson} />;
      case 'settings':
        return (
          <SettingsTab 
            settings={settings} 
            profile={profile}
            onUpdateSettings={updateSettings} 
            onUpdateProfile={updateProfileAndTargets}
            onUploadAvatar={uploadAvatar}
            onSignOut={signOut} 
          />
        );
      default:
        return homeTab;
    }
  };

  return (
    <div className="min-h-[100dvh] bg-page pb-[calc(env(safe-area-inset-bottom)+104px)]">
      <div className="max-w-md mx-auto">
        {/* Main Content */}
        <main className="px-5 pt-[max(20px,env(safe-area-inset-top))]">
          <SyncStatusBanner online={online} syncing={syncing} pendingChanges={pendingChanges} />

          {/* Keyed by tab so switching away from a broken screen clears the error */}
          <ErrorBoundary key={activeTab} screen={activeTab} onReset={() => setActiveTab('home')}>
            {/* Each tab rises in as it opens. There is no exit to wait for: the new
                screen starts at once, so switching never feels slower than a tap. */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: dur.base, ease }}
            >
              {renderActiveTab()}
            </motion.div>
          </ErrorBoundary>
        </main>

        {/* Last month's report still needs sending */}
        {pendingReportMonth && !reportPromptDismissed && (
          <MonthlyReportPrompt
            monthKey={pendingReportMonth}
            records={records}
            carriedInMinutes={getCarryoverInto(pendingReportMonth)}
            onCopied={markSubmitted}
            onDismiss={() => setReportPromptDismissed(true)}
          />
        )}

        {/* Never on top of the report prompt, and never while logging time */}
        <NotifyAsk
          open={notifyAskOpen && !(pendingReportMonth && !reportPromptDismissed) && activeTab !== 'log'}
          onClose={() => setNotifyAskOpen(false)}
        />

        {/* Navigation with timer indicator */}
        <Navigation 
          activeTab={activeTab} 
          onTabChange={setActiveTab}
          timerRunning={timerState.isRunning && !timerState.isPaused}
        />
      </div>
    </div>
  );
}

export default App;