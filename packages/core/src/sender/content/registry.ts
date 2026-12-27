export interface SenderExternalPayload {
  readonly source: string
  readonly payload: unknown
}

export function hasPayloadContent(payload: unknown): boolean {
  if (payload === null || payload === undefined) return false
  if (typeof payload === 'string') return payload.trim().length > 0
  if (typeof payload === 'number') return Number.isFinite(payload)
  if (Array.isArray(payload)) return payload.length > 0
  if (typeof payload === 'object') return Object.keys(payload).length > 0
  return Boolean(payload)
}

export function createSenderContentRegistry() {
  const entries = new Map<symbol, { source: string; payload: unknown | (() => unknown) }>()
  const listeners = new Set<() => void>()
  let disposed = false
  const notify = () => {
    if (!disposed) for (const listener of [...listeners]) listener()
  }
  const getPayloads = (): SenderExternalPayload[] => {
    const payloads: SenderExternalPayload[] = []
    for (const entry of entries.values()) {
      const payload = typeof entry.payload === 'function' ? entry.payload() : entry.payload
      if (hasPayloadContent(payload)) payloads.push({ source: entry.source, payload })
    }
    return payloads
  }
  return {
    registerContent(source: string, payload: unknown | (() => unknown)): () => void {
      if (disposed) return () => {}
      const id = Symbol('sender-content')
      entries.set(id, { source, payload })
      notify()
      return () => {
        if (entries.delete(id)) notify()
      }
    },
    getPayloads,
    hasContent: () => getPayloads().length > 0,
    subscribe(listener: () => void): () => void {
      if (!disposed) listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    notify,
    dispose() {
      disposed = true
      entries.clear()
      listeners.clear()
    },
  }
}
