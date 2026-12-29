import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { usePwaSession } from '../../hooks/usePwaSession'
import toast from 'react-hot-toast'

// 切換同一活動下的其他場次。密碼與目前場次相同就直接切換，不同才詢問。
export default function SessionSwitcher({ onClose }) {
  const { session, switchSession } = usePwaSession()
  const [list, setList] = useState(null)
  const [target, setTarget] = useState(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase
      .from('sessions')
      .select('id, name')
      .eq('event_id', session.eventId)
      .eq('is_active', true)
      .order('name', { ascending: true })
      .then(({ data }) => setList(data || []))
  }, [])

  async function go(s, pw) {
    setBusy(true)
    try {
      await switchSession(s.id, pw)
      toast.success('已切換到 ' + s.name)
      onClose()
    } catch (err) {
      if (pw === undefined) {
        // 密碼不同，改為手動輸入
        setTarget(s)
        setPassword('')
      } else {
        toast.error(err.message || '切換失敗')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end" onClick={onClose}>
      <div
        className="w-full max-w-lg mx-auto bg-white rounded-t-xl p-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <p className="font-medium text-gray-900">
            {target ? target.name : '切換場次'}
          </p>
          <button className="text-sm text-gray-500" onClick={onClose}>關閉</button>
        </div>

        {target ? (
          <form
            className="space-y-3"
            onSubmit={e => { e.preventDefault(); go(target, password.trim()) }}
          >
            <p className="text-sm text-gray-500">這個場次的密碼和目前的不同，請輸入。</p>
            <input
              type="password"
              autoFocus
              className="input"
              placeholder="場次密碼"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={() => setTarget(null)}>返回</button>
              <button type="submit" disabled={busy || !password.trim()} className="btn-primary flex-1">
                切換
              </button>
            </div>
          </form>
        ) : list === null ? (
          <p className="text-sm text-gray-400 py-6 text-center">讀取中…</p>
        ) : (
          <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
            {list.map(s => {
              const current = s.id === session.sessionId
              return (
                <li key={s.id}>
                  <button
                    disabled={current || busy}
                    onClick={() => go(s)}
                    className="w-full flex items-center justify-between py-3 text-left disabled:opacity-100"
                  >
                    <span className={current ? 'text-gray-400' : 'text-gray-900'}>{s.name}</span>
                    {current && <span className="text-xs text-gray-400">目前</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
