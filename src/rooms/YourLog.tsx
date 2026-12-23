import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Copy, FileText, Trash2 } from 'lucide-react'
import { LensLogo } from '../components/LensLogo'
import { ClipRecorder } from '../components/ReplayClip'
import type { Sky } from '../lib/attentionSky'
import { downloadBlob } from '../lib/downloadBlob'
import { formatRange } from '../lib/format'
import { decodeLog, LOG_COMMAND, LOG_FILE, MAX_LOG_SIZE, readGitLog, type LogStory } from '../lib/gitLogStory'
import { ownClipSky } from '../lib/skyClip'
import { AttentionSky } from './AttentionSky'

const SAMPLE_HREF = './'
const RUN_IT_YOURSELF_URL = 'https://github.com/Chris0Jeky/developer-lens#private-local-lens'

/** The film of a visitor's own map. It is made in this tab, and only their click starts and saves it. */
function OwnClip({ sky }: { sky: Sky }) {
  const [hideNames, setHideNames] = useState(false)
  const film = useMemo(() => ownClipSky(sky, hideNames), [hideNames, sky])
  return (
    <div className="your-log__clip">
      <ClipRecorder
        fileStem="my-git-log-replay"
        note={hideNames ? 'One Git repository. Folder names are hidden.' : 'The folders of one Git repository.'}
        options={
          <div className="your-log__names">
            <p>
              {hideNames ? (
                <>
                  <strong>The clip shows no folder names.</strong> It says Folder 1, Folder 2 and so on.
                </>
              ) : (
                <>
                  <strong>The clip shows these folder names:</strong> {film.lights.map(({ name }) => name).join(', ')}.
                  Anyone you send it to can read them.
                </>
              )}
            </p>
            <label>
              <input
                autoComplete="off"
                checked={hideNames}
                onChange={(event) => setHideNames(event.target.checked)}
                type="checkbox"
              />{' '}
              Hide the folder names
            </label>
          </div>
        }
        save={downloadBlob}
        sky={film}
        title="Keep this as a short film."
      >
        <p>
          Thirteen seconds, upright, without sound, with numbered weeks in place of dates. It is made in this tab and goes
          to your downloads when the recording ends. Nothing is uploaded.
        </p>
      </ClipRecorder>
    </div>
  )
}

/**
 * A page of its own, on purpose. It never loads the usage and error collection of the sample page,
 * and your-log.html tells the browser to refuse its scripts' connections. The log lives in this component's
 * memory only: nothing here may store it, send it, or put any part of it in an address.
 */
export function YourLog() {
  const [story, setStory] = useState<LogStory>()
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const [dragging, setDragging] = useState(false)
  // A file that is still being read must not appear after Clear or after a newer one.
  const latest = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)

  const clear = useCallback((text = '') => {
    latest.current += 1
    setStory(undefined)
    setMessage(text)
  }, [])

  const show = useCallback(
    (text: string) => {
      clear()
      try {
        setStory(readGitLog(text))
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'That log could not be read.')
      }
    },
    [clear],
  )

  const open = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      clear()
      if (file.size > MAX_LOG_SIZE) {
        setMessage('That file is larger than 20 MB. Ask for a shorter time with --since.')
        return
      }
      const turn = latest.current
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (turn === latest.current) show(decodeLog(bytes))
      } catch {
        if (turn === latest.current) setMessage('That file could not be read.')
      }
    },
    [clear, show],
  )

  useEffect(() => {
    // Without this, a file dropped beside the box would replace the page with its contents.
    const over = (event: DragEvent) => {
      event.preventDefault()
      setDragging(event.type === 'dragover')
    }
    const drop = (event: DragEvent) => {
      over(event)
      void open(event.dataTransfer?.files[0])
    }
    // Browsers keep a page alive for the Back button; the log must not wait there.
    const leave = () => flushSync(() => clear())
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', over)
    window.addEventListener('drop', drop)
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('pagehide', leave)
    }
  }, [clear, open])

  useEffect(() => {
    if (story) heading.current?.focus()
  }, [story])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(LOG_COMMAND)
      setCopied(true)
    } catch {
      setMessage('The browser did not allow copying. Select the command and copy it by hand.')
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <a aria-label="Developer Lens, the sample" className="brand-link" href={SAMPLE_HREF}>
          <LensLogo />
        </a>
        <a className="text-link" href={SAMPLE_HREF}>
          Back to the sample
        </a>
      </header>

      <main>
        {story ? (
          <div className="story-room">
            <header className="story-opening">
              <p className="story-opening__range">{formatRange(story.from, story.to)}</p>
              <h1 ref={heading} tabIndex={-1}>
                Where did the attention go?
              </h1>
              <p className="story-opening__lede">
                Every light is a folder of your repository. The closer to the centre, the larger its part of
                that month&rsquo;s work.
              </p>
            </header>
            <div className="your-log__bar">
              <p>
                {story.commits} commits, read in this tab only.
                {story.leftOut > 0 &&
                  ` ${story.leftOut} left out: dated in the future, or more than a year before the last one.`}
              </p>
              <button
                className="your-log__button"
                onClick={() => clear('Cleared. Nothing of the log is left in this tab.')}
                type="button"
              >
                <Trash2 aria-hidden="true" size={16} /> Clear my log
              </button>
            </div>
            <AttentionSky sky={story.sky}>
              A commit counts once for every folder it touches, whoever made it. A folder that is in more than half of
              the commits is shown as the folders inside it. Merges and commits without files are not counted.
              {story.sky.hiddenCount > 0 &&
                ` ${story.sky.hiddenCount} more ${story.sky.hiddenCount === 1 ? 'folder is' : 'folders are'} counted but not drawn.`}
            </AttentionSky>
            <OwnClip sky={story.sky} />
            <p className="story-room__trust">
              This is one repository and one kind of signal. The local tool adds pull requests, reviews and issues, across
              all of your repositories.{' '}
              <a href={RUN_IT_YOURSELF_URL} rel="noreferrer">
                Run it on your computer
              </a>
            </p>
          </div>
        ) : (
          <div className="your-log">
            <h1>See your own repository as a story</h1>
            <p className="your-log__lede">
              One command, one file, and the same moving map, drawn from your folders. It happens in this tab and goes
              nowhere else.
            </p>
            <ol>
              <li>
                <h2>Run this in the top folder of a Git repository</h2>
                <pre>
                  <code>{LOG_COMMAND}</code>
                </pre>
                <button className="your-log__button" onClick={() => void copy()} type="button">
                  <Copy aria-hidden="true" size={16} /> {copied ? 'Copied' : 'Copy the command'}
                </button>
                <p>
                  It writes <code>{LOG_FILE}</code> beside that folder. The file holds dates and file paths. It holds no
                  author names, email addresses, commit messages or code. Delete it when you are done.
                </p>
              </li>
              <li>
                <h2>Open the file here</h2>
                <div className={`your-log__drop${dragging ? ' is-over' : ''}`}>
                  <label className="your-log__button your-log__button--main">
                    <FileText aria-hidden="true" size={17} /> Choose the file
                    <input
                      accept=".txt,.log,text/plain"
                      autoComplete="off"
                      onChange={(event) => {
                        void open(event.target.files?.[0])
                        event.target.value = ''
                      }}
                      type="file"
                    />
                  </label>
                  <span>or drop it anywhere on this page, or</span>
                  {/* Never holds the paste: browsers may restore a field on reload, or send it to a spelling service. */}
                  <textarea
                    aria-label="Paste the log"
                    autoComplete="off"
                    onChange={(event) => show(event.target.value)}
                    onPaste={(event) => {
                      event.preventDefault()
                      show(event.clipboardData.getData('text/plain'))
                    }}
                    placeholder="paste its contents"
                    rows={1}
                    spellCheck={false}
                    value=""
                  />
                </div>
                <p className="your-log__promise">
                  Usage and error collection is off on this page: it is never loaded here. Your log is not uploaded and
                  not saved, and your browser is told to refuse background uploads from this page. Clear the log, reload
                  or leave the page, and it is gone. The one thing that can stay is a clip of the map, if you choose to
                  record one.
                </p>
              </li>
            </ol>
          </div>
        )}
        <p className="your-log__message" role="status">
          {message}
        </p>
      </main>
    </div>
  )
}
