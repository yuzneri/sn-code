// Standard Notes 親アプリの代役。packages/snjs/lib/Services/ComponentManager/ComponentViewer.ts のメッセージ形式を模している。
// プラグイン単体を SN なしで動かし、読み込み・保存・同期エコー・ロック・テーマ・ノートごとの言語の往復を確かめるための開発専用ページ。

interface ComponentMessage {
  action: string
  data: Record<string, unknown>
  messageId?: string
  sessionKey?: string
  componentData?: Record<string, unknown>
  original?: ComponentMessage
}

interface NoteContent {
  title: string
  text: string
  preview_plain?: string
  references: unknown[]
  appData: Record<string, Record<string, unknown>>
  [key: string]: unknown
}

interface HarnessState {
  note: NoteContent
}

const STORAGE_KEY = 'sn-code-harness'
const NOTE_UUID = '00000000-0000-4000-8000-000000000001'
const COMPONENT_UUID = '00000000-0000-4000-8000-000000000002'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const frame = $<HTMLIFrameElement>('frame')
const environmentSelect = $<HTMLSelectElement>('environment')
const themeSelect = $<HTMLSelectElement>('theme')
const lockedCheckbox = $<HTMLInputElement>('locked')
const echoCheckbox = $<HTMLInputElement>('echo')
const savedView = $<HTMLTextAreaElement>('saved')
const externalInput = $<HTMLTextAreaElement>('external')
const savedLanguageView = $<HTMLInputElement>('savedLanguage')
const logView = $<HTMLPreElement>('log')

// ?src=<URL> で、ビルド済みのプラグイン（vite preview や公開先）を読み込める
const srcOverride = new URLSearchParams(location.search).get('src')
if (srcOverride) frame.setAttribute('src', srcOverride)

let state = loadState()
let sessionKey = ''
let streamMessage: ComponentMessage | undefined

function initialState(): HarnessState {
  return {
    note: {
      title: 'Harness note',
      text: 'function hello(name) {\n  return `Hello, ${name}!`\n}\n',
      references: [],
      appData: { 'org.standardnotes.sn': {}, 'dev.harness.sn-code': { language: 'JavaScript' } },
      editorIdentifier: 'dev.harness.sn-code',
    },
  }
}

function loadState(): HarnessState {
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw ? (JSON.parse(raw) as HarnessState) : initialState()
}

function persist(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  savedView.value = state.note.text
  savedLanguageView.value = JSON.stringify(state.note.appData[state.note.editorIdentifier as string] ?? null)
  lockedCheckbox.checked = state.note.appData['org.standardnotes.sn']?.locked === true
}

function log(direction: '→' | '←', message: ComponentMessage): void {
  const summary = JSON.stringify(message.data).slice(0, 160)
  logView.textContent = `${direction} ${message.action} ${summary}\n` + (logView.textContent ?? '')
}

function post(message: ComponentMessage): void {
  log('→', message)
  // SN はモバイルのときだけ JSON 文字列で送る（ComponentViewer.sendMessage）
  frame.contentWindow?.postMessage(environmentSelect.value === 'mobile' ? JSON.stringify(message) : message, '*')
}

function themeUrls(): string[] {
  return themeSelect.value === 'dark' ? [new URL('./dark-theme.css', location.href).href] : []
}

function streamNote(content: NoteContent, isMetadataUpdate: boolean): void {
  if (!streamMessage) return
  const item = {
    uuid: NOTE_UUID,
    content_type: 'Note',
    created_at: '2026-10-21T00:00:00.000Z',
    updated_at: new Date().toISOString(),
    isMetadataUpdate,
    content: { ...structuredClone(content), spellcheck: true },
    clientData: {},
  }
  post({ action: 'reply', data: { item }, original: streamMessage })
}

function handleMessage(message: ComponentMessage): void {
  switch (message.action) {
    case 'stream-context-item':
      streamMessage = message
      streamNote(state.note, false)
      break
    case 'save-items': {
      const [item] = message.data.items as { content: NoteContent }[]
      state.note = item.content
      persist()
      post({ action: 'reply', data: {}, original: message })
      if (echoCheckbox.checked) {
        // 同期完了（RemoteSaved）の再送を模す。中身は保存した時点の本文で、その後さらに入力していれば古い本文になる。
        // isMetadataUpdate: true なので sn-extension-api は購読者に知らせず、エディタが古い本文に戻らないことを確かめられる。
        // sn-extension-api の手元のノートはこの古い中身に置き換わるので、その後の保存で古い値が混じらないことも確かめられる
        const snapshot = structuredClone(item.content)
        setTimeout(() => streamNote(snapshot, true), 1000)
      }
      break
    }
  }
}

window.addEventListener('message', (event) => {
  if (event.source !== frame.contentWindow) return
  const message = (typeof event.data === 'string' ? JSON.parse(event.data) : event.data) as ComponentMessage
  if (message.sessionKey !== sessionKey) return
  log('←', message)
  handleMessage(message)
})

frame.addEventListener('load', () => {
  sessionKey = crypto.randomUUID()
  streamMessage = undefined
  post({
    action: 'component-registered',
    sessionKey,
    // プラグインは全体設定を使わないので、いつも空を渡す
    componentData: {},
    data: { uuid: COMPONENT_UUID, environment: environmentSelect.value, platform: 'linux', activeThemeUrls: themeUrls() },
  })
  post({ action: 'themes', data: { themes: themeUrls() } })
})

// sandbox の iframe は別 origin 扱いで contentWindow.location に触れないので、src の再代入で読み直す
const reloadFrame = () => frame.setAttribute('src', frame.getAttribute('src') ?? '/')

environmentSelect.addEventListener('change', reloadFrame)
themeSelect.addEventListener('change', () => post({ action: 'themes', data: { themes: themeUrls() } }))
lockedCheckbox.addEventListener('change', () => {
  state.note.appData['org.standardnotes.sn'] = { ...state.note.appData['org.standardnotes.sn'], locked: lockedCheckbox.checked }
  persist()
  streamNote(state.note, false)
})
$<HTMLButtonElement>('push').addEventListener('click', () => {
  state.note.text = externalInput.value
  persist()
  streamNote(state.note, false)
})
$<HTMLButtonElement>('pushLanguage').addEventListener('click', () => {
  const language = $<HTMLInputElement>('externalLanguage').value
  const domain = state.note.editorIdentifier as string
  const { language: _, ...rest } = state.note.appData[domain] ?? {}
  state.note.appData[domain] = language ? { ...rest, language } : rest
  persist()
  streamNote(state.note, false)
})
$<HTMLButtonElement>('reset').addEventListener('click', () => {
  state = initialState()
  persist()
  reloadFrame()
})

persist()
