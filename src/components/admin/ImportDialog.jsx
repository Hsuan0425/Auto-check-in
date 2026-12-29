import { useMemo, useState } from 'react'
import { TARGETS, MAX_DISPLAY, detectColumns, buildPeople, cleanHeader } from '../../lib/importFields'
import { BUILTIN_DISPLAY } from '../../lib/display'
import { matchImport } from '../../lib/importMatch'

const SINGLE = ['name', 'checkin_no', 'serial_no', 'phone', 'email', 'notes']
const names = list => list.slice(0, 5).map(p => p.name).join('、') + (list.length > 5 ? '…' : '')

export default function ImportDialog({ rows, textRows, existing, rosterName, eventFields, display, canDisplay, onCancel, onConfirm }) {
  const [columns, setColumns] = useState(() => detectColumns(rows, textRows))

  // 欄位對應到的顯示代碼；尚未建立的新欄位先用標題代替
  function displayKey(c) {
    if (BUILTIN_DISPLAY.some(b => b.key === c.target)) return c.target
    if (c.target !== 'custom') return null
    const field = eventFields.find(f => cleanHeader(f.name) === c.label)
    return field ? 'field:' + field.id : 'new:' + c.header
  }
  const [selected, setSelected] = useState(() => display.map(d => d.key))

  const offered = columns.map(displayKey).filter(Boolean)
  const inFile = selected.filter(k => offered.includes(k))
  const kept = display.filter(d => !offered.includes(d.key)) // 之前設定、但這次 Excel 沒有的欄位
  const displayCount = inFile.length + kept.length

  function setTarget(index, target) {
    setColumns(prev => prev.map((c, i) => {
      if (i === index) return { ...c, target }
      // 姓名、編號等只能有一欄，原本那欄改為其他資料
      return SINGLE.includes(target) && c.target === target ? { ...c, target: 'custom' } : c
    }))
  }

  const plan = useMemo(() => {
    if (!columns.some(c => c.target === 'name')) return null
    const people = buildPeople(rows, textRows, columns)
    const serial = columns.find(c => c.target === 'serial_no')
    // 編號、序號常只是列數，重新排序就會變；只有系統匯出的「報名編號」能拿來認人
    const serialReliable = ['報名編號', 'serial_no'].includes(serial?.label)
    return matchImport(people, existing, { serialReliable })
  }, [columns, rows, textRows, existing])

  const updateCount = plan ? plan.items.filter(i => i.match).length : 0
  const blocked = !plan || plan.items.length === 0 || plan.duplicates.length > 0

  return (
    <div className="modal-overlay">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col" role="dialog" aria-label="匯入 Excel">
        <div className="px-6 pt-5 pb-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold">匯入到「{rosterName}」</h2>
          <p className="text-sm text-gray-500 mt-1">
            {canDisplay
              ? `確認每一欄的用途，並勾選手機報到時要顯示的資料（最多 ${MAX_DISPLAY} 項，姓名和編號一定會顯示）。`
              : '確認每一欄的用途。建立場次後，才能設定報到時顯示的資料。'}
          </p>
        </div>

        <div className="flex-1 overflow-auto px-6">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-3 font-medium whitespace-nowrap">Excel 欄位</th>
                <th className="py-2 pr-3 font-medium">內容範例</th>
                <th className="py-2 pr-3 font-medium">匯入為</th>
                {canDisplay && <th className="py-2 font-medium text-center whitespace-nowrap">報到時顯示</th>}
              </tr>
            </thead>
            <tbody>
              {columns.map((c, i) => {
                const key = displayKey(c)
                const checked = key !== null && selected.includes(key)
                return (
                  <tr key={c.header} className={'border-b border-gray-100 ' + (c.target === 'skip' ? 'text-gray-400' : 'text-gray-900')}>
                    <td className="py-2 pr-3 font-medium min-w-[6rem]">{c.label}</td>
                    <td className="py-2 pr-3 text-gray-500 max-w-[14rem] truncate">{c.sample || '（空白）'}</td>
                    <td className="py-2 pr-3">
                      <select className="input w-32" value={c.target} aria-label={c.label + '匯入為'} onChange={e => setTarget(i, e.target.value)}>
                        {TARGETS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </td>
                    {canDisplay && (
                      <td className="py-2 text-center">
                        {['name', 'checkin_no'].includes(c.target)
                          ? <span className="text-xs text-gray-500">固定顯示</span>
                          : key && <input type="checkbox" className="w-4 h-4" checked={checked} aria-label={c.label + '報到時顯示'}
                              disabled={!checked && displayCount >= MAX_DISPLAY}
                              onChange={() => setSelected(prev => checked ? prev.filter(k => k !== key) : [...prev, key])} />}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 text-sm space-y-1">
          {!plan ? (
            <p className="text-red-600">請在「匯入為」指定哪一欄是姓名。</p>
          ) : (
            <>
              <p className="font-medium text-gray-900">
                共 {plan.items.length} 人：新增 {plan.items.length - updateCount} 人
                {existing.length > 0 && `、更新 ${updateCount} 人（QR Code 不變）`}
              </p>
              {plan.missing.length > 0 && <p className="text-gray-500">{plan.missing.length} 人不在這次 Excel 裡，會保留在名單：{names(plan.missing)}</p>}
              {plan.sameNameNew.length > 0 && <p className="text-amber-700">{plan.sameNameNew.length} 人與現有名單同名，但無法確定是同一人，會新增為另一人：{names(plan.sameNameNew)}</p>}
              {plan.duplicates.length > 0 && (
                <p className="text-red-600">
                  報到編號重複，請修正後再匯入：
                  {plan.duplicates.slice(0, 5).map(d => `${d.no}（${d.names.join('、')}）`).join('；')}{plan.duplicates.length > 5 && '…'}
                </p>
              )}
              {kept.length > 0 && canDisplay && <p className="text-gray-500">先前設定的「{kept.map(d => d.label).join('、')}」會繼續顯示。</p>}
            </>
          )}
          <div className="flex justify-end gap-3 pt-3">
            <button className="btn-secondary" onClick={onCancel}>取消</button>
            <button className="btn-primary" disabled={blocked}
              onClick={() => onConfirm({ columns, plan, displayColumns: columns.filter(c => inFile.includes(displayKey(c))), keptDisplay: kept })}>
              匯入 {plan?.items.length || 0} 人
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
