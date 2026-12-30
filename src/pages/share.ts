import type { RevealResult } from '../../core/reveal.ts'
import { num, short, usd } from '../lib.ts'

/** Receipt image: monochrome, 1200x630, downloads as PNG. */
export function shareImage(r: RevealResult) {
  const W = 1200
  const H = 630
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const mono = (px: number, w = 400) => `${w} ${px}px "JetBrains Mono", ui-monospace, Consolas, monospace`
  const sans = (px: number, w = 600) => `${w} ${px}px "Bricolage Grotesque Variable", system-ui, sans-serif`
  const text = (s: string, x: number, y: number, color: string, font: string, align: CanvasTextAlign = 'left') => {
    g.fillStyle = color
    g.font = font
    g.textAlign = align
    g.fillText(s, x, y)
  }
  g.fillStyle = '#1b1b1e'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#232326'
  g.fillRect(32, 32, W - 64, H - 64)
  g.strokeStyle = '#39393c'
  g.lineWidth = 1
  g.strokeRect(32.5, 32.5, W - 65, H - 65)

  // mark
  g.fillStyle = '#f0f0f1'
  g.beginPath()
  g.moveTo(64, 70); g.lineTo(80, 70); g.lineTo(92, 100); g.lineTo(84, 112); g.closePath(); g.fill()
  g.strokeStyle = '#f0f0f1'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(124, 70); g.lineTo(108, 70); g.lineTo(96, 100); g.lineTo(104, 112); g.closePath()
  g.fillStyle = '#232326'
  g.fill()
  g.stroke()
  g.fillStyle = '#f0f0f1'
  g.beginPath()
  g.arc(94, 66, 4, 0, Math.PI * 2)
  g.fill()
  text('Veilmere', 140, 104, '#f0f0f1', sans(34))
  text('REVEAL', W - 64, 100, '#969699', mono(18), 'right')

  text(`${short(r.address)}   ${r.type}   block ${num(r.block, 0)}`, 64, 150, '#969699', mono(20))

  text(String(r.score.value), 64, 280, '#f0f0f1', mono(120, 500))
  text('/ 100', 64 + String(r.score.value).length * 72 + 14, 280, '#969699', mono(26))
  text('EXPOSURE SCORE', 64, 312, '#969699', mono(16))

  // factors
  let fy = 350
  for (const f of r.score.factors.slice(0, 5)) {
    text(f.label, 64, fy, '#f0f0f1', sans(19, 500))
    text(`+${f.points}`, 480, fy, '#969699', mono(19), 'right')
    fy += 30
  }

  // holdings, right column
  const x0 = 560
  text('TOKENS', x0, 200, '#969699', mono(16))
  g.strokeStyle = '#39393c'
  g.lineWidth = 1
  g.beginPath(); g.moveTo(x0, 212); g.lineTo(W - 64, 212); g.stroke()
  let y = 246
  const rows = r.holdings.slice(0, 6)
  for (const h of rows) {
    text(h.symbol, x0, y, '#f0f0f1', mono(22, 500))
    text(num(h.balance, 4), 800, y, '#969699', mono(20), 'right')
    text(usd(h.valueUsd), W - 64, y, '#f0f0f1', mono(22), 'right')
    y += 38
  }
  if (!rows.length) text('No listed tokens held', x0, y, '#969699', mono(22))
  else {
    g.beginPath(); g.moveTo(x0, y - 22); g.lineTo(W - 64, y - 22); g.stroke()
    text('Token total', x0, y + 6, '#969699', mono(20))
    text(usd(r.tokenValueUsd), W - 64, y + 6, '#f0f0f1', mono(24, 500), 'right')
  }
  if (r.firstSource) text(`First source ${short(r.firstSource.from)} (${r.firstSource.kind})`, x0, H - 96, '#969699', mono(18))

  text('Public chain data only. Independent, not affiliated with BNB Chain or Binance.', 64, H - 56, '#969699', sans(17, 400))
  const a = document.createElement('a')
  a.download = `veilmere-reveal-${r.address.slice(2, 8)}.png`
  a.href = c.toDataURL('image/png')
  a.click()
}

/** Score card, 1200x630, monochrome. Shows the score and at most two factor names. No address, no holdings. */
export function scoreCardCanvas(r: RevealResult, site: string): HTMLCanvasElement {
  const W = 1200
  const H = 630
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const mono = (px: number, w = 400) => `${w} ${px}px "JetBrains Mono", ui-monospace, Consolas, monospace`
  const sans = (px: number, w = 600) => `${w} ${px}px "Bricolage Grotesque Variable", system-ui, sans-serif`
  const text = (s: string, x: number, y: number, color: string, font: string, align: CanvasTextAlign = 'left') => {
    g.fillStyle = color
    g.font = font
    g.textAlign = align
    g.fillText(s, x, y)
  }
  g.fillStyle = '#1b1b1e'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#454548'
  g.lineWidth = 1
  g.strokeRect(32.5, 32.5, W - 65, H - 65)
  text('Veilmere', 72, 100, '#f0f0f1', sans(34))
  text('My wallet is', 72, 196, '#969699', sans(44, 500))
  text(`${r.score.value}/100`, 72, 370, '#f0f0f1', mono(170, 500))
  text('exposure score.', 72 + g.measureText(`${r.score.value}/100`).width + 28, 370, '#969699', sans(44, 500))
  const top = [...r.score.factors].sort((a, b) => b.points - a.points).slice(0, 2)
  top.forEach((f, i) => text(`+${f.points}  ${f.label}`, 72, 432 + i * 34, '#f0f0f1', mono(22)))
  text(`Public chain data analysis at ${site.replace(/^https?:\/\//, '')}`, 72, H - 104, '#f0f0f1', sans(30, 500))
  text('Score = how much public chain data reveals. Not a risk rating.', 72, H - 64, '#969699', mono(16))
  return c
}
