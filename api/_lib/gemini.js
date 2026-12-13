import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { HttpError } from './http.js'
import { parseSampleRate, pcmToWavBuffer } from './wav.js'

const GEMINI_SUPPORTED_SCHEMA_KEYS = new Set([
  '$id',
  '$defs',
  '$ref',
  '$anchor',
  'type',
  'format',
  'title',
  'description',
  'enum',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'minimum',
  'maximum',
  'anyOf',
  'oneOf',
  'properties',
  'additionalProperties',
  'required',
  'propertyOrdering',
])

export const LOCALE_NAMES = {
  kk: 'Kazakh (Қазақ тілі)',
  ru: 'Russian (Русский язык)',
  en: 'English',
}

let cachedAi = null
let cachedBetaAi = null

function resolveApiKey() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY
  if (!apiKey) {
    throw new HttpError(
      503,
      'ai_not_configured',
      'AI service is not configured yet (missing GEMINI_API_KEY environment variable).',
    )
  }
  return apiKey
}

function getGeminiClient() {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({ apiKey: resolveApiKey() })
  }
  return cachedAi
}

function getGeminiBetaClient() {
  if (!cachedBetaAi) {
    cachedBetaAi = new GoogleGenAI({ apiKey: resolveApiKey(), apiVersion: 'v1beta' })
  }
  return cachedBetaAi
}

const RETRYABLE_MODEL_STATUSES = new Set([404, 429, 500, 502, 503, 504])

export function getTextModelCandidates() {
  return [
    ...new Set(
      [
        process.env.GEMINI_MODEL,
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
        'gemini-flash-latest',
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
      ].filter(Boolean),
    ),
  ]
}

export function getTtsModelCandidates() {
  return [
    ...new Set(
      [
        process.env.GEMINI_TTS_MODEL,
        'gemini-3.8-flash-lite-tts',
        'gemini-3.8-flash-tts',
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-flash-preview-tts',
      ].filter(Boolean),
    ),
  ]
}

function sanitizeJsonSchemaNode(node) {
  if (Array.isArray(node)) {
    return node.map(sanitizeJsonSchemaNode)
  }
  if (!node || typeof node !== 'object') {
    return node
  }

  // Convert Draft 2020-12 `type: ["string", "null"]` to `anyOf` for universal Gemini compatibility.
  if (Array.isArray(node.type)) {
    const rest = { ...node }
    delete rest.type
    return {
      anyOf: node.type.map((t) => sanitizeJsonSchemaNode(t === 'null' ? { type: 'null' } : { ...rest, type: t })),
    }
  }

  const clean = {}
  if ('const' in node && (typeof node.const === 'string' || typeof node.const === 'number')) {
    clean.enum = [node.const]
  }

  for (const [key, val] of Object.entries(node)) {
    if (!GEMINI_SUPPORTED_SCHEMA_KEYS.has(key)) continue
    if (key === 'properties' && val && typeof val === 'object') {
      const cleanProps = {}
      for (const [propName, propSchema] of Object.entries(val)) {
        cleanProps[propName] = sanitizeJsonSchemaNode(propSchema)
      }
      clean.properties = cleanProps
    } else {
      clean[key] = sanitizeJsonSchemaNode(val)
    }
  }
  return clean
}

/** Converts a Zod v4 schema into a Gemini-compatible JSON Schema object. */
export function toGeminiJsonSchema(zodSchema) {
  return sanitizeJsonSchemaNode(z.toJSONSchema(zodSchema))
}

/**
 * Calls Gemini with strict JSON Schema output and validates the result with Zod.
 */
export async function generateStructured({
  systemInstruction,
  contents,
  zodSchema,
  jsonSchema,
  temperature = 0.4,
}) {
  const ai = getGeminiClient()
  const schema = jsonSchema ?? toGeminiJsonSchema(zodSchema)
  const models = getTextModelCandidates()

  let response = null
  let lastErr = null
  for (const model of models) {
    try {
      response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          temperature,
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
        },
      })
      break
    } catch (err) {
      lastErr = err
      if (RETRYABLE_MODEL_STATUSES.has(err?.status)) continue
      throw err
    }
  }

  if (!response) {
    console.error('[api/gemini/text] all text model candidates failed:', lastErr)
    throw new HttpError(
      503,
      'ai_temporarily_unavailable',
      'AI model is experiencing high demand right now. Please try again in a few seconds.',
    )
  }

  const rawText = response?.text
  if (!rawText) {
    throw new HttpError(502, 'ai_empty_response', 'Gemini returned an empty response')
  }

  let parsed
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new HttpError(502, 'ai_invalid_json', 'Gemini returned malformed JSON')
  }

  return zodSchema.parse(parsed)
}

/**
 * Generates neural speech audio as a standard RIFF/WAVE Buffer via Gemini TTS.
 * Returns { buffer, model, ms }.
 */
export async function synthesizeWav({ text, voiceName = 'Charon', voiceStyle = '' }) {
  const ai = getGeminiBetaClient()
  const models = getTtsModelCandidates()
  const styledPrompt = voiceStyle
    ? `Speak the following phone call line naturally like a real human (${voiceStyle}). Read ONLY the exact text verbatim, with natural pauses and conversational rhythm:\n\n${text}`
    : `Read the following phone call line naturally like a real human speaking on a phone, verbatim:\n\n${text}`

  let lastErr = null
  for (const model of models) {
    const t0 = Date.now()
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: styledPrompt }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
        },
      })

      const parts = response?.candidates?.[0]?.content?.parts ?? []
      const inlineData = parts.find((part) => part?.inlineData?.data)?.inlineData
      if (inlineData?.data) {
        const sampleRate = parseSampleRate(inlineData.mimeType)
        const buffer = pcmToWavBuffer(inlineData.data, { sampleRate })
        const ms = Date.now() - t0
        console.info(`[api/gemini/tts] ok model=${model} ms=${ms} bytes=${buffer.length}`)
        return { buffer, model, ms }
      }
    } catch (err) {
      lastErr = err
      console.warn(`[api/gemini/tts] fail model=${model} status=${err?.status} ms=${Date.now() - t0}`)
      if (err?.status === 404 || err?.status === 400 || RETRYABLE_MODEL_STATUSES.has(err?.status)) {
        try {
          const interaction = await ai.interactions.create({
            model,
            input: styledPrompt,
            response_modalities: ['audio'],
          })
          const audio = interaction?.output_audio
          if (audio?.data) {
            const sampleRate = parseSampleRate(audio.mime_type)
            const buffer = pcmToWavBuffer(audio.data, { sampleRate })
            const ms = Date.now() - t0
            console.info(`[api/gemini/tts] ok(interactions) model=${model} ms=${ms} bytes=${buffer.length}`)
            return { buffer, model, ms }
          }
        } catch (innerErr) {
          lastErr = innerErr
        }
        continue
      }
      throw err
    }
  }

  console.error('[api/gemini/tts] all TTS candidates failed:', lastErr)
  throw new HttpError(502, 'tts_empty_audio', 'Gemini TTS could not synthesize audio')
}
