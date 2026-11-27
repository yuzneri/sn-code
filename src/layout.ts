import { indentLess, indentMore, redo, undo } from '@codemirror/commands'
import type { Command } from '@codemirror/view'
import { Check, ClipboardPaste, Copy, createElement, ListIndentDecrease, ListIndentIncrease, Redo2, Search, TextWrap, Undo2, type IconNode } from 'lucide'
import { copyText } from './copy'
import { element } from './dom'
import { INDENT_WIDTHS, type Indent } from './indent'
import { languageNames } from './languages'
import { canReadClipboard } from './paste'

const MESSAGE_DURATION = 6000
const COPIED_DURATION = 1500
// option の value に undefined は入らないので、Plain text は空文字で表す（言語の名前に空文字はない）
const PLAIN_TEXT = ''

export interface Layout {
  /** CodeMirror を置く要素 */
  readonly editorPane: HTMLElement
  /** ロック中は編集と貼り付けのボタンと言語と字下げの選択を無効にし、概要を書き換えられなくする（全部コピーと検索はできる） */
  setLocked(locked: boolean): void
  /** 言語の選択に、ノートの言語を出す。undefined や一覧にない名前は Plain text と出す */
  setLanguage(name: string | undefined): void
  /** 字下げの選択に、今の字下げの設定を出す */
  setIndent(indent: Indent): void
  /** 折り返しのボタンに、今の折り返しの状態を出す */
  setWrap(wrap: boolean): void
  /** 概要の欄に、ノートの概要を出す。undefined なら空にする */
  setSummary(summary: string | undefined): void
  /** バーの下に短いメッセージ（エラーなど）をしばらく出す */
  showMessage(message: string): void
}

export interface LayoutHandlers {
  /** 編集のボタンが押された */
  onCommand(command: Command): void
  /** 検索のボタンが押された */
  onSearch(): void
  /** 言語が選ばれた。undefined は Plain text */
  onLanguageChange(name: string | undefined): void
  /** 全部コピーで写す文字（今の本文の全体） */
  text(): string
  /** 貼り付けのボタンで、クリップボードから読んだ文字 */
  onPaste(text: string): void
  /** 字下げの設定が選ばれた */
  onIndentChange(indent: Indent): void
  /** 折り返しのボタンが押された。wrap は押した後の状態 */
  onWrapChange(wrap: boolean): void
  /** 概要の欄が書き換えられた（1 文字ごと）。空白だけなら undefined（概要なし。一覧にはコードの先頭を出す） */
  onSummaryChange(summary: string | undefined): void
}

/**
 * 上部のバー（左から全部コピーと貼り付け、編集と検索のボタン、右端に字下げの選択と折り返しのボタンと言語の選択）と、その下の概要の欄とエディタの場所を作る。
 * 貼り付けのボタンは、クリップボードを読めない環境（paste.ts）では出さない
 */
export function createLayout(root: HTMLElement, handlers: LayoutHandlers): Layout {
  const toolbar = element('div', 'toolbar')

  // 元に戻す・やり直し・字下げ。スマホのキーボードには Ctrl+Z や Tab がないので、ボタンでもできるようにする
  const editBar = element('div', 'edit-bar')
  editBar.setAttribute('role', 'toolbar')
  editBar.setAttribute('aria-label', 'Editing')
  const editButtons = [
    toolButton(Undo2, `Undo (${shortcutPrefix()}Z)`, () => handlers.onCommand(undo)),
    toolButton(Redo2, `Redo (${isMac() ? '⇧⌘Z' : 'Ctrl+Y'})`, () => handlers.onCommand(redo)),
    toolButton(ListIndentDecrease, 'Outdent (Shift+Tab)', () => handlers.onCommand(indentLess)),
    toolButton(ListIndentIncrease, 'Indent (Tab)', () => handlers.onCommand(indentMore)),
  ]
  const searchButton = toolButton(Search, `Find and replace (${shortcutPrefix()}F)`, handlers.onSearch)
  // 字下げの種類と幅を 1 つの選択にまとめ、狭い画面でも幅を取らないようにする
  const indentSelect = element('select', 'indent-select')
  indentSelect.title = 'Indentation'
  indentSelect.setAttribute('aria-label', 'Indentation')
  for (const unit of ['space', 'tab'] as const) {
    for (const width of INDENT_WIDTHS) indentSelect.append(new Option(`${unit === 'tab' ? 'Tabs' : 'Spaces'}: ${width}`, indentValue({ unit, width })))
  }
  indentSelect.addEventListener('change', () => handlers.onIndentChange(parseIndentValue(indentSelect.value)))
  // 言語の選択と並べて見せるが、狭い画面では編集のボタンと一緒に横にスクロールさせ、言語の選択の位置を変えない
  const viewSettings = element('div', 'view-settings')
  // ロック中も無効にしない。ロックしたノートの長い行を読むのに要る（保存するかは main が決める）
  const wrapButton = toolButton(TextWrap, 'Soft wrap', () => handlers.onWrapChange(wrapButton.getAttribute('aria-pressed') !== 'true'))
  viewSettings.append(indentSelect, wrapButton)
  editBar.append(...editButtons, element('span', 'separator'), searchButton, viewSettings)

  const languageSelect = element('select', 'language-select')
  languageSelect.title = 'Language'
  languageSelect.setAttribute('aria-label', 'Language')
  languageSelect.append(new Option('Plain text', PLAIN_TEXT), ...languageNames.map((name) => new Option(name, name)))
  languageSelect.addEventListener('change', () => {
    const value = languageSelect.value
    handlers.onLanguageChange(value === PLAIN_TEXT ? undefined : value)
  })

  const copyButton = toolButton(Copy, 'Copy all', () => {
    let copied = false
    try {
      copied = copyText(handlers.text())
    } catch (error) {
      console.error('コードをコピーできませんでした', error)
    }
    if (!copied) {
      layout.showMessage('Could not copy the code')
      return
    }
    setIcon(copyButton, Check, 'Copied')
    setTimeout(() => setIcon(copyButton, Copy, 'Copy all'), COPIED_DURATION)
  })

  const pasteButton = toolButton(ClipboardPaste, 'Paste', () => {
    navigator.clipboard.readText().then(handlers.onPaste, (error: unknown) => {
      // Firefox と Safari で、確認を断ったときもここに来る
      console.error('クリップボードを読めませんでした', error)
      layout.showMessage('Could not read the clipboard')
    })
  })
  pasteButton.hidden = !canReadClipboard()

  // 行の中に置く場所はないので、バーの下に重ねて出す
  const message = element('span', 'toolbar-message')
  message.setAttribute('role', 'status')
  let messageTimer: ReturnType<typeof setTimeout> | undefined

  // コピーと貼り付けは編集のボタンと違って横にスクロールさせず、狭い画面でも常に見える左端に置く
  toolbar.append(copyButton, pasteButton, element('span', 'separator'), editBar, languageSelect, message)

  const summaryInput = element('input', 'summary-input')
  summaryInput.type = 'text'
  summaryInput.placeholder = 'Summary (shown in the note list)'
  summaryInput.setAttribute('aria-label', 'Summary')
  summaryInput.addEventListener('input', () => handlers.onSummaryChange(summaryInput.value.trim() === '' ? undefined : summaryInput.value))
  const summaryBar = element('div', 'summary-bar')
  summaryBar.append(summaryInput)

  const editorPane = element('div', 'editor-pane')
  root.append(toolbar, summaryBar, editorPane)

  const layout: Layout = {
    editorPane,
    setLocked(locked) {
      for (const button of [...editButtons, pasteButton]) button.disabled = locked
      languageSelect.disabled = locked
      indentSelect.disabled = locked
      // disabled でなく readOnly にして、ロック中も概要を選んでコピーできるようにする
      summaryInput.readOnly = locked
    },
    setLanguage(name) {
      languageSelect.value = name !== undefined && languageNames.includes(name) ? name : PLAIN_TEXT
    },
    setIndent(indent) {
      indentSelect.value = indentValue(indent)
    },
    setWrap(wrap) {
      wrapButton.setAttribute('aria-pressed', String(wrap))
    },
    setSummary(summary) {
      summaryInput.value = summary ?? ''
    },
    showMessage(text) {
      clearTimeout(messageTimer)
      message.textContent = text
      messageTimer = setTimeout(() => (message.textContent = ''), MESSAGE_DURATION)
    },
  }
  return layout
}

/** 字下げの選択の option の value（例 space-4） */
function indentValue({ unit, width }: Indent): string {
  return `${unit}-${width}`
}

/** indentValue で作った value を、字下げの設定に戻す */
function parseIndentValue(value: string): Indent {
  const [unit, width] = value.split('-')
  return { unit: unit as Indent['unit'], width: Number(width) as Indent['width'] }
}

/** アイコンだけのボタン。label はツールチップと読み上げに使う */
function toolButton(icon: IconNode, label: string, onClick: () => void): HTMLButtonElement {
  const button = element('button', 'tool-button')
  button.type = 'button'
  setIcon(button, icon, label)
  // ボタンにフォーカスを移さず、エディタの選択範囲を保つ（検索の欄の初期値は、選択している語になる）
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('click', onClick)
  return button
}

/** ボタンのアイコンとラベルを差し替える */
function setIcon(button: HTMLButtonElement, icon: IconNode, label: string): void {
  button.title = label
  button.setAttribute('aria-label', label)
  button.replaceChildren(createElement(icon, { width: 16, height: 16, 'aria-hidden': 'true' }))
}

/** ツールチップに書くショートカットの修飾キー（CodeMirror の Mod に当たるキー） */
function shortcutPrefix(): string {
  return isMac() ? '⌘' : 'Ctrl+'
}

/** CodeMirror が Mod を ⌘ として扱う端末か */
function isMac(): boolean {
  // navigator.platform は非推奨だが、CodeMirror のキー判定がこれを見ているので合わせる。
  // userAgent などで判定すると、ツールチップと実際に効くキーが食い違うことがある
  return /Mac|iPhone|iPad/.test(navigator.platform)
}
