// @vitest-environment jsdom
// 上部のバーと概要の欄（createLayout）の、言語の選択・ロック中の無効化・全部コピー・概要の振る舞いを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { indentLess, indentMore, redo, undo } from '@codemirror/commands'
import { createLayout, type LayoutHandlers } from './layout'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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
    onPaste: vi.fn(),
    onSummaryChange: vi.fn(),
    onIndentChange: vi.fn(),
    onWrapChange: vi.fn(),
  } satisfies LayoutHandlers
  const layout = createLayout(root, handlers)
  const select = root.querySelector<HTMLSelectElement>('select[aria-label="Language"]')!
  const summary = root.querySelector<HTMLInputElement>('input[aria-label="Summary"]')!
  const indent = root.querySelector<HTMLSelectElement>('select[aria-label="Indentation"]')!
  const button = (label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!
  const choose = (value: string) => {
    select.value = value
    select.dispatchEvent(new Event('change'))
  }
  return { root, layout, handlers, select, summary, indent, button, choose }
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
  it('ロック中は編集と貼り付けのボタンと言語と字下げの選択を無効にし、検索と全部コピーは使える。解除で戻る', () => {
    const { layout, select, indent, button } = create()
    layout.setLocked(true)
    expect(['Undo', 'Redo', 'Outdent', 'Indent', 'Paste'].map((label) => button(label).disabled)).toEqual([true, true, true, true, true])
    expect(select.disabled).toBe(true)
    expect(indent.disabled).toBe(true)
    expect(button('Find and replace').disabled).toBe(false)
    expect(button('Copy all').disabled).toBe(false)
    layout.setLocked(false)
    expect(button('Undo').disabled).toBe(false)
    expect(select.disabled).toBe(false)
    expect(indent.disabled).toBe(false)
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

/** クリップボードを差し替える。text は読める文字（null なら読み取りを断られる） */
function stubClipboard(text: string | null) {
  vi.stubGlobal('navigator', {
    platform: '',
    clipboard: {
      readText: async () => {
        if (text === null) throw new DOMException('Read permission denied.', 'NotAllowedError')
        return text
      },
    },
  })
}

/** 非同期の判定や読み取りが終わるのを待つ */
const settle = () => new Promise((resolve) => setTimeout(resolve))

describe('貼り付け', () => {
  it('クリップボードを読める環境ではボタンを出し、押すと読んだ文字を渡す', async () => {
    stubClipboard('print(1)')
    const { handlers, button } = create()
    expect(button('Paste').hidden).toBe(false)
    button('Paste').click()
    await settle()
    expect(handlers.onPaste).toHaveBeenCalledWith('print(1)')
  })

  it('読めない環境（Permissions Policy で拒否される Chromium 系）ではボタンを出さない', () => {
    stubClipboard('x')
    Object.defineProperty(document, 'featurePolicy', { configurable: true, value: { allowsFeature: () => false } })
    try {
      expect(create().button('Paste').hidden).toBe(true)
    } finally {
      delete (document as { featurePolicy?: unknown }).featurePolicy
    }
  })

  it('読めなかったら（確認を断ったなど）メッセージを出し、何も渡さない', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubClipboard(null)
    const { root, handlers, button } = create()
    button('Paste').click()
    await settle()
    expect(root.querySelector('[role=status]')?.textContent).toBe('Could not read the clipboard')
    expect(handlers.onPaste).not.toHaveBeenCalled()
  })
})

describe('概要', () => {
  it('ノートの概要を表示し、概要がなければ空にする', () => {
    const { layout, summary } = create()
    layout.setSummary('Fibonacci')
    expect(summary.value).toBe('Fibonacci')
    layout.setSummary(undefined)
    expect(summary.value).toBe('')
  })

  it('書き換えるたびに欄の文字を渡し、空白だけなら undefined を渡す', () => {
    const { handlers, summary } = create()
    summary.value = 'Fib'
    summary.dispatchEvent(new Event('input'))
    expect(handlers.onSummaryChange).toHaveBeenLastCalledWith('Fib')
    summary.value = '  '
    summary.dispatchEvent(new Event('input'))
    expect(handlers.onSummaryChange).toHaveBeenLastCalledWith(undefined)
  })

  it('ロック中は書き換えられず、解除で戻る', () => {
    const { layout, summary } = create()
    layout.setLocked(true)
    expect(summary.readOnly).toBe(true)
    layout.setLocked(false)
    expect(summary.readOnly).toBe(false)
  })
})

describe('字下げの選択', () => {
  it('スペースとタブの、幅 2・4・8 を選べる', () => {
    const { indent } = create()
    expect([...indent.options].map((option) => option.text)).toEqual(['Spaces: 2', 'Spaces: 4', 'Spaces: 8', 'Tabs: 2', 'Tabs: 4', 'Tabs: 8'])
  })

  it('選ぶと字下げの設定を渡し、今の設定を表示できる', () => {
    const { layout, handlers, indent } = create()
    indent.selectedIndex = [...indent.options].findIndex((option) => option.text === 'Tabs: 8')
    indent.dispatchEvent(new Event('change'))
    expect(handlers.onIndentChange).toHaveBeenLastCalledWith({ unit: 'tab', width: 8 })
    layout.setIndent({ unit: 'space', width: 4 })
    expect(indent.selectedOptions[0].text).toBe('Spaces: 4')
  })
})

describe('折り返しのボタン', () => {
  it('押すと押した後の状態を渡し、今の状態を押されているかで表示する', () => {
    const { layout, handlers, button } = create()
    layout.setWrap(false)
    button('Soft wrap').click()
    expect(handlers.onWrapChange).toHaveBeenLastCalledWith(true)
    layout.setWrap(true)
    expect(button('Soft wrap').getAttribute('aria-pressed')).toBe('true')
    button('Soft wrap').click()
    expect(handlers.onWrapChange).toHaveBeenLastCalledWith(false)
  })

  it('ロック中も押せる（ロックしたノートの長い行を読むため）', () => {
    const { layout, button } = create()
    layout.setLocked(true)
    expect(button('Soft wrap').disabled).toBe(false)
  })
})
