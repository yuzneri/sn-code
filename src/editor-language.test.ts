// @vitest-environment jsdom
// エディタ（createEditor）のハイライトする言語が、選んだ言語・ノートに保存された言語に切り替わることを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LanguageDescription } from '@codemirror/language'
import { createEditor } from './editor'
import { findLanguage } from './languages'

const parents: HTMLElement[] = []
afterEach(() => {
  parents.splice(0).forEach((parent) => parent.remove())
  vi.restoreAllMocks()
})

function create(language: string | undefined) {
  const parent = document.body.appendChild(document.createElement('div'))
  parents.push(parent)
  const errors: string[] = []
  const editor = createEditor(parent, { text: 'x = 1', language, locked: false }, { onChange: () => {}, onError: (message) => errors.push(message), onPasted: () => {} })
  // CodeMirror は、今の言語の名前を本文の要素の data-language に出す
  const highlighted = () => parent.querySelector('.cm-content')?.getAttribute('data-language') ?? null
  return { editor, errors, highlighted }
}

/** 言語の読み込み（動的 import）が終わるのを待つ */
const loaded = (name: string) => findLanguage(name)!.load()

describe('言語の切り替え', () => {
  it('ノートに保存された言語でハイライトする', async () => {
    const { highlighted } = create('Python')
    await loaded('Python')
    expect(highlighted()).toBe('python')
  })

  it('言語がないノートはハイライトしない', () => {
    expect(create(undefined).highlighted()).toBeNull()
  })

  it('知らない名前の言語はハイライトしない', () => {
    expect(create('No such language').highlighted()).toBeNull()
  })

  it('Plain text（undefined）を選ぶとハイライトをやめる', async () => {
    const { editor, highlighted } = create('Python')
    await loaded('Python')
    editor.setLanguage(undefined)
    expect(highlighted()).toBeNull()
  })

  it('読み込みを待つ間に別の言語を選んだら、先に選んだ言語の読み込みが後に終わっても、後に選んだ言語になる', async () => {
    const [rust, go] = await Promise.all([loaded('Rust'), loaded('Go')])
    let finishRust = () => {}
    vi.spyOn(LanguageDescription.prototype, 'load').mockImplementation(function (this: LanguageDescription) {
      if (this.name !== 'Rust') return Promise.resolve(this.name === 'Go' ? go : this.support!)
      return new Promise((resolve) => (finishRust = () => resolve(rust)))
    })
    const { editor, highlighted } = create(undefined)
    editor.setLanguage('Rust')
    editor.setLanguage('Go')
    await vi.waitFor(() => expect(highlighted()).toBe('go'))
    finishRust()
    await Promise.resolve()
    expect(highlighted()).toBe('go')
  })

  it('他端末で変わった言語を反映する（本文の変更がない通知でも）', async () => {
    const { editor, highlighted } = create('Python')
    editor.update({ language: 'Ruby', locked: false })
    await loaded('Ruby')
    expect(highlighted()).toBe('ruby')
  })

  it('読み込めなければ知らせ、ハイライトしないまま', async () => {
    const description = findLanguage('Haskell')!
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(LanguageDescription.prototype, 'load').mockImplementation(function (this: LanguageDescription) {
      return this === description ? Promise.reject(new Error('offline')) : Promise.resolve(this.support!)
    })
    const { errors, highlighted } = create('Haskell')
    await vi.waitFor(() => expect(errors).toEqual(['Could not load Haskell']))
    expect(highlighted()).toBeNull()
  })

  it('読み込めなければ、前の言語のハイライトも外す。同じ言語をもう一度選ぶと読み込み直す', async () => {
    await loaded('Python')
    const realLoad = LanguageDescription.prototype.load
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const load = vi.spyOn(LanguageDescription.prototype, 'load').mockImplementation(function (this: LanguageDescription) {
      return this.name === 'Haskell' ? Promise.reject(new Error('offline')) : Promise.resolve(this.support!)
    })
    const { editor, errors, highlighted } = create('Python')
    await vi.waitFor(() => expect(highlighted()).toBe('python'))
    editor.setLanguage('Haskell')
    await vi.waitFor(() => expect(errors).toEqual(['Could not load Haskell']))
    expect(highlighted()).toBeNull()

    load.mockImplementation(function (this: LanguageDescription) {
      return realLoad.call(this)
    })
    editor.setLanguage('Haskell')
    await vi.waitFor(() => expect(highlighted()).toBe('haskell'))
  })
})
