// @vitest-environment jsdom
// エディタ（createEditor の setIndent・setWrap）が、選んだ字下げの設定で字下げし、タブを選んだ幅で見せ、長い行を折り返すかを切り替えることを確かめる
import { afterEach, describe, expect, it } from 'vitest'
import { indentMore } from '@codemirror/commands'
import { EditorView } from '@codemirror/view'
import { createEditor } from './editor'
import './jsdom-range'

const parents: HTMLElement[] = []
afterEach(() => {
  parents.splice(0).forEach((parent) => parent.remove())
})

function create(text: string) {
  const parent = document.body.appendChild(document.createElement('div'))
  parents.push(parent)
  const editor = createEditor(parent, { text, language: undefined, locked: false }, { onChange: () => {}, onError: () => {}, onPasted: () => {} })
  const view = EditorView.findFromDOM(parent.querySelector('.cm-editor')!)!
  return { editor, view }
}

describe('setIndent', () => {
  it.each([
    [{ unit: 'space', width: 4 } as const, '    x'],
    [{ unit: 'space', width: 8 } as const, '        x'],
    [{ unit: 'tab', width: 2 } as const, '\tx'],
  ])('字下げのボタン（indentMore）で、選んだ設定の 1 段を入れる（%j）', (indent, expected) => {
    const { editor } = create('x')
    editor.setIndent(indent)
    editor.run(indentMore)
    expect(editor.text).toBe(expected)
  })

  it('タブの見た目の幅を、選んだ幅にする', () => {
    const { editor, view } = create('\tx')
    editor.setIndent({ unit: 'tab', width: 8 })
    expect(view.state.tabSize).toBe(8)
  })

  it('すでにある字下げは書き換えない', () => {
    const { editor } = create('  x\n\ty')
    editor.setIndent({ unit: 'tab', width: 4 })
    expect(editor.text).toBe('  x\n\ty')
  })
})

describe('setWrap', () => {
  it('長い行を折り返すかを切り替える', () => {
    const { editor, view } = create('x')
    const wrapping = () => view.contentDOM.classList.contains('cm-lineWrapping')
    expect(wrapping()).toBe(false)
    editor.setWrap(true)
    expect(wrapping()).toBe(true)
    editor.setWrap(false)
    expect(wrapping()).toBe(false)
  })
})
