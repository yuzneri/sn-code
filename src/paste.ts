type PolicyDocument = Document & { featurePolicy?: { allowsFeature(feature: string): boolean } }

/**
 * この環境でクリップボードを読めそうかを返す。SN の iframe には allow="clipboard-read" がないので、Chromium 系
 * （Web の Chrome / Edge、デスクトップ版の Electron、Android 版の WebView）では Permissions Policy に拒否される。
 * Firefox と Safari には拒否する規則がなく、読むたびに確認が出る
 */
export function canReadClipboard(doc: PolicyDocument = document): boolean {
  if (typeof navigator.clipboard?.readText !== 'function') return false
  // 非標準で非推奨の featurePolicy で、Permissions Policy を直接見る。標準の Permissions API（clipboard-read の query）は、
  // ユーザーが SN のページに読み取りを許していると、policy で拒否される iframe でも granted を返す。Electron は既定で全部許す。
  // featurePolicy があるのは Chromium 系だけで、ない Firefox と Safari は policy で拒否しないので、読めるものとして扱う
  return doc.featurePolicy?.allowsFeature('clipboard-read') ?? true
}
