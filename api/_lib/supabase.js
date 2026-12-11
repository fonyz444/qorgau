import { createClient } from '@supabase/supabase-js'

function getSupabaseUrl() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('Missing SUPABASE_URL environment variable')
  return url
}

function getPublishableKey() {
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!key) throw new Error('Missing SUPABASE_PUBLISHABLE_KEY environment variable')
  return key
}

function getSecretKey() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error('Missing SUPABASE_SECRET_KEY environment variable')
  return key
}

const serverClientOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
}

let cachedAdmin = null
let cachedPublic = null

/** Server-only client with elevated privileges (bypasses RLS). */
export function adminClient() {
  if (!cachedAdmin) {
    cachedAdmin = createClient(getSupabaseUrl(), getSecretKey(), serverClientOptions)
  }
  return cachedAdmin
}

/** Public client using the publishable key (enforces anon RLS policies). */
export function publicClient() {
  if (!cachedPublic) {
    cachedPublic = createClient(getSupabaseUrl(), getPublishableKey(), serverClientOptions)
  }
  return cachedPublic
}

/** User-scoped client that enforces authenticated RLS policies for the caller's JWT. */
export function userClient(jwt) {
  return createClient(getSupabaseUrl(), getPublishableKey(), {
    ...serverClientOptions,
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    },
  })
}
