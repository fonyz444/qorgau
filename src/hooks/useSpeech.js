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
 * - Unlocks a persistent AudioContext with a 1-sample silent buffer synchronously on user click
 *   so browsers never block neural WAV playback after async fetches.
 * - Routes Gemini neural WAV audio through a subtle cellular phone-line EQ chain (280-3600 Hz),
 *   falling back to a direct <audio> element with the same neural WAV before ever touching OS TTS.
 * - Wraps browser SpeechRecognition for microphone dictation in kk-KZ / ru-RU / en-US.
 */
export function useSpeech({ locale = 'kk', personaId } = {}) {
  const [muted, setMuted] = useState(false)
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)

  const audioCtxRef = useRef(null)
  const activeSourceRef = useRef(null)
  const activeHtmlAudioRef = useRef(null)
  const rawWavCacheRef = useRef(new Map())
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

  /** Call synchronously inside click/submit handlers to unlock Web Audio across async fetches. */
  const unlockAudio = useCallback(() => {
    const ctx = ensureAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    try {
      const silent = ctx.createBuffer(1, 1, 22050)
      const src = ctx.createBufferSource()
      src.buffer = silent
      src.connect(ctx.destination)
      src.start(0)
    } catch {
      // ignore unlock errors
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
    if (activeHtmlAudioRef.current) {
      try {
        activeHtmlAudioRef.current.pause()
        activeHtmlAudioRef.current.currentTime = 0
      } catch {
        // ignore
      }
      activeHtmlAudioRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setLoadingAudio(false)
    setSpeaking(false)
  }, [])

  const speakWithBrowserFallback = useCallback(
    (text, seq) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setLoadingAudio(false)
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
      setLoadingAudio(false)
      setSpeaking(true)
      window.speechSynthesis.speak(utterance)
    },
    [locale],
  )

  const playDecodedPhoneAudio = useCallback((ctx, audioBuffer, seq) => {
    const source = ctx.createBufferSource()
    source.buffer = audioBuffer

    // Realistic mobile phone-line acoustic filter (280 Hz – 3600 Hz + light voice leveling)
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
    setLoadingAudio(false)
    setSpeaking(true)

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

  const playHtmlWav = useCallback((wavBytes, seq) => {
    return new Promise((resolve, reject) => {
      const blobUrl = URL.createObjectURL(new Blob([wavBytes], { type: 'audio/wav' }))
      const audio = new Audio(blobUrl)
      activeHtmlAudioRef.current = audio
      audio.onended = () => {
        URL.revokeObjectURL(blobUrl)
        if (activeHtmlAudioRef.current === audio) activeHtmlAudioRef.current = null
        if (speakSeqRef.current === seq) setSpeaking(false)
      }
      audio.onerror = (e) => {
        URL.revokeObjectURL(blobUrl)
        reject(e)
      }
      setLoadingAudio(false)
      setSpeaking(true)
      audio.play().then(resolve).catch((err) => {
        URL.revokeObjectURL(blobUrl)
        reject(err)
      })
    })
  }, [])

  const speak = useCallback(
    async (text, { force = false, personaIdOverride } = {}) => {
      if (!text || (!force && muted)) return
      stopSpeaking()
      const seq = speakSeqRef.current
      const trimmed = text.trim().slice(0, 500)
      const effectivePersona = personaIdOverride ?? personaId
      const cacheKey = `${effectivePersona || 'default'}:${locale}:${trimmed}`

      setLoadingAudio(true)

      try {
        let wavBytes = rawWavCacheRef.current.get(cacheKey)
        if (!wavBytes) {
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
          wavBytes = new Uint8Array(await res.arrayBuffer())
          if (speakSeqRef.current !== seq) return
          rawWavCacheRef.current.set(cacheKey, wavBytes)
        }

        if (speakSeqRef.current !== seq) return

        // Try Web Audio API with phone-line EQ first (pass a copy since decodeAudioData detaches the buffer).
        const ctx = ensureAudioContext()
        if (ctx) {
          try {
            if (ctx.state === 'suspended') {
              await ctx.resume()
            }
            const copy = wavBytes.buffer.slice(wavBytes.byteOffset, wavBytes.byteOffset + wavBytes.byteLength)
            const audioBuffer = await ctx.decodeAudioData(copy)
            if (speakSeqRef.current !== seq) return
            playDecodedPhoneAudio(ctx, audioBuffer, seq)
            return
          } catch {
            // Fall back to plain HTML <audio> playing the exact same Gemini neural WAV.
          }
        }

        if (speakSeqRef.current !== seq) return
        await playHtmlWav(wavBytes, seq)
      } catch {
        if (speakSeqRef.current === seq) {
          speakWithBrowserFallback(trimmed, seq)
        }
      }
    },
    [
      muted,
      locale,
      personaId,
      ensureAudioContext,
      playDecodedPhoneAudio,
      playHtmlWav,
      stopSpeaking,
      speakWithBrowserFallback,
    ],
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
    const cache = rawWavCacheRef.current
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
    loadingAudio,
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
