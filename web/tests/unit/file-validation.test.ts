import { describe, expect, it } from "vitest"
import { MAX_UPLOAD_MB, validateFile } from "@/lib/file-validation"

const MB = 1024 * 1024
describe("validateFile", () => {
  it.each([
    ["offer.jpg", "image/jpeg", "image"],
    ["offer.png", "image/png", "image"],
    ["offer.webp", "image/webp", "image"],
    ["offer.pdf", "application/pdf", "pdf"],
  ])("accepts %s", (name, type, kind) => {
    expect(validateFile({ name, type, size: 1000 })).toEqual({ ok: true, kind, type })
  })
  it("falls back to the extension when the phone sends no type", () => {
    expect(validateFile({ name: "IMG_1.JPG", type: "", size: 10 })).toMatchObject({ ok: true, kind: "image" })
  })
  it("refuses other files, even with an image-like name", () => {
    expect(validateFile({ name: "offer.gif", type: "image/gif", size: 10 })).toEqual({ ok: false, error: "unsupported" })
    expect(validateFile({ name: "offer.jpg", type: "text/html", size: 10 })).toEqual({ ok: false, error: "unsupported" })
    expect(validateFile({ name: "notes.docx", type: "", size: 10 })).toEqual({ ok: false, error: "unsupported" })
  })
  it("refuses an empty file and a PDF over the limit", () => {
    expect(validateFile({ name: "a.pdf", type: "application/pdf", size: 0 })).toEqual({ ok: false, error: "empty" })
    expect(validateFile({ name: "a.pdf", type: "application/pdf", size: MAX_UPLOAD_MB * MB + 1 })).toEqual({ ok: false, error: "too_large" })
    expect(validateFile({ name: "a.pdf", type: "application/pdf", size: MAX_UPLOAD_MB * MB })).toMatchObject({ ok: true })
  })
  it("lets large photos through, because they are compressed before sending", () => {
    expect(validateFile({ name: "big.jpg", type: "image/jpeg", size: 30 * MB })).toMatchObject({ ok: true })
  })
})
