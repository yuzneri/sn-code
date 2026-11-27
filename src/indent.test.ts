import { describe, expect, it } from 'vitest'
import { detectIndent, readIndent } from './indent'

describe('detectIndent', () => {
  it.each([
    ['スペース 4 の Python', 'def total(items):\n    result = 0\n    for item in items:\n        result += item\n    return result\n', { unit: 'space', width: 4 }],
    ['スペース 2 の JavaScript', "function a(x) {\n  if (x) {\n    return 1\n  }\n  return 0\n}\n", { unit: 'space', width: 2 }],
    ['スペース 8', 'int main() {\n        if (x) {\n                return 1;\n        }\n}\n', { unit: 'space', width: 8 }],
    ['タブの Go', 'func main() {\n\tfor i := 0; i < 3; i++ {\n\t\tfmt.Println(i)\n\t}\n}\n', { unit: 'tab', width: 4 }],
  ])('%s', (_, text, indent) => {
    expect(detectIndent(text)).toEqual(indent)
  })

  it('字下げのある行がなければスペース 2', () => {
    expect(detectIndent('SELECT *\nFROM users;\n')).toEqual({ unit: 'space', width: 2 })
    expect(detectIndent('')).toEqual({ unit: 'space', width: 2 })
  })

  it('タブとスペースが混ざっていれば、行の多いほう', () => {
    expect(detectIndent('a {\n\tb\n\tc\n  d\n}\n')).toEqual({ unit: 'tab', width: 4 })
    expect(detectIndent('a {\n  b\n  c\n\td\n}\n')).toEqual({ unit: 'space', width: 2 })
  })

  it('ブロックコメントの「 * 」や、位置をそろえた継続行の幅は数えない', () => {
    const code = '/**\n * Adds.\n * @param a\n */\nfunction add(a,\n             b) {\n    return a + b\n}\n\nfunction sub(a, b) {\n    return a - b\n}\n'
    expect(detectIndent(code)).toEqual({ unit: 'space', width: 4 })
  })

  it('何段もまとめて浅くなる行は数えない（深くなるときの幅で決める）', () => {
    const code = 'class A:\n    def f(self):\n        if x:\n            return 1\nclass B:\n    def g(self):\n        pass\n'
    expect(detectIndent(code)).toEqual({ unit: 'space', width: 4 })
  })
})

describe('readIndent', () => {
  it('保存した字下げの設定を読む', () => {
    expect(readIndent({ unit: 'tab', width: 8 })).toEqual({ unit: 'tab', width: 8 })
  })

  it.each([[undefined], ['tab'], [{ unit: 'tab' }], [{ unit: 'tabs', width: 4 }], [{ unit: 'space', width: 3 }], [{ unit: 'space', width: '4' }]])(
    '形が違えば undefined（%j）',
    (value) => {
      expect(readIndent(value)).toBeUndefined()
    },
  )
})
