import { detectIndent, type Indent } from './indent'

export interface ViewSettings {
  /**
   * 表示する字下げ。保存した値（saved）があればそれ、なければ本文から推す（推した値は保存しない）。
   * redetect でなければ前に推した値を使い続ける。打つたびに推し直すと、入力の途中で字下げの単位が変わってしまう
   */
  indent(saved: Indent | undefined, text: string, redetect: boolean): Indent
  /** 表示する折り返し。ロック中に切り替えていればその値、なければ保存した値、未設定なら折り返さない */
  wrap(saved: boolean | undefined, locked: boolean): boolean
  /** ロック中に折り返しを切り替えた。ロックしたノートは保存できない（SN が警告を出して捨てる）ので、ロック中の表示にだけ使う */
  wrapWhileLocked(wrap: boolean): void
  /** ロックが外れた。ロック中に切り替えた折り返しを捨てる */
  unlocked(): void
}

/** 1 つのノートについて、表示する字下げと折り返しを決める。推した字下げとロック中の折り返しを覚えておく */
export function createViewSettings(): ViewSettings {
  let detected: Indent | undefined
  let lockedWrap: boolean | undefined
  return {
    indent(saved, text, redetect) {
      if (saved) return saved
      if (redetect || !detected) detected = detectIndent(text)
      return detected
    },
    wrap(saved, locked) {
      return (locked ? lockedWrap : undefined) ?? saved ?? false
    },
    wrapWhileLocked(wrap) {
      lockedWrap = wrap
    },
    unlocked() {
      lockedWrap = undefined
    },
  }
}
