import type { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'

/** 選べる言語の名前（@codemirror/language-data の name）。大文字と小文字を区別せずに名前順に並べる */
export const languageNames: readonly string[] = languages
  .map((description) => description.name)
  .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))

/**
 * 保存した名前の言語。保存するのは name なので、name だけで探す（別名で探すと、別名が同じ別の言語に化ける）。
 * 名前がない、または今の language-data にない名前なら undefined（ハイライトしない）
 */
export function findLanguage(name: string | undefined): LanguageDescription | undefined {
  return name === undefined ? undefined : languages.find((description) => description.name === name)
}

/** ノートごとのデータ（appData[editorIdentifier]）から、保存した言語の名前を読む。形が違えば undefined */
export function readLanguage(meta: unknown): string | undefined {
  if (typeof meta !== 'object' || meta === null) return undefined
  const { language } = meta as Record<string, unknown>
  return typeof language === 'string' ? language : undefined
}

/** 言語を書き換えたノートごとのデータ。ほかの値は残す。undefined（Plain text）なら言語の値を消す */
export function withLanguage(meta: unknown, language: string | undefined): Record<string, unknown> {
  const rest = typeof meta === 'object' && meta !== null ? { ...(meta as Record<string, unknown>) } : {}
  delete rest.language
  return language === undefined ? rest : { ...rest, language }
}
