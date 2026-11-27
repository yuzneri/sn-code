// 表示する字下げと折り返しの決め方（createViewSettings）を確かめる
import { describe, expect, it } from 'vitest'
import { createViewSettings } from './view-settings'

const spaces4 = 'def a():\n    return 1\n'
const tabs = 'func a() {\n\treturn\n}\n'

describe('字下げ', () => {
  it('保存した字下げがあれば、本文から推さずにそれを使う', () => {
    const view = createViewSettings()
    expect(view.indent({ unit: 'tab', width: 8 }, spaces4, true)).toEqual({ unit: 'tab', width: 8 })
  })

  it('未設定なら本文から推す', () => {
    const view = createViewSettings()
    expect(view.indent(undefined, spaces4, true)).toEqual({ unit: 'space', width: 4 })
  })

  it('推し直さないとき（打っている間）は、本文が変わっても前に推した値を使う', () => {
    const view = createViewSettings()
    view.indent(undefined, spaces4, true)
    expect(view.indent(undefined, tabs, false)).toEqual({ unit: 'space', width: 4 })
  })

  it('推し直すとき（開いた・外から本文が変わった・空のノートに貼り付けた）は、今の本文から推す', () => {
    const view = createViewSettings()
    view.indent(undefined, spaces4, true)
    expect(view.indent(undefined, tabs, true)).toEqual({ unit: 'tab', width: 4 })
  })

  it('まだ推していなければ、推し直さないときでも本文から推す', () => {
    const view = createViewSettings()
    expect(view.indent(undefined, tabs, false)).toEqual({ unit: 'tab', width: 4 })
  })
})

describe('折り返し', () => {
  it('保存した値を使い、未設定なら折り返さない', () => {
    const view = createViewSettings()
    expect(view.wrap(true, false)).toBe(true)
    expect(view.wrap(undefined, false)).toBe(false)
  })

  it('ロック中に切り替えた値は、ロック中だけ使う', () => {
    const view = createViewSettings()
    view.wrapWhileLocked(true)
    expect(view.wrap(false, true)).toBe(true)
  })

  it('ロック中に切り替えていなければ、ロック中も保存した値を使う', () => {
    const view = createViewSettings()
    expect(view.wrap(true, true)).toBe(true)
  })

  it('ロックが外れたら、ロック中に切り替えた値を捨て、保存した値に戻る（次にロックしたときも残らない）', () => {
    const view = createViewSettings()
    view.wrapWhileLocked(true)
    view.unlocked()
    expect(view.wrap(false, false)).toBe(false)
    expect(view.wrap(false, true)).toBe(false)
  })
})
