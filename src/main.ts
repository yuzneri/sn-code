import 'sn-extension-api/dist/sn.min.css'
import './style.css'
import { connectNote } from './bridge'
import { detectLanguage } from './detect'
import { createEditor, type CodeEditor } from './editor'
import { createLayout, type Layout } from './layout'

const app = document.querySelector<HTMLDivElement>('#app')!
let editor: CodeEditor | undefined
let layout: Layout | undefined

// エディタは最初のノートを受け取ってから作る。受け取る前に入力されると、sn-extension-api がノートのない状態で保存しようとして例外を投げる
const bridge = connectNote((update) => {
  if (editor && layout) {
    editor.update(update)
    layout.setLocked(update.locked)
    layout.setLanguage(update.language)
    layout.setSummary(update.summary)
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
    onPasted: detectPastedLanguage,
  })
})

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
