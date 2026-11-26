// @vitest-environment jsdom
// 全部コピー（copyText）が、渡した文字をそのまま写し、フォーカスを元の場所に戻すことを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './copy'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

/** execCommand('copy') の代わり。呼ばれたときに選ばれている欄の文字を覚え、result を返す */
function stubCopy(result: boolean | Error) {
  const copied: string[] = []
  document.execCommand = vi.fn(() => {
    const buffer = document.querySelector<HTMLTextAreaElement>('.copy-buffer')!
    copied.push(buffer.value.slice(buffer.selectionStart, buffer.selectionEnd))
    if (result instanceof Error) throw result
    return result
  })
  return copied
}

describe('copyText', () => {
  it('改行や字下げ、最後の改行を含めて、そのまま写す', () => {
    const copied = stubCopy(true)
    const code = 'def a():\n\treturn 1\n'
    expect(copyText(code)).toBe(true)
    expect(copied).toEqual([code])
  })

  it('写した後に一時的な欄を消し、フォーカスを元の場所に戻す', () => {
    stubCopy(true)
    const input = document.body.appendChild(document.createElement('input'))
    input.focus()
    copyText('x')
    expect(document.querySelector('.copy-buffer')).toBeNull()
    expect(document.activeElement).toBe(input)
  })

  it('書き込めなければ false を返す', () => {
    stubCopy(false)
    expect(copyText('x')).toBe(false)
  })

  it('execCommand が例外を投げても、一時的な欄を消してから例外を伝える', () => {
    stubCopy(new Error('denied'))
    expect(() => copyText('x')).toThrow('denied')
    expect(document.querySelector('.copy-buffer')).toBeNull()
  })
})
