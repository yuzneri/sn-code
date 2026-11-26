// 言語の推定（detect.ts）が、コードから正しい言語の名前を返し、推定できないときは何も返さないことを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LanguageDescription } from '@codemirror/language'
import { detectLanguage, languageFromShebang } from './detect'
import { languageNames } from './languages'

describe('languageFromShebang', () => {
  it.each([
    ['#!/bin/bash\necho hi', 'Shell'],
    ['#!/bin/sh', 'Shell'],
    ['#!/usr/bin/env zsh', 'Shell'],
    ['#!/bin/dash', 'Shell'],
    ['#!/usr/bin/env python3\nprint(1)', 'Python'],
    ['#!/usr/bin/python3.12', 'Python'],
    ['#!/usr/bin/env -S node --no-warnings', 'JavaScript'],
    ['#!/usr/bin/env ruby', 'Ruby'],
    ['#!/usr/bin/perl -w', 'Perl'],
    ['#!/usr/bin/env Rscript', 'R'],
    ['#!/usr/bin/env pwsh', 'PowerShell'],
    ['#! /bin/bash', 'Shell'],
  ])('%j は %s', (text, language) => {
    expect(languageFromShebang(text)).toBe(language)
  })

  it('返す名前は、言語の選択の一覧にある名前', () => {
    for (const interpreter of ['bash', 'python', 'node', 'ruby', 'perl', 'Rscript', 'pwsh', 'tclsh', 'dash', 'ksh', 'php', 'lua']) {
      const language = languageFromShebang(`#!/usr/bin/env ${interpreter}`)
      expect(language && languageNames.includes(language)).toBe(true)
    }
  })

  it.each([
    ['シバンがない', 'echo hi'],
    ['1 行目でない', '\n#!/bin/bash'],
    ['知らないインタープリタ', '#!/usr/bin/env no-such-interpreter'],
    ['env だけ', '#!/usr/bin/env'],
  ])('%s なら推定しない', (_, text) => {
    expect(languageFromShebang(text)).toBeUndefined()
  })
})

/** 同じ形の JavaScript の関数を count 個つなげたコード（1 個 192 文字） */
const handlers = (count: number) =>
  Array.from(
    { length: count },
    (_, i) =>
      `export function handler${i}(req, res) {\n  const id = Number(req.params.id);\n  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id ${i}' });\n  return res.json({ id, ok: true });\n}\n`,
  ).join('')

/** 同じ形の Python の関数を count 個つなげたコード */
const pythonFunctions = (count: number) =>
  Array.from({ length: count }, (_, i) => `def total_${i}(items):\n    result = 0\n    for item in items:\n        result += item.price * item.count\n    return result\n\n`).join('')

describe('detectLanguage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['Python', 'def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n\nif __name__ == "__main__":\n    print(fib(10))'],
    ['JavaScript', "const items = document.querySelectorAll('.item');\nitems.forEach((el) => {\n  el.addEventListener('click', () => {\n    console.log(el.dataset.id);\n  });\n});"],
    ['TypeScript', 'interface User {\n  id: number;\n  name: string;\n}\n\nexport function greet(user: User): string {\n  return `Hello, ${user.name}`;\n}'],
    ['Go', 'package main\n\nimport "fmt"\n\nfunc main() {\n\tnums := []int{1, 2, 3}\n\tfor i, n := range nums {\n\t\tfmt.Println(i, n)\n\t}\n}'],
    ['Rust', 'fn main() {\n    let v: Vec<i32> = vec![1, 2, 3];\n    let total: i32 = v.iter().map(|x| x * 2).sum();\n    println!("{}", total);\n}'],
    ['Shell', 'cd ~/project\nexport NODE_ENV=production\nnpm ci && npm run build\nif [ -f dist/index.html ]; then echo "ok"; fi'],
    ['SQL', 'SELECT u.id, u.name, COUNT(o.id) AS orders\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE u.active = 1\nGROUP BY u.id, u.name\nORDER BY orders DESC;'],
    ['JSON', '{\n  "name": "sn-code",\n  "version": "0.1.0",\n  "private": true,\n  "scripts": { "test": "vitest run" },\n  "tags": ["a", "b"]\n}'],
    ['YAML', 'name: CI\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm test'],
    ['HTML', '<!DOCTYPE html>\n<html>\n  <head><title>Hi</title></head>\n  <body>\n    <div class="box"><p>Hello</p></div>\n  </body>\n</html>'],
    ['XML', '<?xml version="1.0" encoding="UTF-8"?>\n<project>\n  <groupId>net.example</groupId>\n  <artifactId>demo</artifactId>\n  <version>1.0</version>\n</project>'],
    ['CSS', '.container {\n  display: flex;\n  gap: 1rem;\n  padding: 0 16px;\n}\n\n.container > a:hover {\n  color: #333;\n}'],
    ['Shell', '#!/usr/bin/env bash\nset -eu\necho done'],
    // コードに特有の記号がなくても、文章でなければ推す
    ['Python', 'def greet(name):\n    print("Hello, " + name)\n\ngreet("world")'],
    ['XML', '<?xml version="1.0"?>\n<rss version="2.0">\n  <channel>\n    <title>Example</title>\n    <link>https://example.com/</link>\n  </channel>\n</rss>'],
    // 説明の文（docstring）を含むコード
    ['Python', 'def add(a, b):\n    """Add two numbers. Returns the sum."""\n    return a + b\n\nprint(add(1, 2))'],
  ])('%s のコードをその言語と推す', async (language, code) => {
    expect(await detectLanguage(code)).toBe(language)
  })

  it.each([
    // highlight.js の 1 位は Kotlin（パーサーで確かめられない）。エラーなく読める下位の JavaScript を選ぶ
    [
      'JavaScript',
      'class EventEmitter {\n  constructor() {\n    this.listeners = new Map();\n  }\n\n  on(name, fn) {\n    if (!this.listeners.has(name)) this.listeners.set(name, []);\n    this.listeners.get(name).push(fn);\n    return () => this.off(name, fn);\n  }\n\n  off(name, fn) {\n    const list = this.listeners.get(name) || [];\n    this.listeners.set(name, list.filter((f) => f !== fn));\n  }\n\n  emit(name, ...args) {\n    (this.listeners.get(name) || []).forEach((fn) => fn(...args));\n  }\n}\n',
    ],
    // highlight.js の 1 位は PHP（どんな文もエラーなく読む寛容なパーサー）。エラーなく読める下位の JavaScript を選ぶ
    ['JavaScript', handlers(15)],
  ])('1 位が確かめられない言語なら、パーサーで読める下位の候補（%s）を選ぶ', async (language, code) => {
    expect(await detectLanguage(code)).toBe(language)
  })

  it.each([
    ['JavaScript', handlers(40)],
    ['Python', pythonFunctions(60)],
  ])('先頭だけを見る長さを超える %s のコードも推す（切った所の閉じていない構文をエラーとしない）', async (language, code) => {
    expect(code.length).toBeGreaterThan(5000)
    expect(await detectLanguage(code)).toBe(language)
  })

  it('パーサーを読み込めなければ、推さずに失敗を伝える', async () => {
    vi.spyOn(LanguageDescription.prototype, 'load').mockRejectedValue(new Error('offline'))
    await expect(detectLanguage(handlers(3))).rejects.toThrow('offline')
  })

  // 間違えると保存されて同期されるので、推せないのはよいが、別の言語と推してはいけない
  it.each([
    ['Python', 'def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n'],
    ['Python', 'class Stack:\n    def __init__(self):\n        self.items = []\n\n    def push(self, item):\n        self.items.append(item)\n'],
    [
      'Java',
      'public class Greeter {\n    private final String name;\n\n    public Greeter(String name) {\n        this.name = name;\n    }\n\n    public String greet() {\n        return "Hello, " + name;\n    }\n}',
    ],
  ])('highlight.js が取り違える %s のコードを、別の言語と推さない', async (language, code) => {
    expect([language, undefined]).toContain(await detectLanguage(code))
  })

  it.each([
    ['英語の文', 'This is just an English sentence about my day at the park.'],
    ['日本語の文', '今日は公園に行きました。天気がよかったです。'],
    ['1 行のコマンド', 'git commit -m "fix"'],
    ['環境変数の設定', 'API_KEY=abc\nDEBUG=true'],
    ['空', ''],
    [
      '英語の段落',
      'Standard Notes is an end-to-end encrypted note-taking app. It focuses on privacy, longevity, and simplicity. Notes are encrypted on your device before they are sent to the server, so no one else can read them.',
    ],
    [
      '口語の英語の段落',
      `We're going to the store later (maybe around 5pm). She said "don't forget the milk" and I said: sure, no problem! Then we'll head home and cook dinner together, if it's not too late.`,
    ],
    ['同じ文の繰り返し', 'This is a sentence. '.repeat(30)],
    ['URL の一覧', 'https://developer.mozilla.org/en-US/docs/Web/CSS/grid\nhttps://news.ycombinator.com/item?id=1\nhttps://example.com/a_b#c'],
    [
      'URL を含む段落',
      'The release notes are on the website at https://example.com/docs/release-notes for everyone. Please read them before you upgrade. Older versions are no longer supported after this month.',
    ],
  ])('%s は推定しない', async (_, text) => {
    expect(await detectLanguage(text)).toBeUndefined()
  })
})
