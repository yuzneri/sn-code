import { element } from './dom'

/**
 * text をクリップボードに書き込み、書き込めたかを返す。navigator.clipboard は、SN の iframe に allow="clipboard-write" がないので、
 * Chromium 系（デスクトップ版の Electron を含む）では Permissions Policy に拒否される。そのため、非推奨だがその対象外の
 * execCommand('copy') で、一時的な欄の文字を選んで写す。
 * 一時的な欄に移ったフォーカスは、呼ぶ前の場所（エディタなど）に戻す
 */
export function copyText(text: string): boolean {
  const focused = document.activeElement
  const buffer = element('textarea', 'copy-buffer')
  buffer.value = text
  // iOS で、フォーカスしたときにキーボードを出さない
  buffer.readOnly = true
  document.body.append(buffer)
  try {
    buffer.select()
    // iOS は select() だけでは、読み取り専用の欄の文字を選ばない
    buffer.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } finally {
    buffer.remove()
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
  }
}
