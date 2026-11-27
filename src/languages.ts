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
