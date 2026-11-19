import type { VerdictState } from "@/lib/api/types"

/**
 * Draws a shareable summary image (easy to send on WhatsApp) with the
 * page's own fonts, then downloads it. No library: plain canvas.
 */
const COLORS: Record<VerdictState, { band: string; ink: string; mark: string }> = {
  verified: { band: "#e7f5ed", ink: "#116b3a", mark: "✓" },
  could_not_verify: { band: "#fef4e2", ink: "#8a4b00", mark: "?" },
  high_risk: { band: "#fdedeb", ink: "#a8201a", mark: "!" },
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ""
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  if (line) lines.push(line)
  return lines
}

export async function downloadSummary(o: {
  id: string
  lang: "bn" | "en"
  state: VerdictState
  label: string
  summary: string
  reasons: string[]
  reasonsTitle: string
  footer: string
  date: string
  demo: string | null
  appName: string
}): Promise<void> {
  await document.fonts.ready
  const family = getComputedStyle(document.body).fontFamily
  const W = 1080
  const H = 1350
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const c = COLORS[o.state]
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, W, H)

  // brand row
  ctx.fillStyle = "#1c56a6"
  ctx.beginPath()
  ctx.roundRect(72, 64, 64, 64, 14)
  ctx.fill()
  ctx.fillStyle = "#131a24"
  ctx.font = `600 40px ${family}`
  ctx.textBaseline = "middle"
  ctx.fillText(o.appName, 156, 98)

  // verdict band
  ctx.fillStyle = c.band
  ctx.beginPath()
  ctx.roundRect(72, 176, W - 144, 300, 28)
  ctx.fill()
  ctx.strokeStyle = c.ink
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(170, 280, 52, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = c.ink
  ctx.font = `700 64px ${family}`
  ctx.textAlign = "center"
  ctx.fillText(c.mark, 170, 284)
  ctx.textAlign = "left"
  ctx.font = `700 60px ${family}`
  ctx.fillText(o.label, 252, 282)
  ctx.fillStyle = "#131a24"
  ctx.font = `400 34px ${family}`
  let y = 380
  for (const line of wrap(ctx, o.summary, W - 144 - 80).slice(0, 2)) {
    ctx.fillText(line, 112, y)
    y += 48
  }

  // reasons
  y = 560
  if (o.reasons.length) {
    ctx.font = `600 38px ${family}`
    ctx.fillStyle = "#131a24"
    ctx.fillText(o.reasonsTitle, 72, y)
    y += 70
    ctx.font = `400 34px ${family}`
    for (const r of o.reasons.slice(0, 5)) {
      ctx.fillStyle = c.ink
      ctx.beginPath()
      ctx.arc(88, y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = "#131a24"
      for (const line of wrap(ctx, r, W - 144 - 48).slice(0, 2)) {
        ctx.fillText(line, 120, y)
        y += 50
      }
      y += 18
    }
  }

  // footer
  ctx.fillStyle = "#475263"
  ctx.font = `400 28px ${family}`
  ctx.fillText(`${o.id} · ${o.date}`, 72, H - 120)
  ctx.fillText(o.footer, 72, H - 76)
  if (o.demo) {
    ctx.save()
    ctx.translate(W / 2, H / 2 + 150)
    ctx.rotate(-0.4)
    ctx.fillStyle = "rgba(168, 32, 26, 0.12)"
    ctx.font = `800 120px ${family}`
    ctx.textAlign = "center"
    ctx.fillText(o.demo, 0, 0)
    ctx.restore()
  }

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"))
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `jachaipath-${o.id}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
