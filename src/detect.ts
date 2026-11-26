import { LanguageDescription, LRLanguage } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { findLanguage } from './languages'

// 同期の推定とパースが画面を止めないよう、先頭だけを見る（highlight.js は 10,000 文字で 150 ms ほどかかった）
const MAX_LENGTH = 3_000
// ほとんどどんな文でもエラーなしにパースするパーサーの言語。エラーがないことは、その言語である裏付けにならない
const LENIENT = new Set(['SQL', 'YAML', 'HTML', 'XML', 'PHP'])

/**
 * コードの言語の名前（language-data の name）を推す。シバンがあればそれで決める。なければ highlight.js の候補を、
 * CodeMirror のパーサーでエラーなく読めるかで確かめる（highlight.js だけでは、Java を C#、短い Python を C++ と
 * 取り違えるなど、間違いが多かった）。確かでなければ undefined。間違えると保存されて同期されるので、迷ったら推さない
 */
export async function detectLanguage(text: string): Promise<string | undefined> {
  const fromShebang = languageFromShebang(text)
  if (fromShebang !== undefined) return fromShebang
  const sample = text.slice(0, MAX_LENGTH)
  const truncated = sample.length < text.length
  const { guessLanguages } = await import('./guess')
  const [top, ...others] = guessLanguages(sample)
  if (top === undefined) return undefined
  const topErrors = await countParseErrors(top, sample, truncated)
  if (topErrors === 0 && !LENIENT.has(top)) return top
  // 1 位がエラーを出す、パーサーで確かめられない言語（Shell・Ruby・Kotlin・C# など）、または寛容なパーサーの言語なら、
  // エラーなく読める下位の候補を選ぶ。寛容なパーサーの候補は、エラーがなくても選ばない
  for (const language of others) {
    if (!LENIENT.has(language) && (await countParseErrors(language, sample, truncated)) === 0) return language
  }
  // 確かめられない 1 位と、エラーなく読めた寛容な 1 位は、ほかに読める候補がなければそのまま採る。エラーを出した 1 位は採らない
  return topErrors === undefined || topErrors === 0 ? top : undefined
}

/**
 * language のパーサー（Lezer）で text を読んだときのエラーの数。Lezer のパーサーがない言語なら undefined。
 * truncated（長いコードの先頭だけを切り出した）なら、切ったために閉じていない構文が末尾に出すエラーは数えない
 */
async function countParseErrors(language: string, text: string, truncated: boolean): Promise<number | undefined> {
  const description = findLanguage(language)
  if (!description) return undefined
  const { language: parserLanguage } = await description.load()
  if (!(parserLanguage instanceof LRLanguage)) return undefined
  let errors = 0
  parserLanguage.parser.parse(text).iterate({
    enter: (node) => {
      if (node.type.isError && !(truncated && node.from === text.length)) errors++
    },
  })
  return errors
}

// language-data の別名にない、シバンでよく使うインタープリタ
const INTERPRETERS: Record<string, string> = { dash: 'Shell', ksh: 'Shell', pwsh: 'PowerShell', tclsh: 'Tcl' }

/**
 * 1 行目のシバン（#!/bin/bash、#!/usr/bin/env python3 など）から言語の名前を返す。
 * シバンがない、または知らないインタープリタなら undefined
 */
export function languageFromShebang(text: string): string | undefined {
  const shebang = /^#!\s*(\S+)(.*)/.exec(text)
  if (!shebang) return undefined
  const [, path, rest] = shebang
  // env を使うときはその後の語がインタープリタ（-S などのオプションは飛ばす）
  const command = basename(path) === 'env' ? rest.trim().split(/\s+/).find((word) => !word.startsWith('-')) : path
  if (!command) return undefined
  // python3、python3.12、perl5 のような版の付いた名前は、版を除いて探す
  const interpreter = basename(command).replace(/[\d.]+$/, '')
  return INTERPRETERS[interpreter] ?? LanguageDescription.matchLanguageName(languages, interpreter, false)?.name
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}
