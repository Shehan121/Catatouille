import { describe, expect, it } from 'vitest'
import { parseLabel, type ScanLine } from './parseLabel'

const options = { today: '2027-01-10', monthFirst: false }

function lines(...texts: string[]): ScanLine[] {
  return texts.map((text) => ({ text, confidence: 95, height: 20 }))
}

function dates(...texts: string[]) {
  return parseLabel(lines(...texts), options).dates
}

describe('parseLabel dates', () => {
  it.each([
    ['USE BY 15.03.2027', '2027-03-15'],
    ['Best before 2027-03-15', '2027-03-15'],
    ['EXP 15/03/27', '2027-03-15'],
    ['Use by: 15 MAR 2027', '2027-03-15'],
    ['BBE 15MAR27', '2027-03-15'],
    ['Best by March 15, 2027', '2027-03-15'],
    ['Mindestens haltbar bis 15.03.27', '2027-03-15'],
    ['MHD 15. DEZ 2027', '2027-12-15'],
    ['Zu verbrauchen bis: 15.03.2027 L4471 14:22', '2027-03-15'],
    ['EXP 27-03-15', '2027-03-15'],
  ])('reads %s', (text, expected) => {
    expect(dates(text)[0]?.value).toBe(expected)
  })

  it('marks a date with the right words in front as clear', () => {
    expect(dates('USE BY', '15.03.2027')).toEqual([{ value: '2027-03-15', confidence: 'clear' }])
    expect(dates('15.03.2027')[0].confidence).toBe('check')
    expect(parseLabel([{ text: 'USE BY 15.03.2027', confidence: 50, height: 20 }], options).dates[0].confidence).toBe('check')
  })

  it('repairs letters read in place of digits', () => {
    expect(dates('USE BY O5.O3.2O27')[0].value).toBe('2027-03-05')
    expect(dates('EXP I5 MAR 2027')[0].value).toBe('2027-03-15')
  })

  it('offers both readings when day and month could be swapped', () => {
    const [first, second] = dates('USE BY 04/03/2027')
    expect([first.value, second.value]).toEqual(['2027-03-04', '2027-04-03'])
    expect(first.confidence).toBe('check')
    expect(parseLabel(lines('USE BY 04/03/2027'), { ...options, monthFirst: true }).dates[0].value).toBe('2027-04-03')
  })

  it('uses the last day when only a month is printed', () => {
    expect(dates('Best before end: 02/2028')[0]).toMatchObject({ value: '2028-02-29' })
    expect(dates('BEST BEFORE FEB 2027')[0]).toMatchObject({ value: '2027-02-28' })
  })

  it('assumes the next occurrence when no year is printed', () => {
    expect(dates('USE BY 20 JAN')[0]).toMatchObject({ value: '2027-01-20', confidence: 'check' })
    expect(dates('USE BY 05 JAN')[0]).toMatchObject({ value: '2028-01-05', confidence: 'check' })
  })

  it('never offers a packing date', () => {
    expect(dates('PACKED ON 02.01.2027 USE BY 15.01.2027').map(({ value }) => value)).toEqual(['2027-01-15'])
    expect(dates('Verpackt am 02.01.2027')).toEqual([])
  })

  it('ignores impossible, far away and unrelated numbers', () => {
    expect(dates('USE BY 31.02.2027', '15.03.1999', 'Tel 030 12 34 56', '4 006381 333931', '3.5 % fat', '500 g')).toEqual([])
  })

  it('points out a date that has passed', () => {
    expect(dates('USE BY 05.01.2027')).toEqual([
      { value: '2027-01-05', confidence: 'check', note: 'This date has passed' },
    ])
  })
})

describe('parseLabel names', () => {
  it('takes the largest text that is not other print', () => {
    const { name } = parseLabel([
      { text: 'Fresh from the farm', confidence: 90, height: 20 },
      { text: '~ GREEK STYLE', confidence: 92, height: 60 },
      { text: 'YOGURT', confidence: 91, height: 58 },
      { text: 'Ingredients: milk, cultures', confidence: 95, height: 90 },
      { text: 'USE BY 15.03.2027', confidence: 95, height: 80 },
      { text: '500 g', confidence: 95, height: 100 },
    ], options)
    expect(name).toEqual({ value: 'Greek style yogurt', confidence: 'clear' })
  })

  it('is unsure about unclear print and gives up on noise', () => {
    expect(parseLabel([{ text: 'Oat Drink', confidence: 70, height: 20 }], options).name)
      .toEqual({ value: 'Oat Drink', confidence: 'check' })
    expect(parseLabel([{ text: 'xq|/ wv', confidence: 20, height: 20 }, ...lines('|| 4', '')], options))
      .toEqual({ name: null, dates: [] })
  })
})
