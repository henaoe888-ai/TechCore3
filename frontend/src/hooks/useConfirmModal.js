import { useCallback, useState } from 'react'

export default function useConfirmModal() {
  const [config, setConfig] = useState(null)
  const [busy, setBusy] = useState(false)

  const ask = useCallback((options) => setConfig(options), [])

  const close = useCallback(() => {
    if (!busy) setConfig(null)
  }, [busy])

  const confirm = useCallback(async () => {
    if (!config) return
    setBusy(true)
    try {
      await config.onConfirm()
    } finally {
      setBusy(false)
      setConfig(null)
    }
  }, [config])

  return { config, busy, ask, close, confirm }
}
