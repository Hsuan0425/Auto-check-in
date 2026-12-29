import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Camera, CameraOff } from 'lucide-react'
import { Html5Qrcode } from 'html5-qrcode'

// 掃描區下方要留給進度列與底部選單的高度
const BELOW = 116

export default function QrScanner({ onScan, disabled = false, continuous = false, onReady }) {
  const frameRef = useRef()
  const heightRef = useRef(320)
  const [height, setHeight] = useState(320)
  const containerRef = useRef()
  const scannerRef = useRef(null)
  const lastScannedRef = useRef('')
  const lastTimeRef = useRef(0)
  const [started, setStarted] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // 高度 = 畫面剩餘空間，打開就能看到完整掃描框，不用捲動
  useLayoutEffect(() => {
    function fit() {
      if (!frameRef.current) return
      const top = frameRef.current.getBoundingClientRect().top + window.scrollY
      heightRef.current = Math.round(Math.min(Math.max(window.innerHeight - top - BELOW, 220), 520))
      setHeight(heightRef.current)
    }
    window.scrollTo(0, 0)
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    startScanner()
    return () => stopScanner()
  }, [])

  async function startScanner() {
    setLoading(true)
    setError('')
    try {
      const qrId = 'qr-reader-' + Date.now()
      if (containerRef.current) containerRef.current.id = qrId

      const scanner = new Html5Qrcode(qrId)
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            // 鏡頭影像比掃描區高時，上下會等量裁掉，框必須小於看得到的高度
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight, heightRef.current)
            const boxSize = Math.floor(Math.min(minEdge * 0.78, 300))
            return { width: boxSize, height: boxSize }
          },
          aspectRatio: (frameRef.current?.clientWidth || 360) / heightRef.current,
        },
        async (decodedText) => {
          const now = Date.now()
          // 同一張 QR Code 一直停在鏡頭前只算一次，要移開 2 秒以上才會再讀
          const sameCode = decodedText === lastScannedRef.current && now - lastTimeRef.current < 2000
          if (sameCode) { lastTimeRef.current = now; return }
          // 回傳 false = 正在顯示上一位的結果，這次不算，關閉後可立即掃到
          if (disabled || onScan(decodedText) === false) return
          lastScannedRef.current = decodedText
          lastTimeRef.current = now
          if (!continuous) await stopScanner()
        },
        () => {}
      )
      setStarted(true)
      if (onReady) onReady()
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        setError('請允許使用相機權限，才能掃描 QR Code')
      } else {
        setError('無法啟動鏡頭：' + (err.message || '未知錯誤'))
      }
    } finally {
      setLoading(false)
    }
  }

  async function stopScanner() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop()
        scannerRef.current.clear()
      } catch {}
      scannerRef.current = null
    }
    setStarted(false)
  }

  // 只有 disabled 從 true 變 false 時才重新啟動（避免初始載入時觸發兩次）
  const prevDisabledRef = useRef(null)
  useEffect(() => {
    const wasDisabled = prevDisabledRef.current
    prevDisabledRef.current = disabled
    if (wasDisabled === true && !disabled && !started && !loading && !error) {
      startScanner()
    }
  }, [disabled])

  return (
    <div ref={frameRef} style={{ height }}
      className="relative flex items-center justify-center overflow-hidden rounded-lg bg-gray-900">
      <div ref={containerRef} className="w-full shrink-0" />
      {loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-gray-100">
          <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"/>
          <p className="text-sm text-gray-500">啟動鏡頭中...</p>
        </div>
      )}
      {!loading && !started && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-gray-100 p-6 text-center">
          {error ? <CameraOff size={40} className="text-gray-400"/> : <Camera size={40} className="text-gray-400"/>}
          {error && <p className="text-sm text-gray-600">{error}</p>}
          <button className="btn-primary" onClick={startScanner}>{error ? '重試' : '啟動掃描'}</button>
        </div>
      )}
    </div>
  )
}
