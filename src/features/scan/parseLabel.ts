export type ScanLine = {
  text: string
  /** How sure the text recognition is, from 0 to 100. */
  confidence: number
  /** Height of the line in the picture. Product names are usually the largest text. */
  height: number
}

/** `check` covers unclear print and dates that can be read in more than one way. */
export type ScanConfidence = 'clear' | 'check'

export type ScannedName = { value: string; confidence: ScanConfidence }

export type ScannedDate = {
  /** YYYY-MM-DD */
  value: string
  confidence: ScanConfidence
  note?: string
}

export type ScanResult = {
  name: ScannedName | null
  /** Most likely use-by date first. */
  dates: ScannedDate[]
}

export type ParseOptions = {
  today: string
  /** Whether 03/04/2027 means 4 March, as in the United States. */
  monthFirst: boolean
}

// English and German labels.
const useByWords = /USE\s*BY|BEST\s*(?:BEFORE|BY)|\bBB[ED]?\b|\bEXP(?:IRY|IRES)?\b|VERBRAUCHEN|HALTBAR|\bMHD\b/g
const madeWords = /PACK(?:ED|AGED)|\bPKD\b|PRODUCED|\bPROD\b|\bMF[GD]\b|MANUFACTURED|HERGESTELLT|VERPACKT|PRODUZIERT|FROZEN ON|EINGEFROREN/g
const otherPrint = /INGREDIENT|ZUTATEN|CONTAINS|ENTHÄLT|KCAL|\bKJ\b|WWW\.|HTTP|\bLOT\b|BATCH|CHARGE|KEEP |STORE |REFRIGERAT|KÜHL|LAGERN|PRODUCT OF|PER 100|NUTRITION|NET WT|NETTO/

const months: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, MRZ: 3, MÄR: 3, APR: 4, MAY: 5, MAI: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, OKT: 10, NOV: 11, DEC: 12, DEZ: 12,
}

// Printed dates are often read with O for 0, and I, L or | for 1.
const digit = '[0-9OQIL|]'
const day = `${digit}{1,2}`
const year = `(?:20${digit}{2}|2O${digit}{2}|${digit}{2})`
const longYear = `2[0O]${digit}{2}`
const gap = '\\s*[./\\-,\' ]\\s*'
const month = `(${Object.keys(months).join('|')})[A-ZÄ]*\\.?`
const start = `(?<![0-9A-Z.])`
const end = `(?![0-9])`

function isDigitLike(text: string): boolean {
  // At least half must be real digits, or ordinary words would count as numbers.
  const real = text.replace(/\D/g, '').length
  return real * 2 >= text.replace(/[^0-9A-Z|]/g, '').length
}

function toNumber(text: string): number {
  return Number(text.replace(/[OQ]/g, '0').replace(/[IL|]/g, '1'))
}

function toYear(text: string): number {
  const value = toNumber(text)
  return value < 100 ? 2000 + value : value
}

function toDate(yearValue: number, monthValue: number, dayValue: number): string | null {
  const date = new Date(Date.UTC(yearValue, monthValue - 1, dayValue))
  const isReal = date.getUTCFullYear() === yearValue
    && date.getUTCMonth() === monthValue - 1
    && date.getUTCDate() === dayValue
  return isReal ? date.toISOString().slice(0, 10) : null
}

function endOfMonth(yearValue: number, monthValue: number): string | null {
  if (monthValue < 1 || monthValue > 12) return null
  return new Date(Date.UTC(yearValue, monthValue, 0)).toISOString().slice(0, 10)
}

type Reading = { value: string | null; note?: string; isUnsure?: boolean }

type DatePattern = {
  pattern: RegExp
  /** Too short to trust without words such as "use by" in front. */
  needsWords?: boolean
  read: (parts: string[], options: ParseOptions, isPlausible: (value: string | null) => boolean) => Reading[]
}

const monthOnlyNote = 'Only a month is printed, so this is its last day'
const orderNote = 'Day and month could be the other way round'

const datePatterns: DatePattern[] = [
  {
    pattern: new RegExp(`${start}(${longYear})${gap}(${day})${gap}(${day})${end}`, 'g'),
    read: ([y, m, d]) => [{ value: toDate(toYear(y), toNumber(m), toNumber(d)) }],
  },
  {
    pattern: new RegExp(`${start}(${day})(${gap})(${day})${gap}(${year})${end}`, 'g'),
    read: ([first, separator, second, y], { monthFirst }, isPlausible) => {
      const [a, b] = [toNumber(first), toNumber(second)]
      const dayFirst = toDate(toYear(y), b, a)
      const monthFirstValue = toDate(toYear(y), a, b)
      // Dots are only used for day.month.year.
      if (separator.includes('.') && isPlausible(dayFirst)) return [{ value: dayFirst }]

      const readings = (monthFirst ? [monthFirstValue, dayFirst] : [dayFirst, monthFirstValue])
        .filter((value, index, all) => isPlausible(value) && all.indexOf(value) === index)
      if (readings.length === 0) return [{ value: toDate(toYear(first), b, toNumber(y)), isUnsure: true }]
      return readings.map((value) => readings.length > 1
        ? { value, isUnsure: true, note: orderNote }
        : { value })
    },
  },
  {
    pattern: new RegExp(`${start}(${day})(?:ST|ND|RD|TH)?[\\s.\\-/]*${month}[\\s.\\-/,']*(${year})${end}`, 'g'),
    read: ([d, m, y]) => [{ value: toDate(toYear(y), months[m], toNumber(d)) }],
  },
  {
    pattern: new RegExp(`${start}${month}[\\s.\\-/]*(${day})(?:ST|ND|RD|TH)?[\\s,.\\-/]+(${year})${end}`, 'g'),
    read: ([m, d, y]) => [{ value: toDate(toYear(y), months[m], toNumber(d)) }],
  },
  {
    pattern: new RegExp(`${start}${month}[\\s.\\-/']*(${longYear})${end}`, 'g'),
    read: ([m, y]) => [{ value: endOfMonth(toYear(y), months[m]), note: monthOnlyNote }],
  },
  {
    pattern: new RegExp(`${start}(${day})\\s*[./\\-]\\s*(${longYear})${end}`, 'g'),
    read: ([m, y]) => [{ value: endOfMonth(toYear(y), toNumber(m)), note: monthOnlyNote }],
  },
  {
    pattern: new RegExp(`${start}(${day})[\\s.\\-/]*${month}(?![A-Z0-9])`, 'g'),
    needsWords: true,
    read: ([d, m], { today }) => {
      const thisYear = Number(today.slice(0, 4))
      const value = toDate(thisYear, months[m], toNumber(d))
      return [{
        value: value !== null && value < today ? toDate(thisYear + 1, months[m], toNumber(d)) : value,
        isUnsure: true,
        note: 'No year is printed, so this is the next time that date comes round',
      }]
    },
  },
]

function lastMatchIndex(text: string, words: RegExp): number {
  return Array.from(text.matchAll(words)).at(-1)?.index ?? -1
}

function shiftYears(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`
}

const clearLineConfidence = 75

function findDates(lines: ScanLine[], options: ParseOptions): ScannedDate[] {
  const earliest = shiftYears(options.today, -1)
  const latest = shiftYears(options.today, 10)
  const isPlausible = (value: string | null) => value !== null && value >= earliest && value <= latest
  const found: Array<ScannedDate & { hasWords: boolean }> = []

  lines.forEach((line, lineIndex) => {
    let text = line.text.toUpperCase()
    const before = lines.slice(Math.max(0, lineIndex - 2), lineIndex).map((other) => other.text.toUpperCase()).join('\n')

    for (const { pattern, needsWords = false, read } of datePatterns) {
      text = text.replace(pattern, (match: string, ...rest: unknown[]) => {
        const parts = rest.filter((part) => typeof part === 'string').slice(0, -1) as string[]
        const offset = rest.find((part) => typeof part === 'number') as number
        if (!isDigitLike(match.replace(/[A-ZÄ]{3,}/g, ''))) return match

        // The nearest words in front decide what a date is for.
        const context = `${before}\n${text.slice(0, offset)}`
        const useByIndex = lastMatchIndex(context, useByWords)
        const madeIndex = lastMatchIndex(context, madeWords)
        const hasWords = useByIndex > madeIndex
        if (needsWords && !hasWords) return match

        const readings = read(parts, options, isPlausible).filter(({ value }) => isPlausible(value))
        if (readings.length === 0) return match
        if (madeIndex <= useByIndex) {
          for (const { value, note, isUnsure = false } of readings) {
            const isPast = value! < options.today
            const isClear = hasWords && !isUnsure && !isPast && line.confidence >= clearLineConfidence
            found.push({
              value: value!,
              confidence: isClear ? 'clear' : 'check',
              note: isPast ? 'This date has passed' : note,
              hasWords,
            })
          }
        }
        // Blanked out, so that a shorter pattern cannot read part of the same date.
        return '#'.repeat(match.length)
      })
    }
  })

  // Without words, the later date is more likely to be the use-by date than the packing date.
  const ranked = found
    .map((date, index) => ({ date, index }))
    .sort((left, right) => {
      if (left.date.hasWords !== right.date.hasWords) return left.date.hasWords ? -1 : 1
      if (left.date.note === orderNote && right.date.note === orderNote) return left.index - right.index
      return right.date.value.localeCompare(left.date.value)
    })
    .map(({ date }) => date)

  const values = new Set<string>()
  return ranked
    .filter(({ value }) => !values.has(value) && values.add(value))
    .slice(0, 3)
    .map(({ value, confidence, note }) => ({ value, confidence, ...(note ? { note } : {}) }))
}

function cleanName(text: string): string {
  const trimmed = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})%]+$/gu, '').replace(/\s+/g, ' ')
  if (trimmed !== trimmed.toUpperCase()) return trimmed
  return trimmed.charAt(0) + trimmed.slice(1).toLowerCase()
}

function isLikelyName({ text, confidence }: ScanLine): boolean {
  const upper = text.toUpperCase()
  const letters = text.replace(/[^\p{L}]/gu, '').length
  return confidence >= 60
    && /\p{L}{3}/u.test(text)
    && letters >= text.replace(/\s/g, '').length * 0.7
    && text.trim().length <= 60
    && !otherPrint.test(upper)
    && upper.search(useByWords) === -1
    && upper.search(madeWords) === -1
}

function findName(lines: ScanLine[]): ScannedName | null {
  const candidates = lines.map((line) => (isLikelyName(line) ? line : null))
  let largest = -1
  candidates.forEach((line, index) => {
    if (line && (largest === -1 || line.height > candidates[largest]!.height)) largest = index
  })
  if (largest === -1) return null

  // A long name is often split over two lines of about the same size.
  const first = candidates[largest]!
  const next = candidates[largest + 1]
  const parts = next && next.height >= first.height * 0.8 ? [first, next] : [first]
  const value = cleanName(parts.map((line) => line.text.trim()).join(' ')).slice(0, 120)
  return { value, confidence: parts.every((line) => line.confidence >= 85) ? 'clear' : 'check' }
}

export function parseLabel(lines: ScanLine[], options: ParseOptions): ScanResult {
  return { name: findName(lines), dates: findDates(lines, options) }
}
