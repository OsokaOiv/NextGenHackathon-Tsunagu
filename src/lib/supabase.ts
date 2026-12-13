import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// The app must render (with a "not connected" state) even before the env
// vars are set — that's expected between Guide B steps 3 and 4.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isConfigured = Boolean(url && key)

export const supabase: SupabaseClient | null = isConfigured
  ? createClient(url!, key!)
  : null

// Edge function endpoint for translation (JWT verification is OFF on it;
// workers are anonymous). Abuse limits live in the function itself.
export const translateUrl = isConfigured
  ? `${url}/functions/v1/translate`
  : null

export const publishableKey = key ?? null