/** 字下げの設定。unit は字下げに使う文字、width は字下げ 1 段の幅（タブなら見た目の幅） */
export interface Indent {
  unit: 'tab' | 'space'
  width: IndentWidth
}

export type IndentWidth = (typeof INDENT_WIDTHS)[number]

/** 選べる字下げの幅 */
export const INDENT_WIDTHS = [2, 4, 8] as const

// 字下げのないコードのときの値。CodeMirror の既定（indentUnit がスペース 2）と同じにして、これまでの動きを変えない
const DEFAULT_INDENT: Indent = { unit: 'space', width: 2 }
// タブで字下げしたコードの、タブの見た目の幅。本文からは分からないので、よく使われる幅にする
const DEFAULT_TAB_WIDTH: IndentWidth = 4
// 長いコードで全行を見ないよう、先頭のこの行数だけを見る
const MAX_LINES = 1000

/** ノートごとのデータの indent の値を読む。形が違えば undefined */
export function readIndent(value: unknown): Indent | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { unit, width } = value as Record<string, unknown>
  if (unit !== 'tab' && unit !== 'space') return undefined
  const known = INDENT_WIDTHS.find((w) => w === width)
  return known === undefined ? undefined : { unit, width: known }
}

/**
 * 本文の字下げから、字下げの設定を推す。タブで始まる行がスペースで始まる行より多ければタブ。
 * スペースなら、字下げが深くなった行での深くなった幅（2・4・8）のうち、最も多いもの（同じ数なら狭いほう）。
 * 字下げのある行がなければスペース 2
 */
export function detectIndent(text: string): Indent {
  const lines = text.split('\n', MAX_LINES).filter((line) => line.trim() !== '')
  const tabLines = lines.filter((line) => line.startsWith('\t')).length
  const spaceLines = lines.filter((line) => line.startsWith(' ')).length
  if (tabLines > 0 && tabLines > spaceLines) return { unit: 'tab', width: DEFAULT_TAB_WIDTH }

  // 浅くなるときは何段もまとめて戻るので、深くなるときの幅だけを数える。
  // 奇数などの幅（ブロックコメントの「 * 」や、引数の位置にそろえた継続行）は数えない
  const counts = new Map<IndentWidth, number>()
  let previous = 0
  for (const line of lines) {
    if (line.startsWith('\t')) continue
    const depth = line.length - line.trimStart().length
    const step = INDENT_WIDTHS.find((width) => width === depth - previous)
    if (step !== undefined) counts.set(step, (counts.get(step) ?? 0) + 1)
    previous = depth
  }
  let best: IndentWidth | undefined
  for (const width of INDENT_WIDTHS) {
    if ((counts.get(width) ?? 0) > (best === undefined ? 0 : (counts.get(best) ?? 0))) best = width
  }
  return best === undefined ? DEFAULT_INDENT : { unit: 'space', width: best }
}
