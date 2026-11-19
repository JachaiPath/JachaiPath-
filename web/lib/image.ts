/**
 * Shrinks a photo in the browser before upload (slow mobile data): longest
 * side at most 1600px, JPEG quality 0.82. Also strips EXIF (incl. GPS), since
 * the canvas only carries pixels. Keeps the original if that is smaller.
 */
export interface Compressed {
  blob: Blob
  dataUrl: string
  originalBytes: number
  bytes: number
}

const MAX_SIDE = 1600

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

export async function compressImage(file: File): Promise<Compressed> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("no canvas")
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.82)
  )
  const best = blob.size < file.size ? blob : file
  // a small preview for this phone's own storage
  const pScale = Math.min(1, 720 / Math.max(w, h))
  const pc = document.createElement("canvas")
  pc.width = Math.round(w * pScale)
  pc.height = Math.round(h * pScale)
  pc.getContext("2d")?.drawImage(canvas, 0, 0, pc.width, pc.height)
  const previewUrl = pc.toDataURL("image/jpeg", 0.7)
  return { blob: best, dataUrl: previewUrl, originalBytes: file.size, bytes: best.size }
}

export { blobToDataUrl }

export function formatBytes(n: number, lang: "bn" | "en"): string {
  const kb = n / 1024
  const v = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`
  return lang === "bn" ? v.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]) : v
}
