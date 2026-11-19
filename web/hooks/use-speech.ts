"use client"

import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Read aloud. `play(url, text)` first plays the server's Bangla audio (fixed
 * sentences, cached clips: GET /api/v1/checks/{id}/audio). If the server has
 * no audio for it (HTTP 409 on the cpu profile, offline, ...), it falls back to
 * the phone's own voice (Web Speech API, bn-BD / bn-IN when the phone has one).
 * `play` resolves false only when neither is available; the UI then says so.
 */
export function useSpeech(lang: "bn" | "en") {
  const [loading, setLoading] = useState(false)
  const cancelAudio = useRef<() => void>(() => {})
  const [speaking, setSpeaking] = useState(false)
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined)
  const utter = useRef<SpeechSynthesisUtterance | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)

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

  useEffect(() => () => cancelAudio.current(), [lang])

  const stop = useCallback(() => {
    cancelAudio.current()
    setLoading(false)
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
    audio.current?.pause()
    audio.current = null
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

  const play = useCallback(
    (url: string, text: string): Promise<boolean> =>
      new Promise((resolve) => {
        stop()
        const a = new Audio(url)
        audio.current = a
        let pending = true
        setLoading(true)
        const dispose = () => {
          clearTimeout(timer)
          a.onerror = null
          a.onended = null
          a.pause()
          a.removeAttribute("src")
          a.load()
          audio.current = null
          cancelAudio.current = () => {}
        }
        const fallback = () => {
          if (audio.current !== a) return
          dispose()
          setLoading(false)
          setSpeaking(false)
          resolve(speak(text))
        }
        const timer = setTimeout(fallback, 8000)
        cancelAudio.current = () => {
          dispose()
          if (pending) resolve(true) // Cancellation was intentional.
        }
        a.onerror = fallback
        a.onended = () => {
          dispose()
          setSpeaking(false)
        }
        a.play().then(() => {
          if (audio.current !== a) return
          clearTimeout(timer)
          pending = false
          setLoading(false)
          setSpeaking(true)
          resolve(true)
        }, fallback)
      }),
    [speak, stop]
  )

  return { speak, play, stop, speaking: speaking || loading, loading, supported: voice !== null, ready: voice !== undefined }
}
