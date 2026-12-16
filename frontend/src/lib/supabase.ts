import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export function isValidSupabaseUrl(url: string): boolean {
  if (!url || url.includes('your-project-id')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isLegacyAnonJwt(key: string): boolean {
  const parts = key.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>;
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

/**
 * Accepts only modern Supabase publishable keys (`sb_publishable_...`)
 * or legacy JWT anon keys (`role: "anon"`). Rejects secret / service-role keys.
 */
export function isValidSupabasePublicKey(key: string): boolean {
  if (!key || key.includes('your-supabase-anon-key')) return false;
  if (key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return key.length > 'sb_publishable_'.length;
  return isLegacyAnonJwt(key);
}

export const isSupabaseConfigured: boolean =
  isValidSupabaseUrl(supabaseUrl) && isValidSupabasePublicKey(supabaseAnonKey);

let client: SupabaseClient | null = null;

if (isSupabaseConfigured) {
  client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });
}

export const supabase = client;
