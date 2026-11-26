// detect.ts から動的 import で読み込む（highlight.js は推定するときまで読み込まない）
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import markdown from 'highlight.js/lib/languages/markdown'
import php from 'highlight.js/lib/languages/php'
import python from 'highlight.js/lib/languages/python'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import shell from 'highlight.js/lib/languages/shell'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import type { LanguageFn } from 'highlight.js'

// 推定の候補にする言語（highlight.js の名前、文法、@codemirror/language-data での名前）。候補を増やすほど取り違えが増える
// （全 192 言語では、試したコードの半分ほどを珍しい言語と取り違えた）ので、よく使う言語だけに絞る。
// 確からしさが同じなら先の言語が選ばれるので、よく使う言語を先に置く（例: Python の短いコードは C++ と同点になる。
// JavaScript は TypeScript としても正しいので、JavaScript を先にする）
const CANDIDATES: readonly (readonly [string, LanguageFn, string])[] = [
  ['python', python, 'Python'],
  ['javascript', javascript, 'JavaScript'],
  ['typescript', typescript, 'TypeScript'],
  ['java', java, 'Java'],
  ['csharp', csharp, 'C#'],
  ['c', c, 'C'],
  ['cpp', cpp, 'C++'],
  ['go', go, 'Go'],
  ['rust', rust, 'Rust'],
  ['kotlin', kotlin, 'Kotlin'],
  ['php', php, 'PHP'],
  ['ruby', ruby, 'Ruby'],
  ['bash', bash, 'Shell'],
  ['shell', shell, 'Shell'],
  ['sql', sql, 'SQL'],
  ['json', json, 'JSON'],
  ['yaml', yaml, 'YAML'],
  // highlight.js は HTML も xml とする。HTML かどうかは htmlOrXml で分ける
  ['xml', xml, 'XML'],
  ['css', css, 'CSS'],
  ['markdown', markdown, 'Markdown'],
]
// これより低い確からしさ（relevance）の候補は採らない。1 文の文章やコードでないものは 2 以下だった
const MIN_RELEVANCE = 5
// 確からしさの高い順に、この数までの候補を返す
const MAX_CANDIDATES = 3
// コードに特有の記号。括弧・コロン・引用符は文章にも出るので数えない
const CODE_SYMBOLS = /[{}[\]<>=;$#|&*/\\_`]/g
// 文の区切り（文末の記号の後に空白と大文字、または句点）
const SENTENCE_BREAK = /[\p{Ll}\d)][.!?]['")]?\s+['"(]?\p{Lu}|。/u
const URL = /\bhttps?:\/\/\S+/g

for (const [name, language] of CANDIDATES) hljs.registerLanguage(name, language)

/**
 * highlight.js でコードの言語の候補（language-data の name）を、確からしい順に返す。文章らしいものや、
 * 確からしさが足りないものは候補にしない（空の配列）。highlight.js は似た言語をよく取り違えるので、
 * 呼び出し側（detect.ts）がパーサーで確かめて選ぶ
 */
export function guessLanguages(text: string): string[] {
  if (looksLikeProse(text)) return []
  // highlightAuto は 2 位までしか返さないので、各言語で測って並べる（highlightAuto が自動判定から外す C も候補になる）
  const ranked = CANDIDATES.map(([name, , language]) => ({ language, relevance: hljs.highlight(text, { language: name }).relevance }))
    // sort は安定なので、同点なら CANDIDATES の順（よく使う言語が先）になる
    .sort((a, b) => b.relevance - a.relevance)
    .filter(({ relevance }) => relevance >= MIN_RELEVANCE)
    .map(({ language }) => (language === 'XML' ? htmlOrXml(text) : language))
  return [...new Set(ranked)].slice(0, MAX_CANDIDATES)
}

/**
 * 文章らしいか。relevance は本文が長いほど積み上がるので、数文の段落でもしきい値を超えて SQL などと推される。
 * 記号の割合だけで分けると、記号の少ない短いコードまで落ちるので、文の区切りがあり、字下げした行がないことも条件にする
 * （コードの中の説明の文は、たいてい字下げした行にある）。URL だけの一覧も文章として扱う
 */
function looksLikeProse(text: string): boolean {
  // 文章に入った URL の / などは、コードの記号として数えない
  const visible = text.replace(URL, '').replace(/\s/g, '')
  if (visible === '') return true
  const symbolRatio = (visible.match(CODE_SYMBOLS)?.length ?? 0) / visible.length
  return symbolRatio < 0.01 && SENTENCE_BREAK.test(text) && !/^[ \t]+\S/m.test(text)
}

/** highlight.js が xml とした文が、HTML か XML か */
function htmlOrXml(text: string): string {
  if (/^\s*<\?xml\b/.test(text)) return 'XML'
  return /<!doctype html|<(?:html|head|body|div|span|p|a|ul|ol|li|table|form|input|button|img|script|style|link|meta)\b/i.test(text) ? 'HTML' : 'XML'
}
