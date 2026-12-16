import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

function isValidSupabaseUrl(url: string): boolean {
  if (!url || url.includes('your-project-id')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Accepts both modern Supabase publishable keys (`sb_publishable_...`)
 * and legacy JWT anon keys (`eyJ...`), while rejecting secret keys.
 */
function isValidSupabasePublicKey(key: string): boolean {
  if (!key || key.includes('your-supabase-anon-key')) return false;
  if (key.startsWith('sb_secret_')) return false;
  return key.startsWith('sb_publishable_') || key.split('.').length === 3 || key.length >= 20;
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
