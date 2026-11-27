import { describe, expect, it } from 'vitest'
import { previewText } from './preview'

describe('previewText', () => {
  it('改行と字下げを 1 つの空白にまとめ、前後の空白を除く', () => {
    expect(previewText('\n\nfunction a() {\n    return 1\n}\n')).toBe('function a() { return 1 }')
  })

  it('長いコードは 90 文字で切り、末尾に … を付ける', () => {
    expect(previewText('x'.repeat(100))).toBe(`${'x'.repeat(90)}…`)
  })

  it('絵文字を途中で切らない', () => {
    expect(previewText('😀'.repeat(91))).toBe(`${'😀'.repeat(90)}…`)
  })

  it('概要があれば、コードでなく概要を出す（長ければ同じく切る）', () => {
    expect(previewText('def fib(n):\n    pass', '  Fibonacci  helper ')).toBe('Fibonacci helper')
    expect(previewText('x', 'y'.repeat(100))).toBe(`${'y'.repeat(90)}…`)
  })

  it('空白だけの概要はないものとみなし、コードの先頭を出す', () => {
    expect(previewText('def fib(n):\n    pass', '   ')).toBe('def fib(n): pass')
  })
})
