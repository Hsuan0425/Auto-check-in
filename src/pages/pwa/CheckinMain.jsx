import { useState, useEffect, useRef } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import {
  QrCode, Search, Edit3, Wifi, WifiOff, BarChart2, CheckCircle,
  XCircle, AlertCircle, Crown, RefreshCw, Home, Zap, X
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { verifyQRToken } from '../../lib/qrcode'
import { addPendingCheckin, getCachedRegistrantByToken, getCachedRegistrantsByNumber, getPendingCount, cacheRegistrants } from '../../lib/indexeddb'
import { usePwaSession } from '../../hooks/usePwaSession'
import { saveCheckin } from '../../lib/checkin'
import { rosterFilter, isInRoster, numberFilter } from '../../lib/roster'
import { PERSON_SELECT, displayLines } from '../../lib/display'
import { useDisplayFields } from '../../hooks/useDisplayFields'
import toast from 'react-hot-toast'
import QrScanner from './QrScanner'

const MODE_HOME = 'home'
const MODE_QR = 'qr'
const MODE_FAST = 'fast'
const MODE_MANUAL = 'manual'

export default function CheckinMain() {
  const { session } = usePwaSession()
  const navigate = useNavigate()
  const displayFields = useDisplayFields(session)
  const { canSwitch, openSwitcher } = useOutletContext()
  const [mode, setMode] = useState(MODE_HOME)
  const [manualSerial, setManualSerial] = useState('')
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [pendingCount, setPendingCount] = useState(0)
  const [liveStats, setLiveStats] = useState({ total: 0, checkins: 0, vipNotYet: 0 })
  const [processing, setProcessing] = useState(false)
  const [scanResult, setScanResult] = useState(null)
  const [nameSearch, setNameSearch] = useState('')
  const [nameResults, setNameResults] = useState([])
  const [nameSearching, setNameSearching] = useState(false)
  const manualInputRef = useRef()
  const resultTimerRef = useRef()
  // 鏡頭的回呼函式只會拿到啟動當下的 state，所以鎖定與模式要用 ref
  const lockRef = useRef(false)
  const shownAtRef = useRef(0)
  const modeRef = useRef(mode)
  modeRef.current = mode

  useEffect(() => {
    const onOnline = () => { setIsOnline(true); syncPending() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    updatePendingCount()
    fetchLiveStats()
    if (isOnline) preloadRegistrants()
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (resultTimerRef.current) clearTimeout(resultTimerRef.current)
    }
  }, [])

  async function updatePendingCount() {
    const count = await getPendingCount()
    setPendingCount(count)
  }

  async function preloadRegistrants() {
    try {
      const { data } = await supabase
        .from('registrants')
        .select(PERSON_SELECT + ', qr_token')
        .eq('event_id', session.eventId)
        .or(rosterFilter(session.sessionId))
      if (data) await cacheRegistrants(session.sessionId, data)
    } catch {}
  }

  async function fetchLiveStats() {
    try {
      const [totalRes, checkinRes, vipRes] = await Promise.all([
        supabase.from('registrants').select('id', { count: 'exact', head: true }).eq('event_id', session.eventId).or(rosterFilter(session.sessionId)),
        supabase.from('checkins').select('id', { count: 'exact', head: true })
          .eq('session_id', session.sessionId)
          .eq('is_cancelled', false),
        supabase
          .from('registrants')
          .select('id, checkins(id, session_id, is_cancelled)')
          .eq('event_id', session.eventId)
          .or(rosterFilter(session.sessionId))
          .eq('is_vip', true),
      ])
      const vipNotYet = (vipRes.data || []).filter(v => !v.checkins?.some(c => !c.is_cancelled && c.session_id === session.sessionId)).length
      setLiveStats({
        total: totalRes.count || 0,
        checkins: checkinRes.count || 0,
        vipNotYet,
      })
    } catch {}
  }

  function lock() {
    if (lockRef.current) return false
    lockRef.current = true
    setProcessing(true)
    return true
  }

  function unlock() {
    lockRef.current = false
    setProcessing(false)
  }

  // 快速報到：2 秒後自動消失，期間可直接掃下一位。其他模式：停留到點一下畫面
  function showResult(result) {
    const auto = modeRef.current === MODE_FAST
    clearTimeout(resultTimerRef.current)
    shownAtRef.current = Date.now()
    setScanResult({ ...result, auto })
    if (auto) {
      unlock()
      resultTimerRef.current = setTimeout(() => setScanResult(null), 2000)
    }
  }

  function closeResult() {
    // 連點兩下「確認報到」時，第二下不能把剛出現的結果關掉
    if (Date.now() - shownAtRef.current < 400) return
    clearTimeout(resultTimerRef.current)
    setScanResult(null)
    unlock()
  }

  // 呼叫前必須先 lock()
  async function performCheckin(person) {
    try {
      const checkinData = {
        session_id: session.sessionId,
        registrant_id: person.id,
        checked_at: new Date().toISOString(),
        operator_name: session.operatorName,
        device_id: session.deviceId,
        is_cancelled: false,
      }

      // 直接讀 navigator.onLine：鏡頭開著時斷網，isOnline 會是舊值
      let offline = !navigator.onLine
      if (!offline) {
        try {
          if (await saveCheckin(supabase, checkinData) === 'duplicate') {
            showResult({ success: false, duplicate: true, person })
            return
          }
        } catch (error) {
          if (error.code) throw error
          offline = true // 沒有錯誤代碼 = 連不上伺服器，先存在手機
        }
      }
      if (offline) {
        await addPendingCheckin(checkinData)
        await updatePendingCount()
      }

      showResult({ success: true, person, offline })
      fetchLiveStats()
    } catch (err) {
      toast.error('報到失敗：' + (err.message || '請重試'))
      unlock()
    }
  }

  function handleQRScan(rawToken) {
    if (!lock()) return false
    checkinByToken(rawToken).catch(err => {
      toast.error('報到失敗：' + (err.message || '請重試'))
      unlock()
    })
  }

  async function checkinByToken(rawToken) {
    const registrantId = await verifyQRToken(rawToken)
    if (!registrantId) {
      toast.error('無效的 QR Code')
      unlock()
      return
    }
    let registrant = null
    let offline = !navigator.onLine
    if (!offline) {
      const { data, error } = await supabase
        .from('registrants')
        .select(PERSON_SELECT)
        .eq('qr_token', rawToken)
        .maybeSingle()
      if (error) offline = true
      registrant = data
    }
    if (offline) {
      // 快取的 session_id 是「下載名單時登入的場次」
      const cached = await getCachedRegistrantByToken(rawToken)
      registrant = cached?.session_id === session.sessionId ? cached : null
      if (!registrant) {
        toast.error('離線名單中找不到此人，可能不屬於本場次')
        unlock()
        return
      }
    } else if (!registrant) {
      toast.error('找不到此報名者')
      unlock()
      return
    } else if (!isInRoster(registrant, session)) {
      await showWrongRoster(registrant)
      return
    }
    await performCheckin(registrant)
  }

  async function showWrongRoster(registrant) {
    let message = '不在本場次名單'
    if (registrant.event_id !== session.eventId) {
      message = '這是其他活動的 QR Code'
    } else {
      const { data } = await supabase.from('sessions').select('name').eq('id', registrant.session_id).maybeSingle()
      if (data?.name) message = `屬於「${data.name}」，不是本場次`
    }
    showResult({ success: false, person: registrant, message })
  }

  async function handleNameSearch(keyword) {
    setNameSearch(keyword)
    if (!keyword.trim()) { setNameResults([]); return }
    setNameSearching(true)
    try {
      const { data } = await supabase
        .from('registrants')
        .select(PERSON_SELECT)
        .eq('event_id', session.eventId)
        .or(rosterFilter(session.sessionId))
        .ilike('name', '%' + keyword + '%')
        .limit(8)
      setNameResults(data || [])
    } catch {}
    setNameSearching(false)
  }

  async function handleNameCheckin(registrant) {
    if (!lock()) return
    setNameSearch('')
    setNameResults([])
    await performCheckin(registrant)
  }

  async function handleManualCheckin(e) {
    e.preventDefault()
    const serial = manualSerial.trim()
    if (!serial || !lock()) return
    try {
      let found = []
      let offline = !navigator.onLine
      if (!offline) {
        const { data, error } = await supabase
          .from('registrants')
          .select(PERSON_SELECT)
          .eq('event_id', session.eventId)
          .or(rosterFilter(session.sessionId))
          .or(numberFilter(serial))
        if (error) offline = true
        found = data || []
      }
      if (offline) {
        found = await getCachedRegistrantsByNumber(session.sessionId, serial)
      }
      if (found.length > 1) {
        toast.error(`編號 ${serial} 有 ${found.length} 位，請改用姓名搜尋`)
        unlock()
        return
      }
      const registrant = found[0]
      if (!registrant) {
        toast.error(`找不到編號 ${serial} 的報名者`)
        unlock()
        return
      }
      setManualSerial('')
      await performCheckin(registrant)
    } catch (err) {
      toast.error('查詢失敗：' + err.message)
      unlock()
    }
  }

  async function syncPending() {
    const { getPendingCheckins, markCheckinSynced } = await import('../../lib/indexeddb')
    const pending = await getPendingCheckins()
    if (pending.length === 0) return
    let synced = 0
    for (const item of pending) {
      try {
        await saveCheckin(supabase, {
          session_id: item.session_id,
          registrant_id: item.registrant_id,
          checked_at: item.checked_at,
          operator_name: item.operator_name,
          device_id: item.device_id,
          is_cancelled: item.is_cancelled,
        }, { fromOffline: true })
        await markCheckinSynced(item.localId)
        synced++
      } catch {}
    }
    if (synced > 0) {
      toast.success(`已同步 ${synced} 筆離線報到記錄`)
      updatePendingCount()
      fetchLiveStats()
    }
  }

  const tabs = [
    { id: MODE_HOME, icon: Home, label: '現場首頁' },
    { id: MODE_QR, icon: QrCode, label: '一般報到' },
    { id: MODE_FAST, icon: Zap, label: '快速報到' },
    { id: MODE_MANUAL, icon: Edit3, label: '手動報到' },
  ]
  const checkinRate = liveStats.total > 0 ? Math.round(liveStats.checkins / liveStats.total * 100) : 0
  const notYet = Math.max(liveStats.total - liveStats.checkins, 0)

  function ProgressStrip() {
    return (
      <div className="mt-4 rounded-lg bg-white border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-xs text-gray-500">現場進度</p>
            <p className="text-3xl font-bold text-primary-700">
              {liveStats.checkins}
              <span className="text-gray-400 text-2xl"> / {liveStats.total}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-gray-900">{checkinRate}%</p>
            <p className="text-xs text-gray-500">未到 {notYet} 人</p>
          </div>
        </div>
        <div className="h-2 bg-gray-100">
          <div className="h-full bg-primary-600 transition-all" style={{ width: `${checkinRate}%` }} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-56px)]">
      <div className={`flex items-center justify-between px-4 py-2 text-xs ${
        isOnline ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'
      }`}>
        <span className="flex items-center gap-1.5">
          {isOnline ? <Wifi size={13}/> : <WifiOff size={13}/>}
          {isOnline ? '線上' : '離線模式'}
          {pendingCount > 0 && `（${pendingCount} 筆待同步）`}
        </span>
        <div className="flex gap-3">
          {pendingCount > 0 && isOnline && (
            <button onClick={syncPending} className="underline">立即同步</button>
          )}
          <button onClick={fetchLiveStats} className="flex items-center gap-1">
            <RefreshCw size={13}/> 更新
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 border-b border-gray-200 bg-white">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`flex flex-col items-center py-3 text-[11px] font-medium transition-colors border-b-2 ${
              mode === tab.id
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
            onClick={() => setMode(tab.id)}
          >
            <tab.icon size={18} className="mb-0.5"/>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 p-4 relative">
        {scanResult && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40"
            onClick={closeResult}>
            <div role="dialog" aria-label="報到結果" className={`relative rounded-lg px-8 py-10 text-center shadow-xl mx-6 w-full max-w-xs ${
              scanResult.success ? 'bg-green-50' : scanResult.duplicate ? 'bg-amber-50' : 'bg-red-50'
            }`}>
              {!scanResult.auto && (
                <button autoFocus aria-label="關閉"
                  className="absolute top-2 right-2 w-12 h-12 flex items-center justify-center rounded-lg text-gray-700 active:bg-black/10">
                  <X size={28} />
                </button>
              )}
              {scanResult.success
                ? <CheckCircle size={64} className="mx-auto mb-3 text-green-500"/>
                : scanResult.duplicate
                  ? <AlertCircle size={64} className="mx-auto mb-3 text-amber-500"/>
                  : <XCircle size={64} className="mx-auto mb-3 text-red-500"/>
              }
              <p className="text-3xl font-bold text-gray-900 mb-1">{scanResult.person.name}</p>
              {displayLines(scanResult.person, displayFields).map(l => (
                <p key={l.key} className="text-lg text-gray-900 break-words">{l.text}</p>
              ))}
              <p className={`mt-2 text-lg font-bold ${
                scanResult.success ? 'text-green-600' : scanResult.duplicate ? 'text-amber-600' : 'text-red-600'
              }`}>
                {scanResult.success
                  ? `報到成功${scanResult.offline ? '（離線）' : ''}`
                  : scanResult.duplicate ? '已重複報到' : scanResult.message || '報到失敗'}
              </p>
            </div>
          </div>
        )}

        {mode === MODE_HOME && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-white border border-gray-200 px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-2xl font-bold text-gray-900 truncate">{session.sessionName}</h2>
                <p className="text-sm text-gray-500 truncate">報到人員：{session.operatorName}</p>
              </div>
              {canSwitch && <button
                onClick={openSwitcher}
                className="shrink-0 rounded-lg border border-primary-600 px-4 py-3 text-base font-bold text-primary-700 active:bg-primary-50"
              >
                切換場次
              </button>}
            </div>

            <ProgressStrip />

            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => setMode(MODE_QR)} className="rounded-lg bg-white border border-gray-200 p-5 text-center active:bg-gray-50">
                <QrCode size={34} className="mx-auto text-primary-600 mb-2" />
                <p className="font-bold text-gray-900">一般報到</p>
              </button>
              <button onClick={() => setMode(MODE_FAST)} className="rounded-lg bg-primary-600 border border-primary-600 p-5 text-center text-white active:bg-primary-700">
                <Zap size={34} className="mx-auto mb-2" />
                <p className="font-bold">快速報到</p>
              </button>
              <button onClick={() => setMode(MODE_MANUAL)} className="rounded-lg bg-white border border-gray-200 p-5 text-center active:bg-gray-50">
                <Search size={34} className="mx-auto text-gray-700 mb-2" />
                <p className="font-bold text-gray-900">姓名 / 編號</p>
              </button>
              <button onClick={() => navigate('/app/checkin/vip')} className="rounded-lg bg-amber-50 border border-amber-200 p-5 text-center active:bg-amber-100">
                <Crown size={34} className="mx-auto text-amber-500 mb-2" />
                <p className="font-bold text-amber-800">VIP 接待</p>
                {liveStats.vipNotYet > 0 && <p className="text-xs text-amber-600 mt-1">未到 {liveStats.vipNotYet} 位</p>}
              </button>
            </div>

            <button onClick={() => navigate('/app/checkin/stats')} className="btn-secondary w-full py-4 text-base">
              <BarChart2 size={18} /> 查看報到統計
            </button>
            <p className="text-center text-xs text-gray-400">版本 {__APP_VERSION__}</p>
          </div>
        )}

        {mode === MODE_QR && (
          <div>
            <p className="text-center text-sm text-gray-500 mb-4">請將 QR Code 對準鏡頭框</p>
            <QrScanner onScan={handleQRScan} continuous={true} />
            <ProgressStrip />
          </div>
        )}

        {mode === MODE_FAST && (
          <div>
            <div className="bg-blue-50 rounded-xl p-3 mb-4 text-sm text-blue-700">
              快速報到：結果 2 秒後自動消失，可直接掃下一位。
            </div>
            <QrScanner onScan={handleQRScan} continuous={true} />
            <ProgressStrip />
          </div>
        )}

        {mode === MODE_MANUAL && (
          <div className="max-w-sm mx-auto">
            <div className="mb-5">
              <p className="text-center text-sm text-gray-500 mb-3">搜尋姓名快速報到</p>
              <div className="relative">
                <input
                  className="input pl-9"
                  placeholder="輸入中文姓名搜尋..."
                  value={nameSearch}
                  onChange={e => handleNameSearch(e.target.value)}
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  {nameSearching
                    ? <span className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin inline-block"/>
                    : <Search size={15} />
                  }
                </span>
              </div>
              {nameResults.length > 0 && (
                <div className="mt-1 bg-white rounded-xl border border-gray-200 shadow-lg overflow-hidden">
                  {nameResults.map(r => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleNameCheckin(r)}
                      className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-primary-50 border-b border-gray-50 last:border-0"
                    >
                      <div>
                        <p className="font-medium text-gray-900">{r.name}</p>
                        <p className="text-xs text-gray-500">
                          {displayLines(r, displayFields).map(l => l.text).join('・') || r.phone || ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {nameSearch && !nameSearching && nameResults.length === 0 && (
                <p className="text-center text-sm text-gray-400 mt-2">找不到「{nameSearch}」</p>
              )}
            </div>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"/></div>
              <div className="relative flex justify-center"><span className="bg-gray-50 px-3 text-xs text-gray-400">或輸入編號</span></div>
            </div>

            <p className="text-center text-sm text-gray-500 mb-3">輸入報到編號進行報到</p>
            <form onSubmit={handleManualCheckin} className="space-y-3">
              <input
                ref={manualInputRef}
                className="input text-center text-2xl font-mono tracking-widest py-4"
                placeholder="例：A001"
                value={manualSerial}
                onChange={e => setManualSerial(e.target.value)}
                autoFocus
                autoCapitalize="characters"
                autoComplete="off"
              />
              <button
                type="submit"
                disabled={processing || !manualSerial.trim()}
                className="btn-primary w-full py-4 text-lg"
              >
                {processing
                  ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"/>
                  : <Edit3 size={20}/>
                }
                {processing ? '處理中...' : '確認報到'}
              </button>
            </form>

            <div className="grid grid-cols-3 gap-2 mt-4">
              {[1,2,3,4,5,6,7,8,9,'清除',0,'報到'].map(key => (
                <button
                  key={key}
                  className={`py-4 rounded-xl text-lg font-medium transition-colors ${
                    key === '報到'
                      ? 'bg-primary-600 text-white'
                      : key === '清除'
                      ? 'bg-red-100 text-red-600'
                      : 'bg-white border border-gray-200 text-gray-900 hover:bg-gray-50'
                  }`}
                  onClick={() => {
                    if (key === '清除') setManualSerial('')
                    else if (key === '報到') {
                      if (manualSerial) {
                        const fakeEvent = { preventDefault: () => {} }
                        handleManualCheckin(fakeEvent)
                      }
                    } else {
                      setManualSerial(prev => (prev + key).slice(0, 20))
                    }
                  }}
                >
                  {key}
                </button>
              ))}
            </div>
            <ProgressStrip />
          </div>
        )}
      </div>
    </div>
  )
}
