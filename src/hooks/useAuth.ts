// Сессия, проверка админа, заявки. Вынесено из App.tsx (12.8).
// Владеет всем, что нужно AdminPanel: сессия, флаг админа,
// поля входа, список заявок и действия над ними.
// Admin = user в таблице admins (см. supabase.sql), НЕ любой
// зарегистрированный. Реальная защита — RLS; это только UI-гейт.
// Fail CLOSED: при любой ошибке (нет сети, нет таблицы admins,
// SQL не применён) пользователь НЕ админ.
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { OrderRequest, PageId } from '../types.ts';
import { supabase, isSupabaseConfigured } from '../supabaseClient.ts';
import { pathFor, navigate } from '../router.ts';
import { reportError, reportWarning, notifyUser } from '../errors.ts';
import { unsafeCast } from '../cast.ts';

type AuthT = { noSupabase: string; loginFailed: string; orderDeleteFailed: string; orderMarkReadFailed: string };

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
    if(!isSupabaseConfigured || !supabase) return;
    const { data, error } = await supabase.from('order_requests').select('*').order('created_at', { ascending:false });
    if(error){ reportError(error, 'loadOrders'); return; }
    setOrders((unsafeCast<OrderRequest[]>(data) || []));
  }, []);
  useEffect(() => { if(adminOpen && isAdminUser) loadOrders(); }, [adminOpen, isAdminUser, loadOrders]);

  async function handleMarkOrderRead(id: string){
    // Opening the detail window = read. Local state updates immediately;
    // the DB write is best-effort (column appears after supabase.sql rerun).
    setOrders((prev) => prev.map(o => String(o.id) === String(id) ? { ...o, is_read: true } : o));
    if(isSupabaseConfigured && supabase){
      await supabase.from('order_requests').update({ is_read: true }).eq('id', id);
    }
  }

  async function handleBulkDeleteOrders(ids: Set<string>){
    const list = [...ids].map(String);
    if(isSupabaseConfigured && supabase){
      const { error } = await supabase.from('order_requests').delete().in('id', list);
      if(error){ notifyUser(t.orderDeleteFailed + error.message); return; }
    }
    setOrders((prev) => prev.filter(o => !list.includes(String(o.id))));
  }

  async function handleBulkMarkOrdersRead(ids: Set<string>){
    const list = [...ids].map(String);
    if(isSupabaseConfigured && supabase){
      const { error } = await supabase.from('order_requests').update({ is_read: true }).in('id', list);
      if(error){ notifyUser(t.orderMarkReadFailed + error.message); return; }
    }
    setOrders((prev) => prev.map(o => list.includes(String(o.id)) ? { ...o, is_read: true } : o));
  }

  async function handleDeleteOrder(id: string){
    if(isSupabaseConfigured && supabase){
      const { error } = await supabase.from('order_requests').delete().eq('id', id);
      if(error){ notifyUser(t.orderDeleteFailed + error.message); return; }
    }
    setOrders((prev) => prev.filter(o => String(o.id) !== String(id)));
  }

  useEffect(() => {
    // FIX: supabase is null without .env - the old unguarded call crashed the whole App (blank page).
    if(!supabase){ setAuthLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setAuthLoading(false); });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if(!supabase || !session){ setIsAdminUser(false); setAdminCheckDone(true); return; }
    setAdminCheckDone(false);
    let alive = true;
    supabase.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle().then(({ data, error }) => {
      if(!alive) return;
      if(error){ reportWarning('admins check failed, treating as non-admin', error.message); setIsAdminUser(false); }
      else setIsAdminUser(!!data);
      setAdminCheckDone(true);
    });
    return () => { alive = false; };
  }, [session]);

  // Ошибка входа — инлайн в карточке (loginError), а не alert.
  async function adminLogin(e: React.FormEvent){
    e.preventDefault();
    setLoginError('');
    if(!supabase){ setLoginError(t.noSupabase); return; }
    const { error } = await supabase.auth.signInWithPassword({ email: adminEmail.trim(), password: adminPass });
    if(error) setLoginError(t.loginFailed + error.message);
  }

  // Выход не редиректит на главную — просто закрываем админку и остаёмся
  // на странице, которая была открыта до неё (pageBeforeAdmin).
  async function adminLogout(pageBeforeAdmin: PageId){ if(supabase) await supabase.auth.signOut(); navigate(pathFor(pageBeforeAdmin, false)); }

  return {
    adminEmail, setAdminEmail, adminPass, setAdminPass, loginError,
    session, authLoading, isAdminUser, adminCheckDone,
    orders, loadOrders, handleMarkOrderRead, handleBulkDeleteOrders,
    handleBulkMarkOrdersRead, handleDeleteOrder,
    adminLogin, adminLogout,
  };
}

// Тип группы auth для AdminPanel: хуки возвращают группу целиком, App не разбирает её на пропсы.
export type AuthState = ReturnType<typeof useAuth>;
