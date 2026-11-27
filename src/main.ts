import 'sn-extension-api/dist/sn.min.css'
import './style.css'
import { connectNote } from './bridge'
import { detectLanguage } from './detect'
import { detectIndent, type Indent } from './indent'
import { createEditor, type CodeEditor } from './editor'
import { createLayout, type Layout } from './layout'

const app = document.querySelector<HTMLDivElement>('#app')!
let editor: CodeEditor | undefined
let layout: Layout | undefined
// 表示している字下げの設定。未設定のノートで推した値を、打っている間は変えずに使い続けるために持つ
let shownIndent: Indent | undefined
// ロック中に切り替えた折り返し。ロックしたノートは保存できない（SN が警告を出して捨てる）ので、ロック中の表示にだけ使う
let lockedWrap: boolean | undefined

// エディタは最初のノートを受け取ってから作る。受け取る前に入力されると、sn-extension-api がノートのない状態で保存しようとして例外を投げる
const bridge = connectNote((update) => {
  if (editor && layout) {
    editor.update(update)
    layout.setLocked(update.locked)
    layout.setLanguage(update.language)
    layout.setSummary(update.summary)
    showIndent(update.text !== undefined)
    if (!update.locked) lockedWrap = undefined
    showWrap()
    return
  }
  layout = createLayout(app, {
    onCommand(command) {
      editor?.run(command)
    },
    onSearch() {
      editor?.toggleSearch()
    },
    onLanguageChange: chooseLanguage,
    text: () => editor?.text ?? '',
    onPaste(text) {
      editor?.paste(text)
    },
    onSummaryChange(summary) {
      bridge.saveData({ summary })
    },
    onIndentChange(indent) {
      bridge.saveData({ indent })
      showIndent(false)
    },
    onWrapChange(wrap) {
      if (bridge.locked) lockedWrap = wrap
      else bridge.saveData({ wrap })
      showWrap()
    },
  })
  layout.setLocked(update.locked)
  layout.setLanguage(update.language)
  layout.setSummary(update.summary)
  editor = createEditor(layout.editorPane, update, {
    onChange(text) {
      bridge.save(text)
    },
    onError(message) {
      layout?.showMessage(message)
    },
    onPasted(intoEmpty) {
      if (intoEmpty) showIndent(true)
      detectPastedLanguage(intoEmpty)
    },
  })
  showIndent(true)
  showWrap()
})

/**
 * ノートの字下げの設定をエディタと選択に反映する。未設定なら本文から推す（保存はしない）。
 * 推し直すのは redetect のとき（開いたとき・外から本文が変わったとき・空のノートに貼り付けたとき）だけ。
 * 打つたびに推し直すと、入力の途中で字下げの単位が変わってしまう
 */
function showIndent(redetect: boolean): void {
  if (!editor || !layout) return
  const indent = bridge.data.indent ?? (redetect || !shownIndent ? detectIndent(editor.text) : shownIndent)
  shownIndent = indent
  editor.setIndent(indent)
  layout.setIndent(indent)
}

/** 折り返すかをエディタとボタンに反映する。未設定なら折り返さない（ロック中に切り替えていれば、その値） */
function showWrap(): void {
  if (!editor || !layout) return
  const wrap = (bridge.locked ? lockedWrap : undefined) ?? bridge.data.wrap ?? false
  editor.setWrap(wrap)
  layout.setWrap(wrap)
}

/** ノートの言語を変え、ハイライトと言語の選択の表示をそろえて保存する。undefined は Plain text */
function chooseLanguage(name: string | undefined): void {
  editor?.setLanguage(name)
  layout?.setLanguage(name)
  bridge.saveData({ language: name })
}

/**
 * 言語が決まっていない空のノートに貼り付けたら、本文から言語を推して設定する。選んだ言語は上書きしない。
 * 空のノートに限るのは、手で Plain text を選んだノートと、言語を選んでいないノートを区別できないため
 * （どちらも言語の値がない）。空でなければ、Plain text を選んだ後の貼り付けで言語が変わってしまう
 */
function detectPastedLanguage(intoEmpty: boolean): void {
  if (!editor || !intoEmpty || bridge.data.language !== undefined) return
  detectLanguage(editor.text).then(
    (name) => {
      // 推している間に、手で言語を選んだりロックされたりしていたら、そちらを優先する
      if (name !== undefined && bridge.data.language === undefined && !bridge.locked) chooseLanguage(name)
    },
    // 推定はユーザーが頼んだ操作ではないので、失敗（オフラインで読み込めないなど）を画面には出さない
    (error: unknown) => console.error('言語を推定できませんでした', error),
  )
}
