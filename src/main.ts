import 'sn-extension-api/dist/sn.min.css'
import './style.css'
import { connectNote } from './bridge'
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
    return
  }
  layout = createLayout(app, {
    onCommand(command) {
      editor?.run(command)
    },
    onSearch() {
      editor?.toggleSearch()
    },
    onLanguageChange(name) {
      editor?.setLanguage(name)
      bridge.saveLanguage(name)
    },
    text: () => editor?.text ?? '',
    onPaste(text) {
      editor?.paste(text)
    },
  })
  layout.setLocked(update.locked)
  layout.setLanguage(update.language)
  editor = createEditor(layout.editorPane, update, {
    onChange(text) {
      bridge.save(text)
    },
    onError(message) {
      layout?.showMessage(message)
    },
  })
})
