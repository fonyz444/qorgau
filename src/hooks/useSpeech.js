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

/**
 * Hybrid speech hook for Live AI Scam Call:
 * - TTS: fetches neural WAV audio from /api/ai/tts (Gemini TTS), caching Blob URLs,
 *   and falls back automatically to browser speechSynthesis if unavailable.
 * - STT: wraps browser SpeechRecognition for microphone dictation in kk-KZ / ru-RU / en-US.
 */
export function useSpeech({ locale = 'kk', personaId } = {}) {
  const [muted, setMuted] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)

  const audioRef = useRef(null)
  const blobCacheRef = useRef(new Map())
  const recognitionRef = useRef(null)
  const speakSeqRef = useRef(0)

  const sttSupported = Boolean(getSpeechRecognitionCtor())

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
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

  const speak = useCallback(
    async (text, { force = false } = {}) => {
      if (!text || (!force && muted)) return
      stopSpeaking()
      const seq = speakSeqRef.current
      const trimmed = text.trim().slice(0, 500)
      const cacheKey = `${personaId || 'default'}:${locale}:${trimmed}`

      setSpeaking(true)

      try {
        let blobUrl = blobCacheRef.current.get(cacheKey)
        if (!blobUrl) {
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
            body: JSON.stringify({ text: trimmed, locale, personaId }),
          })

          if (!res.ok) throw new Error(`tts_http_${res.status}`)
          const blob = await res.blob()
          blobUrl = URL.createObjectURL(blob)
          blobCacheRef.current.set(cacheKey, blobUrl)
        }

        if (speakSeqRef.current !== seq) return

        const audio = new Audio(blobUrl)
        audioRef.current = audio
        audio.onended = () => {
          if (speakSeqRef.current === seq) setSpeaking(false)
        }
        audio.onerror = () => {
          if (speakSeqRef.current === seq) speakWithBrowserFallback(trimmed, seq)
        }
        await audio.play()
      } catch {
        if (speakSeqRef.current === seq) {
          speakWithBrowserFallback(trimmed, seq)
        }
      }
    },
    [muted, locale, personaId, stopSpeaking, speakWithBrowserFallback],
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
    const cache = blobCacheRef.current
    return () => {
      stopSpeaking()
      stopListening()
      for (const url of cache.values()) {
        URL.revokeObjectURL(url)
      }
      cache.clear()
    }
  }, [stopSpeaking, stopListening])

  return {
    muted,
    speaking,
    listening,
    sttSupported,
    speak,
    stopSpeaking,
    toggleMuted,
    startListening,
    stopListening,
  }
}
