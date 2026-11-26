// @vitest-environment jsdom
// 上部のバー（createLayout）の、言語の選択・ロック中の無効化・全部コピーの振る舞いを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { indentLess, indentMore, redo, undo } from '@codemirror/commands'
import { createLayout, type LayoutHandlers } from './layout'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.replaceChildren()
})

function create(text = 'code') {
  const root = document.body.appendChild(document.createElement('div'))
  const handlers = {
    onCommand: vi.fn(),
    onSearch: vi.fn(),
    onLanguageChange: vi.fn(),
    text: () => text,
  } satisfies LayoutHandlers
  const layout = createLayout(root, handlers)
  const select = root.querySelector<HTMLSelectElement>('select[aria-label="Language"]')!
  const button = (label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!
  const choose = (value: string) => {
    select.value = value
    select.dispatchEvent(new Event('change'))
  }
  return { root, layout, handlers, select, button, choose }
}

describe('言語の選択', () => {
  it('Plain text を選ぶと undefined、言語を選ぶとその名前を渡す', () => {
    const { handlers, select, choose } = create()
    choose('Python')
    expect(handlers.onLanguageChange).toHaveBeenLastCalledWith('Python')
    const plain = [...select.options].find((option) => option.text === 'Plain text')!
    choose(plain.value)
    expect(handlers.onLanguageChange).toHaveBeenLastCalledWith(undefined)
  })

  it('ノートの言語を表示し、言語がないときと一覧にない名前は Plain text と表示する', () => {
    const { layout, select } = create()
    layout.setLanguage('Rust')
    expect(select.selectedOptions[0].text).toBe('Rust')
    layout.setLanguage(undefined)
    expect(select.selectedOptions[0].text).toBe('Plain text')
    layout.setLanguage('Some future language')
    expect(select.selectedOptions[0].text).toBe('Plain text')
  })
})

describe('ロック', () => {
  it('ロック中は編集のボタンと言語の選択を無効にし、検索と全部コピーは使える。解除で戻る', () => {
    const { layout, select, button } = create()
    layout.setLocked(true)
    expect(['Undo', 'Redo', 'Outdent', 'Indent'].map((label) => button(label).disabled)).toEqual([true, true, true, true])
    expect(select.disabled).toBe(true)
    expect(button('Find and replace').disabled).toBe(false)
    expect(button('Copy all').disabled).toBe(false)
    layout.setLocked(false)
    expect(button('Undo').disabled).toBe(false)
    expect(select.disabled).toBe(false)
  })
})

describe('全部コピー', () => {
  it('本文の全体を写し、しばらく写したことを示す', () => {
    vi.useFakeTimers()
    let copied = ''
    document.execCommand = vi.fn(() => {
      copied = document.querySelector<HTMLTextAreaElement>('.copy-buffer')!.value
      return true
    })
    const { root, button } = create('line 1\nline 2\n')
    button('Copy all').click()
    expect(copied).toBe('line 1\nline 2\n')
    expect(root.querySelector('button[aria-label="Copied"]')).not.toBeNull()
    vi.runAllTimers()
    expect(button('Copy all')).not.toBeNull()
  })

  it('写せなければメッセージを出し、写したことは示さない', () => {
    document.execCommand = vi.fn(() => false)
    const { root, button } = create()
    button('Copy all').click()
    expect(root.querySelector('[role=status]')?.textContent).toBe('Could not copy the code')
    expect(root.querySelector('button[aria-label="Copied"]')).toBeNull()
  })

  it('execCommand が例外を投げても、メッセージを出す', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    document.execCommand = vi.fn(() => {
      throw new Error('denied')
    })
    const { root, button } = create()
    button('Copy all').click()
    expect(root.querySelector('[role=status]')?.textContent).toBe('Could not copy the code')
  })
})

describe('編集と検索のボタン', () => {
  it('押すとコマンドと検索をハンドラに渡す', () => {
    const { handlers, button } = create()
    for (const label of ['Undo', 'Redo', 'Outdent', 'Indent', 'Find and replace']) button(label).click()
    expect(handlers.onCommand.mock.calls.map(([command]) => command)).toEqual([undo, redo, indentLess, indentMore])
    expect(handlers.onSearch).toHaveBeenCalledOnce()
  })
})
