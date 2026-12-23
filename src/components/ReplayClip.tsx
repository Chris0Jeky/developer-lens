import { useEffect, useMemo, useRef, useState } from 'react'
import { Clapperboard } from 'lucide-react'
import type { DashboardData } from '../../shared/types'
import type { PortableExportPayload } from '../lib/portableExportPayload'
import { CLIP_SIZE, clipNote, clipSky, clipType, createClip, filmClip, type ClipName } from '../lib/skyClip'

/** The Story replay as a film. The still shown here is its last frame, with the names it will carry. */
export function ReplayClip({
  data,
  exportAllowed,
  payload,
  save,
}: {
  data: DashboardData
  exportAllowed: boolean
  payload: PortableExportPayload
  save: (blob: Blob, filename: string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const running = useRef<AbortController>(null)
  // The payload also changes with the full file that is picked, which is no reason to stop a recording.
  const names = JSON.stringify(payload.repositories.map(({ color, label }) => ({ color, label })))
  const sky = useMemo(() => clipSky(data, JSON.parse(names) as ClipName[]), [data, names])
  const note = clipNote(data, payload)
  const type = clipType()
  const [progress, setProgress] = useState<number>()
  const [status, setStatus] = useState('')

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context && sky) createClip(context, sky, note)(sky.weeks.length - 1)
    setStatus('')
    // Other names, a withdrawn confirmation or a closed dialog end a recording that is under way.
    return () => {
      running.current?.abort()
      running.current = null
    }
  }, [exportAllowed, note, sky])

  if (!sky) return null

  const record = async () => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!exportAllowed || !type || !element || !context) return
    const controller = new AbortController()
    running.current = controller
    const last = sky.weeks.length - 1
    const draw = createClip(context, sky, note)
    setStatus('')
    setProgress(0)
    try {
      const film = await filmClip(element, draw, last, type, controller.signal, (part) => setProgress(Math.floor(part * 10) * 10))
      const extension = film.type === 'video/mp4' ? 'mp4' : 'webm'
      save(film, `developer-lens-${data.meta.range}-replay.${extension}`)
      setStatus(`Clip saved as ${extension.toUpperCase()}. Nothing was uploaded.`)
    } catch (error) {
      if (controller.signal.aborted) setStatus('Recording cancelled. Nothing was saved.')
      else setStatus(error instanceof Error ? error.message : 'The clip could not be recorded.')
    } finally {
      if (running.current === controller) {
        running.current = null
        draw(last)
      }
      setProgress(undefined)
    }
  }

  return (
    <section aria-labelledby="share-clip-title" className="share-full share-clip">
      <header>
        <span><Clapperboard size={15} aria-hidden="true" /> Replay clip</span>
        <strong id="share-clip-title">Save the Story replay as a short film.</strong>
        <p>
          Thirteen seconds, upright, without sound. It shows each drawn project&rsquo;s part of the visible activity
          week by week, with numbered weeks and no dates. Every frame says: &ldquo;{note}&rdquo;
        </p>
      </header>
      <canvas
        aria-label={`Last frame of the clip. Names it can show: ${sky.lights.map(({ name }) => name).join(', ')}.`}
        data-recording={progress !== undefined || undefined}
        height={CLIP_SIZE.height}
        ref={canvas}
        role="img"
        width={CLIP_SIZE.width}
      />
      {type ? (
        progress === undefined ? (
          <button className="share-action share-action--primary" disabled={!exportAllowed} onClick={() => void record()} type="button">
            <Clapperboard size={17} aria-hidden="true" /> Record the clip
          </button>
        ) : (
          <button className="share-action" onClick={() => running.current?.abort()} type="button">
            Recording, {progress}%. Cancel
          </button>
        )
      ) : (
        <p>This browser cannot record a clip. A current Chrome, Edge, Firefox or Safari can.</p>
      )}
      <p aria-live="polite" className="share-status">{status}</p>
    </section>
  )
}
