import { requireUser } from './_lib/auth.js'
import { handle, json } from './_lib/http.js'
import { fetchUserProgressSummary } from './_lib/progress.js'
import { userClient } from './_lib/supabase.js'

export async function GET(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const summary = await fetchUserProgressSummary(userClient(user.token), user.id)
    return json(200, summary)
  })
}

export async function DELETE(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const now = new Date().toISOString()

    const { error } = await userClient(user.token)
      .from('profiles')
      .update({ progress_reset_at: now })
      .eq('id', user.id)

    if (error) {
      console.error('[api/progress] reset failed:', error)
      throw error
    }

    return json(200, { ok: true, progressResetAt: now })
  })
}
