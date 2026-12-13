import { getAiPersona } from '../../src/lib/aiPersonas.js'
import { TtsRequestSchema } from '../../src/lib/aiSchemas.js'
import { redactPII } from '../../src/lib/pii.js'
import { requireUser } from '../_lib/auth.js'
import { synthesizeWav } from '../_lib/gemini.js'
import { handle, parseJsonBody } from '../_lib/http.js'
import { enforceAiRateLimit } from '../_lib/rateLimit.js'

export async function POST(request) {
  return handle(request, async () => {
    const user = await requireUser(request)
    const body = TtsRequestSchema.parse(await parseJsonBody(request))
    await enforceAiRateLimit(user.id, 'tts')

    const persona = body.personaId ? getAiPersona(body.personaId) : null
    const voiceName = persona?.voiceName || 'Charon'
    const voiceStyle = persona?.voiceStyle || ''
    const cleanText = redactPII(body.text)

    const { buffer: wavBuffer, model, ms } = await synthesizeWav({
      text: cleanText,
      voiceName,
      voiceStyle,
    })

    return new Response(wavBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(wavBuffer.length),
        'Cache-Control': 'private, max-age=3600',
        'X-TTS-Model': model,
        'X-TTS-Ms': String(ms),
      },
    })
  })
}
