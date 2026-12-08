import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null

export type SessionState = { mode: 'cloud'; userId: string } | { mode: 'local'; reason: string }

let pending: Promise<SessionState> | null = null

/** Signs in anonymously once per browser. Falls back to on-device storage if that is not possible. */
export function ensureSession(): Promise<SessionState> {
  // Shared so React StrictMode's double effect cannot create two anonymous users.
  pending ??= signIn().finally(() => setTimeout(() => (pending = null), 0))
  return pending
}

async function signIn(): Promise<SessionState> {
  if (!supabase) return { mode: 'local', reason: 'Supabase is not configured' }
  try {
    const { data } = await supabase.auth.getSession()
    if (data.session?.user) return { mode: 'cloud', userId: data.session.user.id }
    const { data: signed, error } = await supabase.auth.signInAnonymously()
    if (error || !signed.user) {
      return {
        mode: 'local',
        reason: error?.message.includes('Anonymous')
          ? 'Anonymous sign-ins are off in Supabase'
          : (error?.message ?? 'Could not reach Supabase'),
      }
    }
    return { mode: 'cloud', userId: signed.user.id }
  } catch (e) {
    return { mode: 'local', reason: (e as Error).message || 'Could not reach Supabase' }
  }
}
