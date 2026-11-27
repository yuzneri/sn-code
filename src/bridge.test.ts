import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoteUpdate } from './bridge'

interface FakeNote {
  text: string
  meta: unknown
  preview: string
}

// sn-extension-api の代役。本物と同じく、最後に届いたノートを 1 つ持ち、text / meta の setter はそのノートを丸ごとその場で送る。
// preview を一度も入れていなければ、送るときに本文の先頭から自前の一覧の文を作る（generateNotePreview）
const fake = vi.hoisted(() => ({
  listener: undefined as ((text: string, meta: unknown) => void) | undefined,
  locked: (): boolean => false,
  initializeOptions: undefined as unknown,
  note: { text: '', meta: undefined, preview: '' } as FakeNote,
  previewSet: false,
  sent: [] as FakeNote[],
  send() {
    if (!fake.previewSet) fake.note.preview = `${fake.note.text.slice(0, 50)}...`
    fake.sent.push(structuredClone(fake.note))
  },
}))

vi.mock('sn-extension-api', () => ({
  default: {
    initialize: (options: unknown) => {
      fake.initializeOptions = options
    },
    subscribe: (listener: (text: string, meta: unknown) => void) => {
      fake.listener = listener
    },
    get locked() {
      return fake.locked()
    },
    get text() {
      return fake.note.text
    },
    set text(value: string) {
      fake.note.text = value
      fake.send()
    },
    set preview(value: string) {
      fake.previewSet = true
      fake.note.preview = value
    },
    get meta() {
      return fake.note.meta
    },
    set meta(value: unknown) {
      fake.note.meta = value
      fake.send()
    },
  },
}))

const { connectNote } = await import('./bridge')

function connect() {
  const updates: NoteUpdate[] = []
  const bridge = connectNote((update) => updates.push(update))
  /** 親アプリからのふつうの通知（外部の変更・ロックの切り替えなど） */
  const receive = (text: string, meta?: unknown) => {
    fake.note = { text, meta: structuredClone(meta), preview: fake.note.preview }
    fake.listener?.(text, structuredClone(meta))
  }
  /** 同期完了の再送（isMetadataUpdate）。sn-extension-api は手元のノートを置き換えるが、購読者には知らせない */
  const echo = (text: string, meta?: unknown) => {
    fake.note = { text, meta: structuredClone(meta), preview: fake.note.preview }
  }
  const lastSent = () => fake.sent.at(-1)
  return { bridge, updates, receive, echo, lastSent }
}

describe('connectNote', () => {
  beforeEach(() => {
    fake.locked = () => false
    fake.note = { text: '', meta: undefined, preview: '' }
    fake.previewSet = false
    fake.sent = []
  })

  it('最初に届いた本文をエディタに渡す', () => {
    const { updates, receive } = connect()
    receive('# a')
    expect(updates).toEqual([{ text: '# a', language: undefined, locked: false }])
  })

  it('空のノートでも、最初の通知で本文を渡す（エディタは最初の通知の本文で作る）', () => {
    const { updates, receive } = connect()
    receive('')
    expect(updates).toEqual([{ text: '', language: undefined, locked: false }])
  })

  it('ノートに保存してある言語を渡す', () => {
    const { updates, receive } = connect()
    receive('x = 1', { language: 'Python' })
    expect(updates).toEqual([{ text: 'x = 1', language: 'Python', locked: false }])
  })

  it('ノートに保存してある概要を渡し、概要だけが変わった通知でも渡す', () => {
    const { updates, receive } = connect()
    receive('x = 1', { summary: 'one' })
    expect(updates.at(-1)).toEqual({ text: 'x = 1', summary: 'one', language: undefined, locked: false })
    receive('x = 1', { summary: 'uno' })
    expect(updates.at(-1)).toEqual({ summary: 'uno', language: undefined, locked: false })
  })

  it('言語だけが変わった通知（他端末で言語を変えた）では、本文を渡さずに言語を渡す', () => {
    const { updates, receive } = connect()
    receive('x = 1', { language: 'Python' })
    receive('x = 1', { language: 'Ruby' })
    expect(updates.at(-1)).toEqual({ language: 'Ruby', locked: false })
  })

  it('本文が変わらない通知（ロックの切り替え等）では本文を渡さない', () => {
    const { updates, receive } = connect()
    receive('# a')
    fake.locked = () => true
    receive('# a')
    expect(updates.at(-1)).toEqual({ language: undefined, locked: true })
  })

  it('自分が保存した本文と同じ通知では本文を渡さず、外部の変更は渡す', () => {
    const { bridge, updates, receive, lastSent } = connect()
    receive('# a')
    bridge.save('# ab')
    expect(lastSent()?.text).toBe('# ab')
    receive('# ab')
    expect(updates.at(-1)).toEqual({ language: undefined, locked: false })
    receive('# changed elsewhere')
    expect(updates.at(-1)).toEqual({ text: '# changed elsewhere', language: undefined, locked: false })
  })

  it('今の言語は、届いた言語か、その後に自分が保存した言語', () => {
    const { bridge, receive } = connect()
    receive('x = 1')
    expect(bridge.data.language).toBeUndefined()
    bridge.saveData({ language: 'Python' })
    expect(bridge.data.language).toBe('Python')
    receive('x = 1', { language: 'Ruby' })
    expect(bridge.data.language).toBe('Ruby')
  })

  it('今のロックの状態は、最後に届いた通知での状態', () => {
    const { bridge, receive } = connect()
    receive('# a')
    expect(bridge.locked).toBe(false)
    fake.locked = () => true
    receive('# a')
    expect(bridge.locked).toBe(true)
  })

  it('同期完了の再送で手元のノートがロックなしに戻っても、ロック中とみなす', () => {
    const { bridge, receive, echo } = connect()
    fake.locked = () => true
    receive('# a')
    fake.locked = () => false
    echo('# a')
    expect(bridge.locked).toBe(true)
  })

  it('appData にロックのドメインがない（getter が TypeError を投げる）ノートはロックなしとみなす', () => {
    fake.locked = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'locked')")
    }
    const { updates, receive } = connect()
    receive('# a')
    expect(updates).toEqual([{ text: '# a', language: undefined, locked: false }])
  })

  it('TypeError 以外の例外は握りつぶさない', () => {
    fake.locked = () => {
      throw new Error('unexpected')
    }
    const { receive } = connect()
    expect(() => receive('# a')).toThrow('unexpected')
  })

  it('保存を遅らせない（待っている間に届いた外部変更を、古い本文の保存で上書きしないため）', () => {
    connect()
    expect(fake.initializeOptions).toEqual({ debounceSave: 0 })
  })

  describe('保存', () => {
    it('本文の保存は、本文と一覧の文（previewText の形）を送る', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a')
      bridge.save('def a():\n    pass')
      expect(lastSent()).toMatchObject({ text: 'def a():\n    pass', preview: 'def a(): pass' })
    })

    it('言語の保存は、ノートごとのデータのほかの値を残して language だけを書き換え、本文は変えない', () => {
      const { bridge, receive, lastSent } = connect()
      receive('x', { language: 'Go', other: 1 })
      bridge.saveData({ language: 'Rust' })
      expect(lastSent()).toMatchObject({ text: 'x', meta: { language: 'Rust', other: 1 } })
      bridge.saveData({ language: undefined })
      expect(lastSent()?.meta).toEqual({ other: 1 })
    })

    it('開いてすぐ言語だけを変えても、一覧の文は previewText の形で送る（sn-extension-api の既定の形にしない）', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a\n  b')
      bridge.saveData({ language: 'Go' })
      expect(lastSent()?.preview).toBe('a b')
    })

    it('再送で手元のノートが古い本文に戻っていても、言語の保存は最新の本文を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('a')
      bridge.save('ab')
      echo('a')
      bridge.saveData({ language: 'Python' })
      expect(lastSent()).toMatchObject({ text: 'ab', meta: { language: 'Python' }, preview: 'ab' })
    })

    it('再送で手元のノートが古い言語に戻っていても、本文の保存は最新の言語を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('a', { language: 'Go' })
      bridge.saveData({ language: 'Rust' })
      echo('a', { language: 'Go' })
      bridge.save('ab')
      expect(lastSent()).toMatchObject({ text: 'ab', meta: { language: 'Rust' } })
    })

    it('再送で手元のノートが古い本文になった後、本文をその古い本文と同じに戻しても、保存を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('a')
      bridge.save('ab')
      echo('a')
      bridge.save('a')
      expect(lastSent()?.text).toBe('a')
    })

    it('再送で手元のノートが古い言語になった後、言語をその古い言語に戻しても、保存を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('a', { language: 'Go' })
      bridge.saveData({ language: 'Rust' })
      echo('a', { language: 'Go' })
      bridge.saveData({ language: 'Go' })
      expect(lastSent()?.meta).toEqual({ language: 'Go' })
      expect(fake.sent).toHaveLength(2)
    })

    it('ずれていなければ、1 回の保存で 1 回だけ送る', () => {
      const { bridge, receive } = connect()
      receive('a', { language: 'Go' })
      bridge.save('ab')
      bridge.saveData({ language: 'Rust' })
      expect(fake.sent).toHaveLength(2)
    })

    it('読めない形の値（ほかの版が書いたものなど）は、ほかの値を保存しても残す', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a', { language: 1 })
      bridge.saveData({ summary: 'note' })
      expect(lastSent()?.meta).toEqual({ language: 1, summary: 'note' })
    })

    it('ほかの端末で入れた、知らない名前の言語を、本文の保存で書き換えない', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a', { language: 'Some future language' })
      bridge.save('ab')
      expect(lastSent()?.meta).toEqual({ language: 'Some future language' })
    })

    it('概要の保存は、ほかの値を残して summary を書き、一覧の文を概要から作る。本文は変えない', () => {
      const { bridge, receive, lastSent } = connect()
      receive('def fib(n):\n    pass', { language: 'Python', other: 1 })
      bridge.saveData({ summary: 'Fibonacci' })
      expect(lastSent()).toMatchObject({ text: 'def fib(n):\n    pass', meta: { language: 'Python', summary: 'Fibonacci', other: 1 }, preview: 'Fibonacci' })
    })

    it('概要があれば、本文や言語を保存しても一覧の文は概要のまま', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a', { summary: 'note' })
      bridge.save('ab')
      expect(lastSent()).toMatchObject({ text: 'ab', meta: { summary: 'note' }, preview: 'note' })
      bridge.saveData({ language: 'Go' })
      expect(lastSent()).toMatchObject({ meta: { summary: 'note', language: 'Go' }, preview: 'note' })
    })

    it('概要を消すと、一覧の文をコードの先頭に戻す', () => {
      const { bridge, receive, lastSent } = connect()
      receive('def a():\n    pass', { summary: 'old', language: 'Python' })
      bridge.saveData({ summary: undefined })
      expect(lastSent()?.meta).toEqual({ language: 'Python' })
      expect(lastSent()?.preview).toBe('def a(): pass')
    })

    it('再送で手元のノートが古い概要に戻っていても、本文の保存は最新の概要を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('a', { summary: 'old' })
      bridge.saveData({ summary: 'new' })
      echo('a', { summary: 'old' })
      bridge.save('ab')
      expect(lastSent()).toMatchObject({ text: 'ab', meta: { summary: 'new' }, preview: 'new' })
    })

    it('ほかの端末から届いた言語の変更は、その後の本文の保存でも残す', () => {
      const { bridge, receive, lastSent } = connect()
      receive('a', { language: 'Go' })
      receive('a', { language: 'Rust' })
      bridge.save('ab')
      expect(lastSent()?.meta).toEqual({ language: 'Rust' })
    })
  })
})
