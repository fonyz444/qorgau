import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { parseSampleRate, pcmToWavBuffer } from './wav.js'

describe('wav encoder', () => {
  it('extracts sample rate from Gemini audio MIME type', () => {
    expect(parseSampleRate('audio/L16;codec=pcm;rate=24000')).toBe(24000)
    expect(parseSampleRate('audio/pcm;rate=16000')).toBe(16000)
    expect(parseSampleRate('audio/pcm')).toBe(24000)
  })

  it('wraps raw PCM bytes in a valid 44-byte RIFF/WAVE header', () => {
    const rawPcm = Buffer.alloc(100, 0x11)
    const wav = pcmToWavBuffer(rawPcm.toString('base64'), { sampleRate: 24000 })

    expect(wav.length).toBe(144)
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF')
    expect(wav.readUInt32LE(4)).toBe(136)
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE')
    expect(wav.subarray(12, 16).toString('ascii')).toBe('fmt ')
    expect(wav.readUInt32LE(24)).toBe(24000)
    expect(wav.subarray(36, 40).toString('ascii')).toBe('data')
    expect(wav.readUInt32LE(40)).toBe(100)

    // Calling again on an already-wrapped WAV buffer is idempotent.
    expect(pcmToWavBuffer(wav)).toBe(wav)
  })
})
