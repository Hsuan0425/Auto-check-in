import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { validDisplay } from '../lib/display'

// 登入時已存一份；進頁面時再抓最新設定，後台改了不用重新登入
export function useDisplayFields(session) {
  const [fields, setFields] = useState(() => validDisplay(session.displayFields))
  useEffect(() => {
    let stale = false
    supabase.from('sessions').select('display_fields').eq('id', session.sessionId).maybeSingle()
      .then(({ data }) => { if (!stale && data) setFields(validDisplay(data.display_fields)) })
    return () => { stale = true }
  }, [session.sessionId])
  return fields
}
