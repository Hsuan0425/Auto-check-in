/**
 * 有新版時自動換新
 * 瀏覽器會先開啟手機裡存的舊版，再於背景下載新版；沒有這段的話，要到下次重開才會換成新版。
 */
export function setupAutoUpdate({ onNotice }) {
  const sw = navigator.serviceWorker
  if (!sw) return
  const hadVersion = !!sw.controller // 第一次造訪不算更新
  const openedAt = Date.now()
  let handled = false

  sw.addEventListener('controllerchange', () => {
    if (!hadVersion || handled) return
    handled = true
    // 手機端資料都已存檔，可直接換新；後台可能正在填表或匯入，剛開啟時才自動換，否則只提醒
    const isPhone = window.location.pathname.startsWith('/app')
    if (isPhone || Date.now() - openedAt < 10000) window.location.reload()
    else onNotice()
  })

  // 手機常把網頁留在背景好幾天，切回來時主動檢查
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    sw.getRegistration().then(r => r?.update()).catch(() => {})
  })
}
