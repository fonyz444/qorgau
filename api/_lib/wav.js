import { Buffer } from 'node:buffer'

/**
 * Extracts PCM sample rate from a Gemini audio MIME type such as
 * "audio/L16;codec=pcm;rate=24000", defaulting to 24000 Hz.
 */
export function parseSampleRate(mimeType = '') {
  const match = String(mimeType).match(/rate=(\d+)/i)
  const parsed = match ? Number.parseInt(match[1], 10) : NaN
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000
}

/**
 * Wraps raw signed 16-bit little-endian PCM bytes in a 44-byte RIFF/WAVE header.
 * If the buffer already begins with a "RIFF" header, returns it unchanged.
 */
export function pcmToWavBuffer(pcmInput, { sampleRate = 24000, numChannels = 1, bitsPerSample = 16 } = {}) {
  const pcm = Buffer.isBuffer(pcmInput) ? pcmInput : Buffer.from(pcmInput, 'base64')

  if (pcm.length >= 12 && pcm.subarray(0, 4).toString('ascii') === 'RIFF' && pcm.subarray(8, 12).toString('ascii') === 'WAVE') {
    return pcm
  }

  const byteRate = sampleRate * numChannels * (bitsPerSample / 8)
  const blockAlign = numChannels * (bitsPerSample / 8)
  const dataSize = pcm.length
  const header = Buffer.alloc(44)

  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + dataSize, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16) // PCM fmt chunk size
  header.writeUInt16LE(1, 20) // AudioFormat = 1 (Linear PCM)
  header.writeUInt16LE(numChannels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(bitsPerSample, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(dataSize, 40)

  return Buffer.concat([header, pcm])
}
