import { readIndent, type Indent } from './indent'

/** ノートごとのデータ（appData[editorIdentifier]）に置く、このプラグインの値。どれも、ないときは未設定 */
export interface NoteData {
  /** 言語の名前（languages.ts） */
  language?: string
  /** 概要（ノート一覧に出す文） */
  summary?: string
  /** 字下げの設定。未設定なら本文から推す（保存はしない） */
  indent?: Indent
  /** 長い行を折り返すか。未設定なら折り返さない */
  wrap?: boolean
}

type NoteDataKey = keyof NoteData

// 値ごとの読み方。形が違う値（ほかの版が書いたものなど）は undefined（未設定）とみなす
const readers: { [K in NoteDataKey]-?: (value: unknown) => NoteData[K] } = {
  language: readString,
  summary: readString,
  indent: readIndent,
  wrap: readBoolean,
}

const noteDataKeys = Object.keys(readers) as NoteDataKey[]

/** ノートごとのデータから、このプラグインの値を読む */
export function readNoteData(data: unknown): NoteData {
  const record = asRecord(data)
  const values: Record<string, unknown> = {}
  for (const key of noteDataKeys) {
    const value = readers[key](record[key])
    if (value !== undefined) values[key] = value
  }
  return values as NoteData
}

/** changes にある名前の値を書き換えたノートごとのデータ。値が undefined の名前は消す。ほかの値は残し、元のデータは変えない */
export function withNoteData(data: unknown, changes: NoteData): Record<string, unknown> {
  const result = { ...asRecord(data) }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete result[key]
    else result[key] = value
  }
  return result
}

/** next のうち、current と値が違うものだけ（消えた値は undefined として含める）。違いがなければ undefined */
export function changedNoteData(current: NoteData, next: NoteData): NoteData | undefined {
  const changed = noteDataKeys.filter((key) => toJson(current[key]) !== toJson(next[key]))
  return changed.length === 0 ? undefined : (Object.fromEntries(changed.map((key) => [key, next[key]])) as NoteData)
}

/** 比べるための JSON の文字列。値は JSON に入る形（文字列・真偽値・入れ子のないオブジェクト）で、オブジェクトはキーの順をそろえる */
function toJson(value: unknown): string | undefined {
  return typeof value === 'object' && value !== null ? JSON.stringify(value, Object.keys(value).sort()) : JSON.stringify(value)
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function readBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asRecord(data: unknown): Record<string, unknown> {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {}
}
