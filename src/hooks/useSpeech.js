import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const LANG_TAGS = {
  kk: 'kk-KZ',
  ru: 'ru-RU',
  en: 'en-US',
}

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

function getAudioContextCtor() {
  if (typeof window === 'undefined') return null
  return window.AudioContext || window.webkitAudioContext || null
}

/**
 * Hybrid speech hook for Live AI Scam Call:
 * - Unlocks a persistent Web Audio API AudioContext synchronously on user click so browsers
 *   never block neural WAV playback after async LLM + TTS round-trips.
 * - Routes Gemini neural WAV audio through a subtle cellular phone-line EQ chain (300-3400 Hz)
 *   for realistic incoming-call acoustics, caching decoded AudioBuffers per line.
 * - Wraps browser SpeechRecognition for microphone dictation in kk-KZ / ru-RU / en-US.
 */
export function useSpeech({ locale = 'kk', personaId } = {}) {
  const [muted, setMuted] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)

  const audioCtxRef = useRef(null)
  const activeSourceRef = useRef(null)
  const bufferCacheRef = useRef(new Map())
  const recognitionRef = useRef(null)
  const speakSeqRef = useRef(0)

  const sttSupported = Boolean(getSpeechRecognitionCtor())

  const ensureAudioContext = useCallback(() => {
    const Ctor = getAudioContextCtor()
    if (!Ctor) return null
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new Ctor()
    }
    return audioCtxRef.current
  }, [])

  /** Call synchronously inside click/submit handlers to keep audio unlocked across async fetches. */
  const unlockAudio = useCallback(() => {
    const ctx = ensureAudioContext()
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
  }, [ensureAudioContext])

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null
        activeSourceRef.current.stop()
        activeSourceRef.current.disconnect()
      } catch {
        // ignore if already stopped
      }
      activeSourceRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeaking(false)
  }, [])

  const speakWithBrowserFallback = useCallback(
    (text, seq) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeaking(false)
        return
      }
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = LANG_TAGS[locale] || 'kk-KZ'
      utterance.onend = () => {
        if (speakSeqRef.current === seq) setSpeaking(false)
      }
      utterance.onerror = () => {
        if (speakSeqRef.current === seq) setSpeaking(false)
      }
      setSpeaking(true)
      window.speechSynthesis.speak(utterance)
    },
    [locale],
  )

  const playDecodedPhoneAudio = useCallback((ctx, audioBuffer, seq) => {
    const source = ctx.createBufferSource()
    source.buffer = audioBuffer

    // Realistic mobile phone-line acoustic filter (300 Hz – 3400 Hz + light voice leveling)
    const highpass = ctx.createBiquadFilter()
    highpass.type = 'highpass'
    highpass.frequency.value = 280
    highpass.Q.value = 0.7

    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 3600
    lowpass.Q.value = 0.8

    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 1400
    presence.Q.value = 1.1
    presence.gain.value = 2.2

    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.ratio.value = 3
    compressor.attack.value = 0.01
    compressor.release.value = 0.15

    const gain = ctx.createGain()
    gain.gain.value = 0.95

    source.connect(highpass)
    highpass.connect(lowpass)
    lowpass.connect(presence)
    presence.connect(compressor)
    compressor.connect(gain)
    gain.connect(ctx.destination)

    activeSourceRef.current = source
    source.onended = () => {
      if (activeSourceRef.current === source) {
        activeSourceRef.current = null
      }
      if (speakSeqRef.current === seq) {
        setSpeaking(false)
      }
    }

    source.start(0)
  }, [])

  const speak = useCallback(
    async (text, { force = false, personaIdOverride } = {}) => {
      if (!text || (!force && muted)) return
      stopSpeaking()
      const seq = speakSeqRef.current
      const trimmed = text.trim().slice(0, 500)
      const effectivePersona = personaIdOverride ?? personaId
      const cacheKey = `${effectivePersona || 'default'}:${locale}:${trimmed}`

      setSpeaking(true)

      try {
        const ctx = ensureAudioContext()
        if (!ctx) throw new Error('no_audio_context')
        if (ctx.state === 'suspended') {
          await ctx.resume()
        }

        let audioBuffer = bufferCacheRef.current.get(cacheKey)
        if (!audioBuffer) {
          let token = null
          if (supabase) {
            const { data } = await supabase.auth.getSession()
            token = data?.session?.access_token ?? null
          }
          if (!token) throw new Error('missing_token')

          const res = await fetch('/api/ai/tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              text: trimmed,
              locale,
              ...(effectivePersona ? { personaId: effectivePersona } : {}),
            }),
          })

          if (!res.ok) throw new Error(`tts_http_${res.status}`)
          const arrayBuffer = await res.arrayBuffer()
          if (speakSeqRef.current !== seq) return

          audioBuffer = await ctx.decodeAudioData(arrayBuffer)
          bufferCacheRef.current.set(cacheKey, audioBuffer)
        }

        if (speakSeqRef.current !== seq) return
        playDecodedPhoneAudio(ctx, audioBuffer, seq)
      } catch {
        if (speakSeqRef.current === seq) {
          speakWithBrowserFallback(trimmed, seq)
        }
      }
    },
    [muted, locale, personaId, ensureAudioContext, playDecodedPhoneAudio, stopSpeaking, speakWithBrowserFallback],
  )

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      if (next) stopSpeaking()
      return next
    })
  }, [stopSpeaking])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
    setListening(false)
  }, [])

  const startListening = useCallback(
    (onTranscript) => {
      const Ctor = getSpeechRecognitionCtor()
      if (!Ctor) return
      stopSpeaking()
      stopListening()

      const recognition = new Ctor()
      recognition.lang = LANG_TAGS[locale] || 'kk-KZ'
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      recognition.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || ''
        if (transcript && onTranscript) {
          onTranscript(transcript)
        }
      }
      recognition.onerror = () => {
        setListening(false)
      }
      recognition.onend = () => {
        setListening(false)
      }

      recognitionRef.current = recognition
      setListening(true)
      try {
        recognition.start()
      } catch {
        setListening(false)
      }
    },
    [locale, stopSpeaking, stopListening],
  )

  useEffect(() => {
    const cache = bufferCacheRef.current
    return () => {
      stopSpeaking()
      stopListening()
      cache.clear()
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {})
      }
    }
  }, [stopSpeaking, stopListening])

  return {
    muted,
    speaking,
    listening,
    sttSupported,
    unlockAudio,
    speak,
    stopSpeaking,
    toggleMuted,
    startListening,
    stopListening,
  }
}
