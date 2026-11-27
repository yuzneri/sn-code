import snApi from 'sn-extension-api'
import { readNoteData, withNoteData } from './note-data'
import { previewText } from './preview'

export interface NoteUpdate {
  /** エディタに反映すべき本文。本文が変わっていない（ロックの切り替えだけ等）なら undefined */
  text?: string
  /** ノートに保存してある言語の名前（languages.ts）。未設定なら undefined。言語だけが他端末で変わることもあるので、毎回渡す */
  language: string | undefined
  /** ノートの概要（ノート一覧に出す文）。未設定なら undefined。言語と同じく、毎回渡す */
  summary: string | undefined
  locked: boolean
}

export interface NoteBridge {
  /** 本文を保存する。ノート一覧の文（preview_plain）も作り直す */
  save(text: string): void
  /** ノートの言語を保存する。undefined は Plain text */
  saveLanguage(language: string | undefined): void
  /** ノートの概要を保存し、ノート一覧の文を概要から作り直す。空白だけなら概要を消し、一覧にはコードの先頭を出す */
  saveSummary(summary: string): void
  /** ノートの言語の最新の値（届いたものか、自分が保存したもの）。未設定なら undefined */
  readonly language: string | undefined
  /** ノートがロックされているか */
  readonly locked: boolean
}

// SN はノートごとに iframe を作り直す（NoteView が ComponentViewer をノートの uuid ごとに生成する）ので、
// 1 つの iframe の中で扱うノートは 1 つだけ。ノートの切り替えは考えなくてよい。
export function connectNote(onUpdate: (update: NoteUpdate) => void): NoteBridge {
  // ノートの本文・言語・概要の最新の値（届いたものか、自分が保存したもの）。本文はノートが届くまで undefined
  let current: string | undefined
  let language: string | undefined
  let summary: string | undefined

  // 保存を遅らせると、待っている間に届いた外部変更を古い本文の保存で上書きしてしまう（sn-extension-api は予約した時点のノートを送る）。
  // 0 なら入力のたびにその場で送り、postMessage は順に届くので、古い保存が外部変更を追い越さない
  snApi.initialize({ debounceSave: 0 })
  // 自分の保存は親アプリがエコーせず、同期完了の再送（isMetadataUpdate）は sn-extension-api が購読者に知らせないので、
  // ここに届くのは外部からの変更だけ。本文が同じ通知（ロックの切り替え・言語の変更等）でエディタを書き換えるとカーソルが飛ぶので除く。
  // meta はノートの appData[editorIdentifier]（このプラグインのノートごとのデータ）
  snApi.subscribe((text, meta: unknown) => {
    const locked = isLocked()
    language = readNoteData(meta, 'language')
    summary = readNoteData(meta, 'summary')
    if (text === current) {
      onUpdate({ language, summary, locked })
    } else {
      current = text
      onUpdate({ text, language, summary, locked })
    }
  })

  // sn-extension-api の text / meta の setter は、手元のノート（最後に届いたノート）を丸ごとその場で送る。
  // 手元のノートは同期完了の再送でも置き換わり、その中身は自分の最後の保存より古いことがあるので、本文と meta（言語・概要）の片方だけを書くと
  // もう片方が古い値で保存される。送る前に、ずれているほうをすべて最新の値にそろえる（両方ずれていれば 2 回送り、後の送信が正しい）。
  // 手元のノートと同じ値でも、親アプリの値とは違いうる（再送の後に、その古い値へ戻したとき）ので、毎回少なくとも 1 回は送る
  const send = (text: string) => {
    // setter がその場で送るので、preview は先に入れる。入れないと sn-extension-api が本文の先頭から自前の文を作る
    snApi.preview = previewText(text, summary)
    const metaStale = readNoteData(snApi.meta, 'language') !== language || readNoteData(snApi.meta, 'summary') !== summary
    if (metaStale) snApi.meta = withNoteData(withNoteData(snApi.meta, 'language', language), 'summary', summary)
    if (!metaStale || snApi.text !== text) snApi.text = text
  }

  return {
    save(text) {
      current = text
      send(text)
    },
    saveLanguage(next) {
      // 言語の選択はエディタと一緒に作る（最初のノートが届いた後）ので、current が入っていないのは呼び出し側の誤り
      if (current === undefined) throw new Error('ノートが届く前に言語を保存しようとしました')
      language = next
      send(current)
    },
    saveSummary(next) {
      if (current === undefined) throw new Error('ノートが届く前に概要を保存しようとしました')
      summary = next.trim() === '' ? undefined : next
      send(current)
    },
    get language() {
      return language
    },
    get locked() {
      return isLocked()
    },
  }
}

/** ノートがロック（Prevent editing）されているか */
function isLocked(): boolean {
  try {
    return snApi.locked === true
  } catch (error) {
    // appData に org.standardnotes.sn ドメインがないノートでは sn-extension-api の getter が TypeError を投げる。
    // ドメインがない＝ロックが一度も設定されていないので false とみなす
    if (error instanceof TypeError) return false
    throw error
  }
}
