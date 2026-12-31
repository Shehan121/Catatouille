import { Camera, ImageUp } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { parseLabel, type ScanConfidence, type ScanResult } from './parseLabel'
import { readLabel, ScanError } from './readLabel'
import './scan.css'

type LabelScannerProps = {
  /** What the form holds now, to offer only values that would change it. */
  name: string
  useBy: string
  onScanned: (result: ScanResult) => void
  onUseName: (name: string) => void
  onUseDate: (useBy: string) => void
}

type ScanState =
  | { status: 'idle' }
  | { status: 'reading'; progress: number }
  | { status: 'done'; result: ScanResult }
  | { status: 'failed'; message: string }

const confidenceLabels: Record<ScanConfidence, string> = {
  clear: 'Read clearly',
  check: 'Please check',
}

function getToday(): string {
  const now = new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(year, month - 1, day))
}

export function LabelScanner({ name, useBy, onScanned, onUseName, onUseDate }: LabelScannerProps) {
  const [state, setState] = useState<ScanState>({ status: 'idle' })
  const [preview, setPreview] = useState<string | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const pictureRef = useRef<HTMLInputElement>(null)
  const running = useRef<AbortController | null>(null)
  // A computer has no camera app to hand over to, so it only offers pictures.
  const [hasCamera] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false)

  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  async function scan(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Allows choosing the same picture again.
    event.target.value = ''
    if (!file) return

    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setPreview(URL.createObjectURL(file))
    setState({ status: 'reading', progress: 0 })
    try {
      const lines = await readLabel(file, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setState({ status: 'reading', progress })
        },
      })
      if (controller.signal.aborted) return
      const result = parseLabel(lines, {
        today: getToday(),
        monthFirst: navigator.language === 'en-US',
      })
      setState({ status: 'done', result })
      onScanned(result)
    } catch (error: unknown) {
      if (controller.signal.aborted) return
      if (!(error instanceof ScanError)) console.warn('Label scan failed', error)
      setState({
        status: 'failed',
        message: error instanceof ScanError ? error.message : 'The label reader could not be started.',
      })
    }
  }

  function cancel() {
    running.current?.abort()
    setPreview(null)
    setState({ status: 'idle' })
  }

  return (
    <section className="label-scanner" aria-label="Scan a label">
      <div className="scan-buttons">
        {hasCamera && (
          <button className="secondary-button" type="button" onClick={() => cameraRef.current?.click()}>
            <Camera size={16} strokeWidth={1.7} aria-hidden="true" /> Take a photo
          </button>
        )}
        <button className="secondary-button" type="button" onClick={() => pictureRef.current?.click()}>
          <ImageUp size={16} strokeWidth={1.7} aria-hidden="true" /> {hasCamera ? 'Choose a picture' : 'Scan a picture of the label'}
        </button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={(event) => void scan(event)} aria-label="Photo of the label" hidden />
        <input ref={pictureRef} type="file" accept="image/*" onChange={(event) => void scan(event)} aria-label="Picture of the label" hidden />
      </div>
      {state.status === 'idle' && (
        <p>Fills in the name and date for you to check, or type them below. The picture stays on this device.</p>
      )}

      {preview && <img className="scan-preview" src={preview} alt="The label you chose" />}

      <div role="status">
        {state.status === 'reading' && 'Reading the label. This can take a few seconds.'}
        {state.status === 'failed' && `${state.message} You can type the details below.`}
        {state.status === 'done' && <ScanSummary result={state.result} />}
      </div>
      {state.status === 'reading' && (
        <div className="scan-progress">
          <progress aria-label="Reading progress" value={state.progress} max={1} />
          <button className="secondary-button" type="button" onClick={cancel}>Cancel scan</button>
        </div>
      )}
      {state.status === 'done' && (
        <div className="scan-choices">
          {state.result.name && state.result.name.value !== name && (
            <button className="secondary-button" type="button" onClick={() => onUseName(state.result.name!.value)}>
              Use “{state.result.name.value}”
            </button>
          )}
          {state.result.dates.filter(({ value }) => value !== useBy).map(({ value }) => (
            <button className="secondary-button" type="button" key={value} onClick={() => onUseDate(value)}>
              Use {formatDate(value)}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function ScanSummary({ result: { name, dates } }: { result: ScanResult }) {
  if (!name && dates.length === 0) {
    return <>Nothing on this label could be read. Try a closer, sharper picture, or type the details below.</>
  }

  const date = dates[0]
  return (
    <>
      <p>Found on the label. Check it before you save.</p>
      <ul className="scan-found">
        <li>
          Name: {name ? <strong>{name.value}</strong> : 'not readable'}
          {name && <ConfidenceMark confidence={name.confidence} />}
        </li>
        <li>
          Use-by date: {date ? <strong>{formatDate(date.value)}</strong> : 'not readable'}
          {date && <ConfidenceMark confidence={date.confidence} />}
          {date?.note && <small>{date.note}</small>}
        </li>
      </ul>
    </>
  )
}

function ConfidenceMark({ confidence }: { confidence: ScanConfidence }) {
  return <span className={`scan-confidence is-${confidence}`}>{confidenceLabels[confidence]}</span>
}
