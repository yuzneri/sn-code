/** ノートごとのデータ（appData[editorIdentifier]）に入れる値の名前。language は言語の名前（languages.ts）、summary は概要 */
export type NoteDataKey = 'language' | 'summary'

/** ノートごとのデータから、key の文字列の値を読む。形が違えば undefined */
export function readNoteData(data: unknown, key: NoteDataKey): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined
  const value = (data as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : undefined
}

/** key の値を書き換えたノートごとのデータ。ほかの値は残し、元のデータは変えない。value が undefined なら key の値を消す */
export function withNoteData(data: unknown, key: NoteDataKey, value: string | undefined): Record<string, unknown> {
  const rest = typeof data === 'object' && data !== null ? { ...(data as Record<string, unknown>) } : {}
  delete rest[key]
  return value === undefined ? rest : { ...rest, [key]: value }
}
