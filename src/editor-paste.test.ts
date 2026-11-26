// @vitest-environment jsdom
// 貼り付けのボタンから渡した文字を、エディタ（createEditor の paste）がキーボードでの貼り付けと同じように入れ、
// どちらの貼り付けも知らせる（言語の推定のきっかけになる）ことを確かめる
import { afterEach, describe, expect, it } from 'vitest'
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
  const saved: string[] = []
  const pasted: boolean[] = []
  const editor = createEditor(
    parent,
    { text, language: undefined, locked: false },
    { onChange: (t) => saved.push(t), onError: () => {}, onPasted: (intoEmpty) => pasted.push(intoEmpty) },
  )
  const view = EditorView.findFromDOM(parent.querySelector('.cm-editor')!)!
  return { editor, saved, view, pasted }
}

describe('paste', () => {
  it('選択範囲を置き換え、保存する', () => {
    const { editor, saved, view } = create('let a = 1')
    view.dispatch({ selection: { anchor: 4, head: 5 } })
    editor.paste('value')
    expect(editor.text).toBe('let value = 1')
    expect(saved).toEqual(['let value = 1'])
  })

  it('選んでいなければカーソルの位置に入れ、カーソルを貼り付けた文字の後ろに置く', () => {
    const { editor, view } = create('ab')
    view.dispatch({ selection: { anchor: 1 } })
    editor.paste('X\nY')
    expect(editor.text).toBe('aX\nYb')
    expect(view.state.selection.main.head).toBe(4)
  })

  it('ロック中は貼り付けない（確認を待つ間にロックされても、ロックしたノートを変えない）', () => {
    const { editor, saved } = create('secret')
    editor.update({ language: undefined, locked: true })
    editor.paste('X')
    expect(editor.text).toBe('secret')
    expect(saved).toEqual([])
  })

  it('CRLF の改行は、キーボードでの貼り付けと同じく LF にそろえる', () => {
    const { editor } = create('')
    editor.paste('a\r\nb')
    expect(editor.text).toBe('a\nb')
  })
})

describe('貼り付けの知らせ（onPasted）', () => {
  it('貼り付けのボタンでの貼り付けを知らせる', () => {
    const { editor, pasted } = create('')
    editor.paste('x = 1')
    expect(pasted).toEqual([true])
  })

  it('キーボードでの貼り付け（CodeMirror の input.paste）を知らせる', () => {
    const { view, pasted } = create('')
    view.dispatch({ changes: { from: 0, insert: 'x = 1' }, userEvent: 'input.paste' })
    expect(pasted).toEqual([true])
  })

  it('貼り付ける前に本文が空だったかを知らせる（空白と改行だけなら空）', () => {
    const { editor, pasted } = create('# note')
    editor.paste('\nx = 1')
    const blank = create('\n\n  ')
    blank.editor.paste('x = 1')
    expect([...pasted, ...blank.pasted]).toEqual([false, true])
  })

  it('打った入力や外部からの変更は知らせない', () => {
    const { editor, view, pasted } = create('')
    view.dispatch({ changes: { from: 0, insert: 'a' }, userEvent: 'input.type' })
    editor.update({ text: 'from another device', language: undefined, locked: false })
    expect(pasted).toEqual([])
  })
})
