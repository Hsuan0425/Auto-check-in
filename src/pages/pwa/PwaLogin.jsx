import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { QrCode, Eye, EyeOff, LogIn } from 'lucide-react'
import { PwaSessionProvider, usePwaSession } from '../../hooks/usePwaSession'
import toast from 'react-hot-toast'

// 記住這支手機上次登入的場次，從桌面圖示開啟（網址沒有場次 ID）時也能自動代入
const LAST_SESSION = 'pwa_last_session'
function lastSession() {
  try { return localStorage.getItem(LAST_SESSION) || '' } catch { return '' }
}

function LoginForm() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { loginWithPassword, session } = usePwaSession()
  const linkedId = searchParams.get('session') || ''
  const [sessionId, setSessionId] = useState(linkedId || lastSession())
  const [password, setPassword] = useState('')
  const [operatorName, setOperatorName] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)

  // 已有 session 直接進入
  useEffect(() => {
    if (session) navigate('/app/checkin', { replace: true })
  }, [session])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!sessionId.trim()) { toast.error('請輸入場次 ID'); return }
    if (!password.trim()) { toast.error('請輸入報到密碼'); return }
    if (!operatorName.trim()) { toast.error('請輸入操作人員姓名'); return }
    setLoading(true)
    try {
      const info = await loginWithPassword(sessionId.trim(), password.trim(), operatorName)
      try { localStorage.setItem(LAST_SESSION, info.sessionId) } catch {}
      toast.success(`歡迎，${info.sessionName} 報到開始！`)
      navigate('/app/checkin', { replace: true })
    } catch (err) {
      toast.error(err.message || '登入失敗')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-600 to-indigo-800 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 rounded-2xl mb-4">
            <QrCode size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">活動報到</h1>
          <p className="text-primary-200 mt-1 text-sm">三項都要填寫才能進入</p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">場次 ID <span className="text-red-600">*</span></label>
              <input
                className={'input font-mono text-sm ' + (linkedId ? 'bg-gray-50 text-gray-500' : '')}
                readOnly={!!linkedId}
                required
                placeholder="貼上或掃描場次 ID"
                value={sessionId}
                onChange={e => setSessionId(e.target.value)}
              />
              <p className="text-xs text-gray-400 mt-1">{linkedId ? '已由連結自動代入' : '開啟主辦人提供的連結會自動代入'}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">報到密碼 <span className="text-red-600">*</span></label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="請輸入場次密碼"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" onClick={() => setShowPw(!showPw)}>
                  {showPw ? <EyeOff size={15}/> : <Eye size={15}/>}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">操作人員姓名 <span className="text-red-600">*</span></label>
              <input
                className="input"
                placeholder="請填真實姓名"
                required
                value={operatorName}
                onChange={e => setOperatorName(e.target.value)}
              />
              <p className="text-xs text-gray-500 mt-1">每筆報到都會記錄這個姓名</p>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base mt-2">
              {loading
                ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"/>
                : <LogIn size={18}/>
              }
              {loading ? '登入中...' : '進入報到'}
            </button>
          </form>
        </div>

        <p className="text-center text-white/50 text-xs mt-6">
          此頁面僅供報到工作人員使用<br />版本 {__APP_VERSION__}
        </p>
      </div>
    </div>
  )
}

export default function PwaLogin() {
  return (
    <PwaSessionProvider>
      <LoginForm />
    </PwaSessionProvider>
  )
}
