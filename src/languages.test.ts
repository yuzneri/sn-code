import { describe, expect, it } from 'vitest'
import { findLanguage, languageNames, readLanguage, withLanguage } from './languages'

describe('languageNames', () => {
  it('主な言語を含み、名前が重ならない', () => {
    expect(languageNames).toEqual(expect.arrayContaining(['JavaScript', 'TypeScript', 'Python', 'Go', 'Rust', 'SQL', 'Shell']))
    expect(new Set(languageNames).size).toBe(languageNames.length)
  })

  it('大文字と小文字を区別せずに名前順に並ぶ', () => {
    const lower = languageNames.map((name) => name.toLowerCase())
    expect(lower).toEqual([...lower].sort((a, b) => a.localeCompare(b, 'en')))
  })

  it('一覧の名前はすべて findLanguage で見つかる', () => {
    expect(languageNames.every((name) => findLanguage(name)?.name === name)).toBe(true)
  })
})

describe('findLanguage', () => {
  it('名前がない、または知らない名前なら見つからない（ハイライトしない）', () => {
    expect(findLanguage(undefined)).toBeUndefined()
    expect(findLanguage('No such language')).toBeUndefined()
  })

  it('別名や小文字では探さない（保存するのは name なので）', () => {
    expect(findLanguage('js')).toBeUndefined()
    expect(findLanguage('javascript')).toBeUndefined()
  })
})

describe('readLanguage', () => {
  it('ノートごとのデータの language を読む', () => {
    expect(readLanguage({ language: 'Python' })).toBe('Python')
  })

  it.each([[undefined], [null], ['Python'], [{}], [{ language: 1 }]])('形が違えば undefined（%j）', (meta) => {
    expect(readLanguage(meta)).toBeUndefined()
  })
})

describe('withLanguage', () => {
  it('言語を書き換え、ほかの値は残す', () => {
    expect(withLanguage({ language: 'Go', other: 1 }, 'Rust')).toEqual({ language: 'Rust', other: 1 })
  })

  it('Plain text（undefined）なら言語の値を消す', () => {
    expect(withLanguage({ language: 'Go', other: 1 }, undefined)).toEqual({ other: 1 })
  })

  it('データがまだないノートでも書ける', () => {
    expect(withLanguage(undefined, 'Go')).toEqual({ language: 'Go' })
  })

  it('元のデータを書き換えない', () => {
    const meta = { language: 'Go' }
    withLanguage(meta, 'Rust')
    expect(meta).toEqual({ language: 'Go' })
  })
})
