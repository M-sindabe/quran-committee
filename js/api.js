import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import { SUPABASE_URL, SUPABASE_KEY, LIVE_TOPIC } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 5 } },
});

const KEY = 'qc.code';
export const store = {
  get() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } },
  set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
};

async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    const e = new Error(error.message || 'خطأ في الاتصال');
    e.code = error.code; e.unauthorized = /unauthorized/.test(error.message || '');
    throw e;
  }
  return data;
}

export const api = {
  whoami: (code) => rpc('qc_whoami', { p_code: code }),
  snapshot: (code, since = null) => rpc('qc_snapshot', { p_code: code, p_since: since }),
  formLoad: (code) => rpc('qc_form_load', { p_code: code }),
  formSave: (code, goals) => rpc('qc_form_save', { p_code: code, p_goals: goals }),
  admin: (code, action, data = {}) => rpc('qc_admin', { p_code: code, p_action: action, p_data: data }),
};

// قناة البثّ: الخادم يرسل «تغيّر شيء» بلا بيانات، والصفحة تجلب الجديد برمزها.
export function onLive(handler, onStatus) {
  const ch = sb.channel(LIVE_TOPIC, { config: { broadcast: { self: false } } });
  ch.on('broadcast', { event: 'changed' }, (msg) => handler(msg.payload || {}));
  ch.subscribe((status) => onStatus && onStatus(status));
  return () => sb.removeChannel(ch);
}
