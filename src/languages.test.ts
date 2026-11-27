import { describe, expect, it } from 'vitest'
import { findLanguage, languageNames } from './languages'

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
