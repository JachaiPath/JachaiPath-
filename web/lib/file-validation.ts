/**
 * Checks a picked file before anything is sent. The server checks again (and is the authority):
 * it accepts images and PDFs up to JP_MAX_UPLOAD_MB (8 MB by default, docs/FRONTEND_GAPS.md).
 */
export const MAX_UPLOAD_MB = 8
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const
const EXTENSIONS: Record<string, (typeof ACCEPTED_TYPES)[number]> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
}

export type FileKind = "image" | "pdf"
export type FileCheck = { ok: true; kind: FileKind; type: string } | { ok: false; error: "unsupported" | "too_large" | "empty" }

export function validateFile(file: { name: string; type: string; size: number }, maxMb = MAX_UPLOAD_MB): FileCheck {
  // Some phones send an empty type; fall back to the extension.
  const ext = file.name.toLowerCase().split(".").pop() ?? ""
  const type = (ACCEPTED_TYPES as readonly string[]).includes(file.type) ? file.type : file.type ? "" : (EXTENSIONS[ext] ?? "")
  if (!type) return { ok: false, error: "unsupported" }
  if (file.size === 0) return { ok: false, error: "empty" }
  // Images are compressed on the phone before sending, so only PDFs are held to the limit as picked.
  if (type === "application/pdf" && file.size > maxMb * 1024 * 1024) return { ok: false, error: "too_large" }
  return { ok: true, kind: type === "application/pdf" ? "pdf" : "image", type }
}
