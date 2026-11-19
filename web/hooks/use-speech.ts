"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Read text aloud with the phone's own voice (Web Speech API). Bangla uses a
 * bn-BD / bn-IN voice when the phone has one; otherwise `supported` is false
 * for that language and the UI says so in plain words.
 * When the backend gets a Bangla TTS endpoint, swap `speak` for an <audio> URL.
 */
export function useSpeech(lang: "bn" | "en") {
  const [speaking, setSpeaking] = useState(false)
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined)
  const utter = useRef<SpeechSynthesisUtterance | null>(null)

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      const none = setTimeout(() => setVoice(null), 0)
      return () => clearTimeout(none)
    }
    const pick = () => {
      const voices = window.speechSynthesis.getVoices()
      if (!voices.length) return
      const want = lang === "bn" ? ["bn-BD", "bn-IN", "bn"] : ["en-GB", "en-IN", "en-US", "en"]
      const found =
        want.map((w) => voices.find((v) => v.lang.toLowerCase().startsWith(w.toLowerCase()))).find(Boolean) ?? null
      setVoice(found)
    }
    pick()
    window.speechSynthesis.addEventListener("voiceschanged", pick)
    const t = setTimeout(() => setVoice((v) => (v === undefined ? null : v)), 1500)
    return () => {
      clearTimeout(t)
      window.speechSynthesis.removeEventListener("voiceschanged", pick)
      window.speechSynthesis.cancel()
    }
  }, [lang])

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  const speak = useCallback(
    (text: string) => {
      if (!voice) return false
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.voice = voice
      u.lang = voice.lang
      u.rate = 0.9
      u.onend = () => setSpeaking(false)
      u.onerror = () => setSpeaking(false)
      utter.current = u
      setSpeaking(true)
      window.speechSynthesis.speak(u)
      return true
    },
    [voice]
  )

  return { speak, stop, speaking, supported: voice !== null, ready: voice !== undefined }
}
