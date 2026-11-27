import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, indentUnit } from '@codemirror/language'
import { closeSearchPanel, openSearchPanel, search, searchKeymap, searchPanelOpen } from '@codemirror/search'
import { Compartment, EditorState, Transaction, type ChangeSpec, type Extension, type TransactionSpec } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, type Command } from '@codemirror/view'
import { ChevronDown, ChevronRight, createElement } from 'lucide'
import type { NoteUpdate } from './bridge'
import type { Indent } from './indent'
import { findLanguage } from './languages'
import { editorTheme } from './theme'

/** エディタに反映するノートの変更。概要はバーの下の欄（layout.ts）が出し、字下げは本文から推すこともあるので setIndent で渡す */
export type EditorUpdate = Pick<NoteUpdate, 'text' | 'language' | 'locked'>

export interface CodeEditor {
  readonly text: string
  /** 外部（他端末など）からの本文・言語の変更とロックの状態を反映する。本文の変更は保存も履歴への追加もしない */
  update(update: EditorUpdate): void
  /**
   * ハイライトする言語を名前（languages.ts）で切り替える。undefined や知らない名前ならハイライトしない。
   * 言語ごとのパーサーは初めて使うときに読み込むので、読み込み終えるまでは前の言語のまま
   */
  setLanguage(name: string | undefined): void
  /** バーのボタンのコマンドを実行し、エディタにフォーカスを戻す（ボタンから続けて入力できるように） */
  run(command: Command): void
  /** 検索・置換のパネルを開く（開いていれば閉じる） */
  toggleSearch(): void
  /** これから打つ字下げとタブの見た目の幅を変える。すでにある字下げは書き換えない */
  setIndent(indent: Indent): void
  /** 長い行を折り返すか（折り返さなければ横にスクロールする） */
  setWrap(wrap: boolean): void
  /** text を選択範囲に（選んでいなければカーソルの位置に）貼り付ける。キーボードでの貼り付けと同じ編集として扱う。ロック中は何もしない */
  paste(text: string): void
}

export interface EditorHandlers {
  /** ユーザーの編集で本文が変わった */
  onChange(text: string): void
  /** 言語を読み込めなかったなど、ユーザーに知らせること */
  onError(message: string): void
  /** 貼り付け（キーボード・長押しのメニュー・貼り付けのボタン）で本文が変わった。intoEmpty は貼り付ける前の本文が空（空白と改行だけを含む）だったか */
  onPasted(intoEmpty: boolean): void
}

/** コードを編集するエディタ。行番号を付け、長い行は既定では折り返さずに横にスクロールする（setWrap で折り返す） */
export function createEditor(parent: HTMLElement, initial: EditorUpdate, handlers: EditorHandlers): CodeEditor {
  const lock = new Compartment()
  const languageSlot = new Compartment()
  const indentSlot = new Compartment()
  const wrapSlot = new Compartment()
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: initial.text,
      extensions: [
        lock.of(lockExtension(initial.locked)),
        languageSlot.of([]),
        indentSlot.of([]),
        wrapSlot.of([]),
        history(),
        // Tab で字下げする。キーボードだけで抜けるには Esc の後に Tab（CodeMirror の既定の動作）
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap, ...foldKeymap, indentWithTab]),
        lineNumbers(),
        foldGutter({ markerDOM: foldMarker }),
        // 長いコードでは、画面に見えている部分しか描かないので、ブラウザの検索では画面の外の文字が見つからない
        search({ top: true }),
        bracketMatching(),
        closeBrackets(),
        indentOnInput(),
        // コードに、スマホのキーボードの自動修正（大文字化・引用符の置き換えなど）や綴りの下線が入らないようにする
        EditorView.contentAttributes.of({ spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
        editorTheme,
        EditorView.updateListener.of((update) => {
          if (update.transactions.some(isLocalEdit)) handlers.onChange(update.state.doc.toString())
          if (update.transactions.some((tr) => tr.docChanged && tr.isUserEvent('input.paste'))) handlers.onPasted(update.startState.doc.toString().trim() === '')
        }),
      ],
    }),
  })

  // 最後に選ばれた言語。読み込みを待つ間に別の言語が選ばれたら、前の読み込みの結果は捨てる
  let requested: string | undefined
  const setLanguage = (name: string | undefined) => {
    if (name === requested) return
    requested = name
    const description = findLanguage(name)
    if (!description) {
      view.dispatch({ effects: languageSlot.reconfigure([]) })
      return
    }
    description.load().then(
      (support) => {
        if (requested === name) view.dispatch({ effects: languageSlot.reconfigure(support) })
      },
      (error: unknown) => {
        console.error(`言語（${description.name}）を読み込めませんでした`, error)
        if (requested !== name) return
        // 前の言語のハイライトを残すと、選んだ言語と食い違う。requested も戻し、同じ言語をもう一度選べば読み込み直せるようにする
        requested = undefined
        view.dispatch({ effects: languageSlot.reconfigure([]) })
        handlers.onError(`Could not load ${description.name}`)
      },
    )
  }
  setLanguage(initial.language)

  return {
    get text() {
      return view.state.doc.toString()
    },
    update({ text, language, locked }) {
      view.dispatch({
        ...(text === undefined ? {} : externalUpdate(view.state, text)),
        effects: lock.reconfigure(lockExtension(locked)),
      })
      setLanguage(language)
    },
    setLanguage,
    run(command) {
      command(view)
      view.focus()
    },
    toggleSearch() {
      // 開くと検索の欄にフォーカスが移るので、run と違ってエディタにはフォーカスを戻さない
      if (searchPanelOpen(view.state)) closeSearchPanel(view)
      else openSearchPanel(view)
    },
    setIndent(indent) {
      view.dispatch({ effects: indentSlot.reconfigure(indentExtension(indent)) })
    },
    setWrap(wrap) {
      view.dispatch({ effects: wrapSlot.reconfigure(wrap ? EditorView.lineWrapping : []) })
    },
    paste(text) {
      // クリップボードを読む（確認を待つ）間にロックされることがある。CodeMirror 自身の貼り付けも readOnly を確かめる
      if (view.state.readOnly) return
      view.dispatch(view.state.replaceSelection(text), { userEvent: 'input.paste', scrollIntoView: true })
      view.focus()
    },
  }
}

/** 折りたたみの印（開いているときは下向き、畳んでいるときは右向きの chevron） */
function foldMarker(open: boolean): HTMLElement {
  const marker = document.createElement('span')
  marker.className = 'cm-foldMarker'
  marker.title = open ? 'Fold' : 'Unfold'
  marker.append(createElement(open ? ChevronDown : ChevronRight, { width: 14, height: 14, 'aria-hidden': 'true' }))
  return marker
}

/** 字下げの設定の拡張。タブの見た目の幅も字下げの幅にそろえる（タブで字下げしたときの 1 段の幅になる） */
export function indentExtension({ unit, width }: Indent): Extension {
  return [indentUnit.of(unit === 'tab' ? '\t' : ' '.repeat(width)), EditorState.tabSize.of(width)]
}

/** ロックの状態に応じて、読み取り専用にする拡張 */
// readOnly だけでは足りない。キーマップのコマンドには readOnly を確かめずに本文を書き換えるものがある。
// editable を外すと contenteditable でなくなり、キー入力そのものが届かない（選択とコピーはできる）
export function lockExtension(locked: boolean): Extension {
  return [EditorState.readOnly.of(locked), EditorView.editable.of(!locked)]
}

/** 外部からの変更を反映するトランザクション。remote の注釈で保存の対象から外し、undo で巻き戻せないよう履歴にも入れない */
export function externalUpdate(state: EditorState, text: string): TransactionSpec {
  return {
    // エディタは改行を LF にそろえて持つので、届いた本文も同じ規則で読み直してから比べる。CRLF のままだと最初の改行から先がすべて差分になる
    changes: minimalChange(state.doc.toString(), state.toText(text).toString()),
    annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(false)],
  }
}

/** 保存すべき変更か。外部からの変更をそのまま保存すると、親アプリがノートの更新日時を書き換えてしまう */
export function isLocalEdit(tr: Transaction): boolean {
  return tr.docChanged && tr.annotation(Transaction.remote) !== true
}

/** from を to にする変更のうち、共通の先頭と末尾を除いた範囲だけを置き換えるもの。同じなら undefined */
// 全文を置き換えるとカーソルとスクロール位置が先頭か末尾へ飛ぶので、共通の先頭と末尾を除いた範囲だけを置き換える
export function minimalChange(from: string, to: string): ChangeSpec | undefined {
  if (from === to) return undefined
  const max = Math.min(from.length, to.length)
  let start = 0
  while (start < max && from.charCodeAt(start) === to.charCodeAt(start)) start++
  let end = 0
  while (end < max - start && from.charCodeAt(from.length - 1 - end) === to.charCodeAt(to.length - 1 - end)) end++
  return { from: start, to: from.length - end, insert: to.slice(start, to.length - end) }
}
