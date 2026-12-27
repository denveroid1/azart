// Session, admin verification, and orders. Extracted from App.tsx (12.8).
// Owns everything AdminPanel needs: session, admin flag,
// login fields, order list, and order actions.
// Admin = a user in the admins table (see supabase.sql), NOT just any
// registered user. RLS provides actual security; this is only a UI gate.
// Fail CLOSED: on any error (no network, missing admins table,
// SQL not applied), the user is NOT an admin.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { OrderRequest, OrderStatus, PageId } from '@/shared/core/types.ts';
import {
  getLoadedSupabaseSync,
  hasStoredSupabaseSession,
  isSupabaseConfigured,
  loadFullSupabase,
} from '@/data/supabase/publicClient.ts';
import { pathFor, navigate } from '@/shared/routing/router.ts';
import { errorMessage, reportError, reportWarning, notifyUser } from '@/shared/core/errors.ts';
import { loadAllPages } from '@/data/works/api/load.ts';
import { ADMIN_LAST_ACTIVITY_STORAGE_KEY } from '@/shared/core/config.ts';
import {
  IDLE_PERSIST_THROTTLE_MS,
  clearLastActivity,
  isIdleExpired,
  readLastActivity,
  remainingIdleMs,
  writeLastActivity,
} from '@/features/admin/auth/idleSession.ts';

type AuthT = {
  noSupabase: string;
  loginFailed: string;
  orderDeleteFailed: string;
  orderMarkReadFailed: string;
  orderStatusUpdateFailed: string;
  sessionTimedOut: string;
  sessionTimeoutSignOutFailed: string;
  signOutFailed: string;
};

async function signOutSafely(client: SupabaseClient, context: string): Promise<string | null> {
  let signOutErr: string | null = null;
  try {
    const { error } = await client.auth.signOut();
    if (error) signOutErr = error.message;
  } catch (error) {
    signOutErr = errorMessage(error);
  }
  if (signOutErr) reportWarning(`${context} signOut failed`, signOutErr);
  return signOutErr;
}

export function useAuth({
  t,
  adminOpen,
  pageBeforeAdmin,
  idleTimeoutMinutes,
}: {
  t: AuthT;
  adminOpen: boolean;
  pageBeforeAdmin: PageId;
  idleTimeoutMinutes: number;
}) {
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const sessionUserId = session?.user?.id ?? null;
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [orders, setOrders] = useState<OrderRequest[]>([]);
  const adminOpenRef = useRef(adminOpen);
  adminOpenRef.current = adminOpen;
  const pageBeforeAdminRef = useRef(pageBeforeAdmin);
  pageBeforeAdminRef.current = pageBeforeAdmin;
  const timeoutMsgRef = useRef(t.sessionTimedOut);
  timeoutMsgRef.current = t.sessionTimedOut;
  const timeoutFailedMsgRef = useRef(t.sessionTimeoutSignOutFailed);
  timeoutFailedMsgRef.current = t.sessionTimeoutSignOutFailed;

  const loadOrders = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { supabase } = await loadFullSupabase();
    if (!supabase) return;
    const client = supabase;
    const result = await loadAllPages<OrderRequest>((from, to) =>
      client
        .from('order_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    );
    if (result.error) {
      reportError(result.error, 'loadOrders');
      return;
    }
    setOrders(result.rows);
  }, []);
  useEffect(() => {
    if (adminOpen && isAdminUser) loadOrders();
  }, [adminOpen, isAdminUser, loadOrders]);

  async function handleMarkOrderRead(id: string): Promise<boolean> {
    // Opening the detail window marks the order read only after the database confirms the update.
    if (isSupabaseConfigured) {
      const { supabase } = await loadFullSupabase();
      if (!supabase) return false;
      const { error } = await supabase
        .from('order_requests')
        .update({ is_read: true })
        .eq('id', id);
      if (error) {
        notifyUser(t.orderMarkReadFailed + error.message);
        return false;
      }
    }
    setOrders((prev) =>
      prev.map((o) => (String(o.id) === String(id) ? { ...o, is_read: true } : o)),
    );
    return true;
  }

  async function handleUpdateOrderStatus(id: string, status: OrderStatus): Promise<boolean> {
    if (isSupabaseConfigured) {
      const { supabase } = await loadFullSupabase();
      if (!supabase) return false;
      try {
        const { error } = await supabase.from('order_requests').update({ status }).eq('id', id);
        if (error) {
          notifyUser(t.orderStatusUpdateFailed + error.message);
          return false;
        }
      } catch (error) {
        notifyUser(t.orderStatusUpdateFailed + errorMessage(error));
        return false;
      }
    }
    setOrders((prev) => prev.map((o) => (String(o.id) === String(id) ? { ...o, status } : o)));
    return true;
  }

  async function handleBulkDeleteOrders(ids: Set<string>) {
    const list = [...ids].map(String);
    if (isSupabaseConfigured) {
      const { supabase } = await loadFullSupabase();
      if (!supabase) return false;
      const { error } = await supabase.from('order_requests').delete().in('id', list);
      if (error) {
        notifyUser(t.orderDeleteFailed + error.message);
        return false;
      }
    }
    setOrders((prev) => prev.filter((o) => !list.includes(String(o.id))));
    return true;
  }

  async function handleBulkMarkOrdersRead(ids: Set<string>) {
    const list = [...ids].map(String);
    if (isSupabaseConfigured) {
      const { supabase } = await loadFullSupabase();
      if (!supabase) return false;
      const { error } = await supabase
        .from('order_requests')
        .update({ is_read: true })
        .in('id', list);
      if (error) {
        notifyUser(t.orderMarkReadFailed + error.message);
        return false;
      }
    }
    setOrders((prev) =>
      prev.map((o) => (list.includes(String(o.id)) ? { ...o, is_read: true } : o)),
    );
    return true;
  }

  async function handleDeleteOrder(id: string) {
    if (isSupabaseConfigured) {
      const { supabase } = await loadFullSupabase();
      if (!supabase) return false;
      const { error } = await supabase.from('order_requests').delete().eq('id', id);
      if (error) {
        notifyUser(t.orderDeleteFailed + error.message);
        return false;
      }
    }
    setOrders((prev) => prev.filter((o) => String(o.id) !== String(id)));
    return true;
  }

  const shouldLoadAuth = adminOpen || hasStoredSupabaseSession();
  useEffect(() => {
    if (!isSupabaseConfigured || !shouldLoadAuth) {
      setAuthLoading(false);
      return;
    }
    let alive = true;
    let authEventReceived = false;
    let unsubscribe: (() => void) | null = null;
    setAuthLoading(true);
    void loadFullSupabase()
      .then(({ supabase }) => {
        if (!alive) return;
        if (!supabase) {
          setAuthLoading(false);
          return;
        }
        const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => {
          authEventReceived = true;
          if (!alive) return;
          setSession((prev) =>
            prev?.user?.id === s?.user?.id && prev?.access_token === s?.access_token ? prev : s,
          );
          setAuthLoading(false);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
        return supabase.auth
          .getSession()
          .then(({ data, error }) => {
            if (!alive || authEventReceived) return;
            if (error) {
              reportWarning('session restore failed; treating as signed out', error.message);
              setSession(null);
            } else setSession(data.session);
          })
          .catch((error: unknown) => {
            if (!alive || authEventReceived) return;
            reportError(error, 'getSession');
            setSession(null);
          })
          .finally(() => {
            if (alive) setAuthLoading(false);
          });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        reportError(error, 'loadFullSupabase');
        setAuthLoading(false);
      });
    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, [shouldLoadAuth]);

  // Key the admin membership check on user ID rather than the Session object
  // reference: Supabase fires onAuthStateChange (new object) on tab focus and
  // token refresh, which otherwise resets adminCheckDone and unmounts the whole
  // Studio (closing open orders, clearing checkboxes, and losing unsaved edits).
  useEffect(() => {
    const supabase = getLoadedSupabaseSync()?.supabase ?? null;
    if (!supabase || !sessionUserId) {
      setIsAdminUser(false);
      setAdminCheckDone(true);
      return;
    }
    setIsAdminUser(false);
    setAdminCheckDone(false);
    let alive = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('admins')
          .select('user_id')
          .eq('user_id', sessionUserId)
          .maybeSingle();
        if (!alive) return;
        if (error) {
          reportWarning('admins check failed, treating as non-admin', error.message);
          setIsAdminUser(false);
        } else setIsAdminUser(!!data);
      } catch (error) {
        if (!alive) return;
        reportWarning('admins check threw, treating as non-admin', error);
        setIsAdminUser(false);
      } finally {
        if (alive) setAdminCheckDone(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sessionUserId]);

  // Client-side inactivity auto sign-out (works on the Supabase free plan).
  // Tracks user input and also checks elapsed idle time when the tab becomes visible again
  // so waking a sleeping laptop signs out immediately instead of waiting for a new timer.
  useEffect(() => {
    const supabase = getLoadedSupabaseSync()?.supabase ?? null;
    if (!supabase || !sessionUserId || !(idleTimeoutMinutes > 0)) return;
    const client = supabase;
    const nowInit = Date.now();
    const storedInit = readLastActivity();
    let lastActivity = storedInit ?? nowInit;
    let lastPersisted = storedInit ?? nowInit;
    let timerId: number | null = null;
    let fired = false;

    const signOutOnIdle = async () => {
      if (fired) return;
      fired = true;
      clearLastActivity();
      const wasAdminOpen = adminOpenRef.current;
      const signOutErr = await signOutSafely(client, 'idle');
      if (wasAdminOpen) {
        navigate(pathFor(pageBeforeAdminRef.current, false));
        notifyUser(signOutErr ? timeoutFailedMsgRef.current + signOutErr : timeoutMsgRef.current);
      }
    };

    if (isIdleExpired(storedInit, nowInit, idleTimeoutMinutes)) {
      void signOutOnIdle();
      return;
    }
    if (storedInit === null) {
      writeLastActivity(nowInit);
    }

    const schedule = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      const remaining = remainingIdleMs(lastActivity, Date.now(), idleTimeoutMinutes);
      timerId = window.setTimeout(signOutOnIdle, remaining);
    };

    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivity < 1000) return;
      lastActivity = now;
      if (now - lastPersisted >= IDLE_PERSIST_THROTTLE_MS) {
        lastPersisted = now;
        writeLastActivity(now);
      }
      schedule();
    };

    const syncFromStorage = () => {
      const stored = readLastActivity();
      if (stored !== null && stored > lastActivity) {
        lastActivity = stored;
        lastPersisted = stored;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      syncFromStorage();
      if (isIdleExpired(lastActivity, Date.now(), idleTimeoutMinutes)) void signOutOnIdle();
      else schedule();
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== ADMIN_LAST_ACTIVITY_STORAGE_KEY) return;
      syncFromStorage();
      schedule();
    };

    schedule();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    for (const ev of events) window.addEventListener(ev, onActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('storage', onStorage);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      for (const ev of events) window.removeEventListener(ev, onActivity);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [sessionUserId, idleTimeoutMinutes]);

  // Login errors appear inline in the card (loginError), not in an alert.
  async function adminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    if (!isSupabaseConfigured) {
      setLoginError(t.noSupabase);
      return;
    }
    const { supabase } = await loadFullSupabase();
    if (!supabase) {
      setLoginError(t.noSupabase);
      return;
    }
    try {
      // Clear any stale expired timestamp before signInWithPassword fires onAuthStateChange.
      clearLastActivity();
      const { error } = await supabase.auth.signInWithPassword({
        email: adminEmail.trim(),
        password: adminPass,
      });
      if (error) setLoginError(t.loginFailed + error.message);
      else writeLastActivity(Date.now());
    } catch (error) {
      reportError(error, 'adminLogin');
      setLoginError(t.loginFailed + errorMessage(error));
    }
  }

  // Logging out does not redirect to the home page — it simply closes the admin panel and stays
  // on the page that was open before it (pageBeforeAdmin).
  async function adminLogout(pageBeforeAdmin: PageId) {
    clearLastActivity();
    const supabase = getLoadedSupabaseSync()?.supabase ?? null;
    const signOutErr = supabase ? await signOutSafely(supabase, 'adminLogout') : null;
    navigate(pathFor(pageBeforeAdmin, false));
    if (signOutErr) notifyUser(t.signOutFailed + signOutErr);
  }

  return {
    adminEmail,
    setAdminEmail,
    adminPass,
    setAdminPass,
    loginError,
    session,
    authLoading,
    isAdminUser,
    adminCheckDone,
    orders,
    loadOrders,
    handleMarkOrderRead,
    handleUpdateOrderStatus,
    handleBulkDeleteOrders,
    handleBulkMarkOrdersRead,
    handleDeleteOrder,
    adminLogin,
    adminLogout,
  };
}

// auth group type for AdminPanel: hooks return the whole group, and App does not split it into props.
export type AuthState = ReturnType<typeof useAuth>;
