// @vitest-environment jsdom
// クリップボードを読めるかの判定（canReadClipboard）が、環境ごとに貼り付けのボタンを出すかを正しく決めることを確かめる
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canReadClipboard } from './paste'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** navigator.clipboard を差し替える */
function stubClipboard(available: boolean) {
  vi.stubGlobal('navigator', { clipboard: available ? { readText: async () => '' } : undefined })
}

/** Chromium 系の document（featurePolicy で clipboard-read を allowed にする） */
const chromiumDocument = (allowed: boolean) =>
  Object.assign(Object.create(document) as Document, { featurePolicy: { allowsFeature: (feature: string) => feature === 'clipboard-read' && allowed } })

describe('canReadClipboard', () => {
  it('Permissions Policy で拒否されている Chromium 系（allow 属性のない iframe）では読めない', () => {
    stubClipboard(true)
    expect(canReadClipboard(chromiumDocument(false))).toBe(false)
  })

  it('Permissions Policy で許されている Chromium 系では読める', () => {
    stubClipboard(true)
    expect(canReadClipboard(chromiumDocument(true))).toBe(true)
  })

  it('featurePolicy のない Firefox・Safari では、読めるものとして扱う', () => {
    stubClipboard(true)
    expect(canReadClipboard(document)).toBe(true)
  })

  it('navigator.clipboard がなければ読めない', () => {
    stubClipboard(false)
    expect(canReadClipboard(document)).toBe(false)
  })
})
