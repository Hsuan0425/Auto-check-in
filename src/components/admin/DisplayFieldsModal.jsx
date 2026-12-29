import { useState } from 'react'
import { BUILTIN_DISPLAY } from '../../lib/display'
import { MAX_DISPLAY } from '../../lib/importFields'

export default function DisplayFieldsModal({ scopeName, eventFields, initial, onClose, onSave }) {
  const options = [...eventFields.map(f => ({ key: 'field:' + f.id, label: f.name.trim() })), ...BUILTIN_DISPLAY]
  const [selected, setSelected] = useState(() => initial.filter(d => options.some(o => o.key === d.key)))
  const [saving, setSaving] = useState(false)

  function toggle(option) {
    setSelected(prev => prev.some(d => d.key === option.key)
      ? prev.filter(d => d.key !== option.key)
      : [...prev, option])
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="px-6 pt-6 pb-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold">報到時顯示的資料</h2>
          <p className="text-sm text-gray-500 mt-1">套用到：{scopeName}。姓名和編號一定會顯示，另外最多選 {MAX_DISPLAY} 項。</p>
        </div>
        <div className="px-6 py-3 max-h-[50vh] overflow-y-auto divide-y divide-gray-100">
          {options.map(o => {
            const checked = selected.some(d => d.key === o.key)
            return (
              <label key={o.key} className="flex items-center gap-3 py-3 text-sm text-gray-900 cursor-pointer">
                <input type="checkbox" className="w-4 h-4" checked={checked}
                  disabled={!checked && selected.length >= MAX_DISPLAY} onChange={() => toggle(o)} />
                {o.label}
              </label>
            )
          })}
        </div>
        <div className="flex gap-3 px-6 py-4 border-t border-gray-100">
          <button className="btn-secondary flex-1" onClick={onClose}>取消</button>
          <button className="btn-primary flex-1" disabled={saving}
            onClick={async () => { setSaving(true); await onSave(selected); setSaving(false) }}>儲存</button>
        </div>
      </div>
    </div>
  )
}
