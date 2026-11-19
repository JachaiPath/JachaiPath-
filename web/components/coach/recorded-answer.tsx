"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { api, type CoachQuestion } from "@/lib/api"
import { fill } from "@/lib/i18n/config"
import { useI18n } from "@/lib/i18n/client"
import { useSection } from "@/lib/i18n/section-client"

type Stage = "idle" | "consent" | "permission" | "recording" | "review" | "sending"

export function RecordedAnswer({ trade, question }: { trade: string; question: CoachQuestion }) {
  const t = useSection("coach")
  const { lang } = useI18n()
  const [stage, setStage] = useState<Stage>("idle")
  const [preview, setPreview] = useState("")
  const [note, setNote] = useState("")
  const clip = useRef<Blob | null>(null)
  const cancel = useRef<() => void>(() => {})

  useEffect(() => () => cancel.current(), [])

  function reset() {
    cancel.current()
    clip.current = null
    setPreview("")
    setNote("")
    setStage("idle")
  }

  async function record() {
    let expired = false
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let url = ""
    const release = () => {
      clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
    }
    cancel.current = () => {
      expired = true
      if (recorder?.state === "recording") recorder.stop()
      release()
      if (url) URL.revokeObjectURL(url)
    }
    setStage("permission")
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported")
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (expired) return release()
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
        .find(type => MediaRecorder.isTypeSupported(type))
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: Blob[] = []
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onstop = () => {
        release()
        if (expired) return
        const blob = new Blob(chunks, { type: recorder?.mimeType })
        if (!blob.size || blob.size > 5 * 1024 * 1024) {
          reset()
          setNote(t.notMatched)
          return
        }
        clip.current = blob
        url = URL.createObjectURL(blob)
        setPreview(url)
        setStage("review")
      }
      recorder.onerror = () => {
        if (expired) return
        reset()
        setNote(t.voiceUnavailable)
      }
      recorder.start()
      stopRecording.current = () => { if (recorder?.state === "recording") recorder.stop() }
      timer = setTimeout(stopRecording.current, 20000)
      setStage("recording")
    } catch {
      release()
      if (!expired) {
        setNote(t.voiceUnavailable)
        setStage("idle")
      }
    }
  }

  const stopRecording = useRef<() => void>(() => {})
  async function send() {
    const blob = clip.current
    if (!blob) return
    const controller = new AbortController()
    const releaseRecording = cancel.current
    cancel.current = () => { controller.abort(); releaseRecording() }
    setStage("sending")
    try {
      const answer = await api.coachAnswer(trade, question.id, blob, lang, controller.signal)
      if (controller.signal.aborted) return
      reset()
      setNote(answer.transcript ? fill(t.heard, { text: answer.transcript }) + " " + t.confirmHeard : t.notMatched)
    } catch {
      if (!controller.signal.aborted) {
        setStage("review")
        setNote(t.notMatched)
      }
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {stage === "idle" && <Button variant="outline" size="lg" onClick={() => { setNote(""); setStage("consent") }}>{t.speak}</Button>}
      {stage === "consent" && <><p>{t.micConsent}</p><Button onClick={record}>{t.record}</Button></>}
      {stage === "recording" && <Button onClick={() => stopRecording.current()}>{t.stop}</Button>}
      {stage === "review" && <><audio controls src={preview} /><Button onClick={send}>{t.send}</Button></>}
      {stage !== "idle" && <Button variant="ghost" onClick={reset}>{t.cancel}</Button>}
      <p role="status">{stage === "sending" ? t.working : stage === "recording" ? t.listening : note}</p>
    </div>
  )
}
