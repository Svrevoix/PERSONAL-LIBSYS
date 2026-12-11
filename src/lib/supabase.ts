import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';

export const SUPABASE_URL = PUBLIC_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = PUBLIC_SUPABASE_ANON_KEY || '';

export function configured() {
	return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}
