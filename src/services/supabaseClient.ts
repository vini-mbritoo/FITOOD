import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const SUPABASE_URL = rawUrl.replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = rawAnonKey;
export const isCloudConfigured = Boolean(
  SUPABASE_URL &&
    rawAnonKey &&
    (SUPABASE_URL.startsWith('https://') || SUPABASE_URL.startsWith('http://localhost') || SUPABASE_URL.startsWith('http://127.0.0.1'))
);

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(SUPABASE_URL, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const REVENUECAT_ANDROID_KEY =
  (import.meta.env.VITE_REVENUECAT_ANDROID_KEY as string | undefined)?.trim() ?? '';
export const isPlayBillingConfigured = Boolean(REVENUECAT_ANDROID_KEY);
