import { describe, expect, it } from 'vitest'
import { changedNoteData, readNoteData, withNoteData } from './note-data'

describe('readNoteData', () => {
  it('ノートごとのデータから、このプラグインの値を読む', () => {
    expect(readNoteData({ language: 'Python', summary: 'fib', indent: { unit: 'space', width: 4 }, wrap: false, other: 1 })).toEqual({
      language: 'Python',
      summary: 'fib',
      indent: { unit: 'space', width: 4 },
      wrap: false,
    })
  })

  it.each([[undefined], [null], ['Python'], [{}], [{ language: 1 }], [{ wrap: 'true' }]])('形が違う値は読まない（%j）', (data) => {
    expect(readNoteData(data)).toEqual({})
  })
})

describe('withNoteData', () => {
  it('渡した値を書き換え、ほかの値は残す', () => {
    expect(withNoteData({ language: 'Go', summary: 'a', other: 1 }, { language: 'Rust' })).toEqual({ language: 'Rust', summary: 'a', other: 1 })
  })

  it('undefined を渡した値は消す', () => {
    expect(withNoteData({ language: 'Go', other: 1 }, { language: undefined })).toEqual({ other: 1 })
  })

  it('データがまだないノートでも書ける', () => {
    expect(withNoteData(undefined, { language: 'Go' })).toEqual({ language: 'Go' })
  })

  it('元のデータを書き換えない', () => {
    const data = { language: 'Go' }
    withNoteData(data, { language: 'Rust' })
    expect(data).toEqual({ language: 'Go' })
  })
})

describe('changedNoteData', () => {
  it('値が違うものだけを返し、消えた値は undefined として返す', () => {
    expect(changedNoteData({ language: 'Go', summary: 'a' }, { language: 'Rust', summary: 'a' })).toEqual({ language: 'Rust' })
    const removed = changedNoteData({ language: 'Go' }, {})
    expect(removed).toHaveProperty('language', undefined)
  })

  it('違いがなければ undefined（オブジェクトの値は、キーの順が違っても同じ）', () => {
    expect(changedNoteData({ language: 'Go' }, { language: 'Go' })).toBeUndefined()
    expect(changedNoteData({ indent: { unit: 'tab', width: 4 } }, { indent: { width: 4, unit: 'tab' } })).toBeUndefined()
    expect(changedNoteData({ indent: { unit: 'tab', width: 4 } }, { indent: { unit: 'tab', width: 8 } })).toEqual({ indent: { unit: 'tab', width: 8 } })
    expect(changedNoteData({}, {})).toBeUndefined()
  })
})
