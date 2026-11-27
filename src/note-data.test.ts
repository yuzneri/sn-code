import { describe, expect, it } from 'vitest'
import { readNoteData, withNoteData } from './note-data'

describe('readNoteData', () => {
  it('ノートごとのデータの値を読む', () => {
    expect(readNoteData({ language: 'Python', summary: 'fib' }, 'language')).toBe('Python')
    expect(readNoteData({ language: 'Python', summary: 'fib' }, 'summary')).toBe('fib')
  })

  it.each([[undefined], [null], ['Python'], [{}], [{ language: 1 }]])('形が違えば undefined（%j）', (data) => {
    expect(readNoteData(data, 'language')).toBeUndefined()
  })
})

describe('withNoteData', () => {
  it('値を書き換え、ほかの値は残す', () => {
    expect(withNoteData({ language: 'Go', other: 1 }, 'language', 'Rust')).toEqual({ language: 'Rust', other: 1 })
    expect(withNoteData({ language: 'Go' }, 'summary', 'fib')).toEqual({ language: 'Go', summary: 'fib' })
  })

  it('undefined なら値を消す', () => {
    expect(withNoteData({ language: 'Go', other: 1 }, 'language', undefined)).toEqual({ other: 1 })
  })

  it('データがまだないノートでも書ける', () => {
    expect(withNoteData(undefined, 'language', 'Go')).toEqual({ language: 'Go' })
  })

  it('元のデータを書き換えない', () => {
    const data = { language: 'Go' }
    withNoteData(data, 'language', 'Rust')
    expect(data).toEqual({ language: 'Go' })
  })
})
