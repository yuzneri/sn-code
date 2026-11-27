// ノート一覧に出す文の長さ（コードポイント数）。一覧で 2 行ほどに収まる長さ
const PREVIEW_LENGTH = 90
// 長いコードで全文の空白をまとめ直さないよう、先頭のこの文字数だけを見る
const PREVIEW_SOURCE_LENGTH = 2000

/**
 * ノート一覧に出す文（preview_plain）。概要があれば概要から、なければコードの先頭から、
 * 改行や字下げを 1 つの空白にまとめて切り出す。空白だけの概要はないものとみなす
 */
export function previewText(code: string, summary?: string): string {
  const source = summary !== undefined && summary.trim() !== '' ? summary : code
  // 絵文字などのサロゲートペアを途中で切らないよう、コードポイント単位で数える
  const chars = Array.from(source.slice(0, PREVIEW_SOURCE_LENGTH).replace(/\s+/g, ' ').trim())
  return chars.length <= PREVIEW_LENGTH ? chars.join('') : `${chars.slice(0, PREVIEW_LENGTH).join('')}…`
}
