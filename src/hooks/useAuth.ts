// Session, admin verification, and orders. Extracted from App.tsx (12.8).
// Owns everything AdminPanel needs: session, admin flag,
// login fields, order list, and order actions.
// Admin = a user in the admins table (see supabase.sql), NOT just any
// registered user. RLS provides actual security; this is only a UI gate.
// Fail CLOSED: on any error (no network, missing admins table,
// SQL not applied), the user is NOT an admin.
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { OrderRequest, PageId } from '../types.ts';
import { supabase, isSupabaseConfigured } from '../supabaseClient.ts';
import { pathFor, navigate } from '../router.ts';
import { reportError, reportWarning, notifyUser } from '../errors.ts';
import { unsafeCast } from '../cast.ts';

type AuthT = {
  noSupabase: string;
  loginFailed: string;
  orderDeleteFailed: string;
  orderMarkReadFailed: string;
};

export function useAuth({ t, adminOpen }: { t: AuthT; adminOpen: boolean }) {
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [orders, setOrders] = useState<OrderRequest[]>([]);

  const loadOrders = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const { data, error } = await supabase
      .from('order_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      reportError(error, 'loadOrders');
      return;
    }
    setOrders(unsafeCast<OrderRequest[]>(data) || []);
  }, []);
  useEffect(() => {
    if (adminOpen && isAdminUser) loadOrders();
  }, [adminOpen, isAdminUser, loadOrders]);

  async function handleMarkOrderRead(id: string): Promise<boolean> {
    // Opening the detail window marks the order read only after the database confirms the update.
    if (isSupabaseConfigured && supabase) {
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

  async function handleBulkDeleteOrders(ids: Set<string>) {
    const list = [...ids].map(String);
    if (isSupabaseConfigured && supabase) {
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
    if (isSupabaseConfigured && supabase) {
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
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('order_requests').delete().eq('id', id);
      if (error) {
        notifyUser(t.orderDeleteFailed + error.message);
        return false;
      }
    }
    setOrders((prev) => prev.filter((o) => String(o.id) !== String(id)));
    return true;
  }

  useEffect(() => {
    // FIX: supabase is null without .env - the old unguarded call crashed the whole App (blank page).
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setAuthLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) {
      setIsAdminUser(false);
      setAdminCheckDone(true);
      return;
    }
    setAdminCheckDone(false);
    let alive = true;
    supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) {
          reportWarning('admins check failed, treating as non-admin', error.message);
          setIsAdminUser(false);
        } else setIsAdminUser(!!data);
        setAdminCheckDone(true);
      });
    return () => {
      alive = false;
    };
  }, [session]);

  // Login errors appear inline in the card (loginError), not in an alert.
  async function adminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    if (!supabase) {
      setLoginError(t.noSupabase);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: adminEmail.trim(),
      password: adminPass,
    });
    if (error) setLoginError(t.loginFailed + error.message);
  }

  // Logging out does not redirect to the home page — it simply closes the admin panel and stays
  // on the page that was open before it (pageBeforeAdmin).
  async function adminLogout(pageBeforeAdmin: PageId) {
    if (supabase) await supabase.auth.signOut();
    navigate(pathFor(pageBeforeAdmin, false));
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
    handleBulkDeleteOrders,
    handleBulkMarkOrdersRead,
    handleDeleteOrder,
    adminLogin,
    adminLogout,
  };
}

// auth group type for AdminPanel: hooks return the whole group, and App does not split it into props.
export type AuthState = ReturnType<typeof useAuth>;
