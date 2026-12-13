/**
 * Exports a rendered Recharts container (SVG) to a crisp 2x dark-obsidian PNG image
 * styled for QORGAU investor/client presentations.
 * Must be called ONLY after server authorization (`POST /api/admin/stats/export`) succeeds.
 */
export async function exportChartContainerToPng(containerEl, { filename, title = '', subtitle = '' }) {
  if (!containerEl) {
    throw new Error('Chart container not available')
  }
  const svgEl = containerEl.querySelector('svg.recharts-surface') || containerEl.querySelector('svg')
  if (!svgEl) {
    throw new Error('No rendered SVG chart found to export')
  }

  const rect = svgEl.getBoundingClientRect()
  const width = Math.max(320, Math.round(rect.width || 640))
  const height = Math.max(200, Math.round(rect.height || 300))

  const cloned = svgEl.cloneNode(true)
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  cloned.setAttribute('width', String(width))
  cloned.setAttribute('height', String(height))

  const serialized = new XMLSerializer().serializeToString(cloned)
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
  const svgUrl = URL.createObjectURL(svgBlob)

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Failed to rasterize SVG chart'))
      image.src = svgUrl
    })

    const padX = 28
    const headerH = title ? 64 : 24
    const footerH = 34
    const totalW = width + padX * 2
    const totalH = height + headerH + footerH
    const scale = 2

    const canvas = document.createElement('canvas')
    canvas.width = totalW * scale
    canvas.height = totalH * scale

    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)

    // QORGAU obsidian card background (#0a0a0c) + hairline border
    ctx.fillStyle = '#0a0a0c'
    ctx.fillRect(0, 0, totalW, totalH)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, totalW - 1, totalH - 1)

    if (title) {
      ctx.fillStyle = '#fcfdff'
      ctx.font = '400 20px Georgia, serif'
      ctx.fillText(title, padX, 34)
    }
    if (subtitle) {
      ctx.fillStyle = '#a1a4a5'
      ctx.font = '400 11px monospace'
      ctx.fillText(subtitle, padX, 54)
    }

    ctx.drawImage(img, padX, headerH, width, height)

    ctx.fillStyle = '#888e90'
    ctx.font = '400 10px monospace'
    ctx.fillText('QORGAU ANALYTICS · AGGREGATES ONLY (k ≥ 5)', padX, totalH - 12)

    const pngUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = pngUrl
    link.download = filename || 'qorgau-chart.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}
