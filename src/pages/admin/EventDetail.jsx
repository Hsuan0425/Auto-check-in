import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  Users, ClipboardList, BarChart2, ChevronLeft, QrCode, Calendar,
  MapPin, Edit, Copy, ExternalLink, CheckCircle, AlertTriangle, Crown
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import toast from 'react-hot-toast'
import EventFormModal from '../../components/admin/EventFormModal'

function TabCard({ icon: Icon, title, desc, to, color }) {
  return (
    <Link
      to={to}
      className="card p-5 hover:shadow-md hover:border-primary-200 transition-all group"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-3 ${color}`}>
        <Icon size={20} className="text-white" />
      </div>
      <p className="font-semibold text-gray-900 group-hover:text-primary-700">{title}</p>
      <p className="text-sm text-gray-500 mt-1">{desc}</p>
    </Link>
  )
}

export default function EventDetail() {
  const { eventId } = useParams()
  const navigate = useNavigate()
  const [event, setEvent] = useState(null)
  const [stats, setStats] = useState({ registrants: 0, checkins: 0, sessions: 0, vip: 0 })
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [showEdit, setShowEdit] = useState(false)

  useEffect(() => {
    fetchEvent()
  }, [eventId])

  async function fetchEvent() {
    try {
      const [eventRes, regRes, vipRes, sessionRes] = await Promise.all([
        supabase.from('events').select('*').eq('id', eventId).single(),
        supabase.from('registrants').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
        supabase.from('registrants').select('id', { count: 'exact', head: true }).eq('event_id', eventId).eq('is_vip', true),
        supabase.from('sessions').select('id, name, password_hash, is_active, checkins(count)').eq('event_id', eventId).order('created_at'),
      ])

      if (eventRes.error) throw eventRes.error

      const sessionRows = sessionRes.data || []
      const sessionIds = sessionRows.map(s => s.id)
      const { count: checkinCount } = sessionIds.length > 0
        ? await supabase.from('checkins').select('id', { count: 'exact', head: true })
          .eq('is_cancelled', false)
          .in('session_id', sessionIds)
        : { count: 0 }

      setEvent(eventRes.data)
      setSessions(sessionRows)
      setStats({
        registrants: regRes.count || 0,
        vip: vipRes.count || 0,
        sessions: sessionRows.length,
        checkins: checkinCount || 0,
      })
    } catch (err) {
      toast.error('載入活動失敗')
      navigate('/admin/events')
    } finally {
      setLoading(false)
    }
  }

  function copyText(text, label) {
    if (!text) return
    navigator.clipboard.writeText(text)
    toast.success(`${label}已複製`)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!event) return null

  const rate = stats.registrants > 0
    ? Math.round(stats.checkins / stats.registrants * 100)
    : 0
  const notCheckedIn = Math.max(stats.registrants - stats.checkins, 0)
  const activeSession = sessions.find(s => s.is_active) || sessions[0]
  const checkinUrl = activeSession ? `${window.location.origin}/app?session=${activeSession.id}` : ''

  return (
    <div className="space-y-5">
      <button
        onClick={() => navigate('/admin/events')}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ChevronLeft size={16} /> 返回活動列表
      </button>

      <div className="card p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center shrink-0">
              <Calendar size={22} className="text-primary-600" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-gray-900">{event.name}</h1>
                <span className={`badge ${event.status === 'active' ? 'badge-green' : 'badge-gray'}`}>
                  {event.status === 'active' ? '進行中' : '已結束'}
                </span>
              </div>
              <div className="flex flex-wrap gap-4 mt-1.5 text-sm text-gray-500">
                {event.date && (
                  <span className="flex items-center gap-1">
                    <Calendar size={13} />
                    {new Date(event.date).toLocaleDateString('zh-TW')}
                  </span>
                )}
                {event.location && (
                  <span className="flex items-center gap-1">
                    <MapPin size={13} />
                    {event.location}
                  </span>
                )}
              </div>
              {event.notes && (
                <p className="text-sm text-gray-500 mt-2">{event.notes}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => setShowEdit(true)}
            className="btn-secondary shrink-0"
          >
            <Edit size={14} /> 編輯
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5 pt-5 border-t border-gray-100">
          {[
            { label: '報名人數', value: stats.registrants },
            { label: '已報到', value: stats.checkins },
            { label: '報到率', value: `${rate}%` },
            { label: '報到場次', value: stats.sessions },
          ].map(s => (
            <div key={s.label} className="text-center">
              <p className="text-xl font-bold text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div>
              <h2 className="font-semibold text-gray-900">現場報到工作台</h2>
              <p className="text-sm text-gray-500 mt-0.5">給工作人員登入手機版與掌握現場狀態</p>
            </div>
            <button
              onClick={() => navigate(`/admin/events/${eventId}/sessions`)}
              className="btn-secondary"
            >
              <QrCode size={14} /> 管理場次與密碼
            </button>
          </div>

          {activeSession ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-gray-200 p-4 bg-gray-50">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-gray-500">目前開放場次</p>
                  <span className={`badge ${activeSession.is_active ? 'badge-green' : 'badge-gray'}`}>
                    {activeSession.is_active ? '開放中' : '已關閉'}
                  </span>
                </div>
                <p className="text-xl font-bold text-gray-900 mt-2">{activeSession.name}</p>
                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-500">APP 活動序號</span>
                    <button
                      onClick={() => copyText(activeSession.id, 'APP 活動序號')}
                      className="font-mono text-xs text-primary-600 hover:text-primary-700 truncate max-w-[180px]"
                    >
                      {activeSession.id}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-500">APP 通行碼</span>
                    <button
                      onClick={() => copyText(activeSession.password_hash || '', 'APP 通行碼')}
                      className="font-mono text-base font-semibold text-gray-900"
                    >
                      {activeSession.password_hash || '未設定'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-primary-100 p-4 bg-primary-50">
                <p className="text-sm font-medium text-primary-700">手機報到入口</p>
                <p className="text-xs text-primary-500 mt-1 break-all">{checkinUrl}</p>
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => copyText(checkinUrl, '手機報到連結')}
                    className="btn-primary flex-1"
                  >
                    <Copy size={14} /> 複製連結
                  </button>
                  <a
                    href={checkinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary"
                  >
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
              <AlertTriangle size={20} className="text-amber-500 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800">尚未建立報到場次</p>
                <p className="text-sm text-amber-700 mt-0.5">請先新增場次與密碼，工作人員才能登入手機版報到。</p>
              </div>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">現場數字</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-green-50 border border-green-100 p-3">
              <CheckCircle size={18} className="text-green-600 mb-2" />
              <p className="text-2xl font-bold text-green-700">{stats.checkins}</p>
              <p className="text-xs text-green-700">已報到</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
              <AlertTriangle size={18} className="text-amber-500 mb-2" />
              <p className="text-2xl font-bold text-amber-600">{notCheckedIn}</p>
              <p className="text-xs text-amber-700">未報到</p>
            </div>
            <div className="rounded-xl bg-purple-50 border border-purple-100 p-3">
              <Crown size={18} className="text-purple-600 mb-2" />
              <p className="text-2xl font-bold text-purple-700">{stats.vip}</p>
              <p className="text-xs text-purple-700">VIP</p>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3">
              <BarChart2 size={18} className="text-blue-600 mb-2" />
              <p className="text-2xl font-bold text-blue-700">{rate}%</p>
              <p className="text-xs text-blue-700">報到率</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <TabCard
          icon={Users}
          title="報名者管理"
          desc="匯入、QR Code 下載、查詢"
          to={`/admin/events/${eventId}/registrants`}
          color="bg-blue-500"
        />
        <TabCard
          icon={ClipboardList}
          title="報到記錄"
          desc="查看記錄、取消報到、匯出"
          to={`/admin/events/${eventId}/checkins`}
          color="bg-green-500"
        />
        <TabCard
          icon={BarChart2}
          title="峰值分析"
          desc="報到時段分布圖"
          to={`/admin/events/${eventId}/analytics`}
          color="bg-orange-500"
        />
        <TabCard
          icon={QrCode}
          title="報到場次"
          desc="管理報到場次與密碼"
          to={`/admin/events/${eventId}/sessions`}
          color="bg-purple-500"
        />
      </div>

      {showEdit && (
        <EventFormModal
          event={event}
          onClose={() => setShowEdit(false)}
          onSave={() => { setShowEdit(false); fetchEvent() }}
        />
      )}
    </div>
  )
}
