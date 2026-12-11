import { ProfileUpdateSchema } from '../src/lib/schemas.js'
import { requireUser } from './_lib/auth.js'
import { handle, HttpError, json, parseJsonBody } from './_lib/http.js'
import { userClient } from './_lib/supabase.js'

export async function GET(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const { data, error } = await userClient(user.token)
      .from('profiles')
      .select('id, display_name, locale, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle()

    if (error) {
      console.error('[api/profile] select failed:', error)
      throw error
    }

    if (!data) {
      throw new HttpError(404, 'profile_not_found', 'User profile not found')
    }

    return json(200, {
      profile: {
        id: data.id,
        email: user.email,
        displayName: data.display_name,
        locale: data.locale,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      },
    })
  })
}

export async function PATCH(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const updates = ProfileUpdateSchema.parse(await parseJsonBody(request))

    const { data, error } = await userClient(user.token)
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select('id, display_name, locale, created_at, updated_at')
      .single()

    if (error) {
      console.error('[api/profile] update failed:', error)
      throw error
    }

    return json(200, {
      profile: {
        id: data.id,
        email: user.email,
        displayName: data.display_name,
        locale: data.locale,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      },
    })
  })
}
