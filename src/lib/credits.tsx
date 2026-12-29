import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { CreditsSheet } from '../components/CreditsSheet';
import { getCredits, getMyInvite, getOwlPlus, isFriend } from './api';
import { useAuth } from './auth';
import { setupPurchases } from './purchases';
import type { Credits, Invite } from './types';

type CreditsState = {
  credits: Credits | null;
  refresh: () => Promise<Credits | null>;
  /** Opens the "get more minutes" sheet, optionally with a reason at the top. */
  openSheet: (reason?: string) => void;
  /** Resolves true if the caller can start a call (enough minutes, or calling a friend); otherwise opens the sheet. */
  ensureCanCall: (otherUserId?: string) => Promise<boolean>;
  /** Invite code, friends joined and the free-calls reward. */
  invite: Invite | null;
  refreshInvite: () => Promise<void>;
  /** Free-calls reward from inviting friends: unlimited call minutes until it runs out. */
  hasPass: boolean;
  /** Nooks Plus, the premium tier: unlimited calls, gender and age filters, profile visitors, incognito and no ads. */
  hasPlus: boolean;
  /** When Nooks Plus renews or ends, if it's on. */
  plusUntil: string | null;
};

const CreditsContext = createContext<CreditsState>({
  credits: null,
  refresh: async () => null,
  openSheet: () => {},
  ensureCanCall: async () => true,
  invite: null,
  refreshInvite: async () => {},
  hasPass: false,
  hasPlus: false,
  plusUntil: null,
});

export const MIN_SECONDS_TO_CALL = 60;

export function CreditsProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth();
  const [credits, setCredits] = useState<Credits | null>(null);
  const [sheet, setSheet] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [invite, setInvite] = useState<Invite | null>(null);
  const [hasPass, setHasPass] = useState(false);
  const [plusUntil, setPlusUntil] = useState<string | null>(null);
  const [hasPlus, setHasPlus] = useState(false);
  const signedIn = !!session && !!profile;

  const refresh = useCallback(async () => {
    if (!signedIn) return null;
    try {
      const c = await getCredits();
      setCredits(c);
      return c;
    } catch {
      return null;
    }
  }, [signedIn]);

  useEffect(() => {
    // Fetch on sign-in and whenever the app comes back to the foreground
    // (the free minutes reset each day).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const refreshInvite = useCallback(async () => {
    if (!signedIn) return;
    try {
      const inv = await getMyInvite();
      setInvite(inv);
      setHasPass(!!inv?.pass_until && new Date(inv.pass_until).getTime() > Date.now());
    } catch {
      // Older database without invites, or offline: just no pass.
    }
    try {
      const plus = await getOwlPlus();
      setPlusUntil(plus);
      setHasPlus(!!plus && new Date(plus).getTime() > Date.now());
    } catch {
      // Older database without Nooks Plus: no premium.
    }
  }, [signedIn]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshInvite();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshInvite();
    });
    return () => sub.remove();
  }, [refreshInvite]);

  // Link subscriptions to this account (RevenueCat), so Nooks Plus follows the login.
  const userId = signedIn ? session!.user.id : null;
  useEffect(() => {
    setupPurchases(userId).catch(() => {});
  }, [userId]);

  const openSheet = useCallback(
    (reason?: string) => {
      setSheet({ open: true, reason });
      // How many ads are left decides whether one can be watched, so make sure it's current.
      refresh();
    },
    [refresh],
  );

  const ensureCanCall = useCallback(async (otherUserId?: string) => {
    const c = (await refresh()) ?? credits;
    if (c && c.total_seconds < MIN_SECONDS_TO_CALL) {
      // Calls with friends are free.
      if (otherUserId && (await isFriend(otherUserId).catch(() => false))) return true;
      openSheet('You’re out of call minutes. Watch a short ad to keep talking, or come back tomorrow for free minutes.');
      return false;
    }
    return true;
  }, [credits, openSheet, refresh]);

  return (
    <CreditsContext.Provider value={{ credits, refresh, openSheet, ensureCanCall, invite, refreshInvite, hasPass, hasPlus, plusUntil }}>
      {children}
      {signedIn ? (
        <CreditsSheet
          visible={sheet.open}
          reason={sheet.reason}
          credits={credits}
          onCredits={setCredits}
          onClose={() => setSheet({ open: false })}
        />
      ) : null}
    </CreditsContext.Provider>
  );
}

export function useCredits() {
  return useContext(CreditsContext);
}

export function minutesText(seconds: number | undefined | null) {
  const m = Math.floor(Math.max(0, seconds ?? 0) / 60);
  return `${m} min`;
}
