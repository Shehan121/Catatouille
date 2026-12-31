import type { ScanLine } from './parseLabel'
// Served by this app, so a photo is never sent anywhere and no outside service is needed.
import languageUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'

const maxImageSide = 2000
const timeLimitMs = 90_000

/** The message is meant to be shown to the user. */
export class ScanError extends Error {}

type ReadLabelOptions = {
  signal: AbortSignal
  /** From 0 to 1. */
  onProgress: (progress: number) => void
}

/** Shrinks large photos, turns them upright and drops the colors, which makes reading faster and better. */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (error: unknown) {
    console.warn('Unable to open the picture', error)
    throw new ScanError('This picture could not be opened. Try a JPEG or PNG picture.')
  }

  const scale = Math.min(1, maxImageSide / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new ScanError('This browser can’t read pictures.')
  context.filter = 'grayscale(1)'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas
}

/** Reads the text of a label on this device. */
export async function readLabel(file: File, { signal, onProgress }: ReadLabelOptions): Promise<ScanLine[]> {
  const image = await prepareImage(file)
  signal.throwIfAborted()

  let stop: () => void = () => {}
  const stopped = new Promise<never>((_, reject) => {
    const timer = window.setTimeout(
      () => reject(new ScanError('Reading the label took too long.')),
      timeLimitMs,
    )
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    stop = () => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    }
  })

  const reading = recognize(image, onProgress, signal)
  // When the time limit or a cancel wins the race, nobody else handles a late failure.
  reading.catch(() => {})
  try {
    return await Promise.race([reading, stopped])
  } finally {
    stop()
  }
}

async function recognize(
  image: HTMLCanvasElement,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
): Promise<ScanLine[]> {
  const { createWorker, OEM, PSM } = await import('tesseract.js').then((module) => module.default ?? module)
  signal.throwIfAborted()

  let fail: (reason: unknown) => void = () => {}
  const failure = new Promise<never>((_, reject) => {
    fail = reject
  })
  // Without a handler the library reports a failed start only as an uncaught error.
  const starting = createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: new URL(workerUrl, window.location.href).href,
    corePath: new URL(coreUrl, window.location.href).href,
    // The library adds "/eng.traineddata.gz" to this. The question mark turns that into
    // an ignored query, because the real file has a different name in every build.
    langPath: `${new URL(languageUrl, window.location.href).href}?`,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: ({ status, progress }) => {
      if (status === 'recognizing text') onProgress(progress)
    },
    errorHandler: (error: unknown) => fail(error),
  })
  const worker = await Promise.race([starting, failure])
  const terminate = () => void worker.terminate()
  signal.addEventListener('abort', terminate, { once: true })
  try {
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const { data } = await Promise.race([
      worker.recognize(image, {}, { blocks: true, text: false }),
      failure,
    ])
    return (data.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .map((line) => ({
        text: line.text.trim(),
        confidence: line.confidence,
        height: line.bbox.y1 - line.bbox.y0,
      }))
  } finally {
    signal.removeEventListener('abort', terminate)
    await worker.terminate()
  }
}
