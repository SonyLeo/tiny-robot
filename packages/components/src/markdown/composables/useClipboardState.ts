import { computed, onScopeDispose, ref, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

export interface UseClipboardStateOptions {
  timeoutMs?: MaybeRefOrGetter<number | undefined>
  value: MaybeRefOrGetter<string>
}

const fallbackCopy = (value: string) => {
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', 'true')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  textarea.style.pointerEvents = 'none'
  document.body.appendChild(textarea)
  let successful = false

  try {
    textarea.select()
    successful = document.execCommand('copy')
  } finally {
    document.body.removeChild(textarea)
  }

  if (!successful) {
    throw new Error('Copy command failed')
  }
}

export const useClipboardState = (options: UseClipboardStateOptions) => {
  const state = ref<'idle' | 'copied' | 'error'>('idle')
  const timeoutMs = computed(() => Math.max(0, toValue(options.timeoutMs) ?? 1800))

  let timer: ReturnType<typeof setTimeout> | null = null
  let disposed = false
  let requestRevision = 0

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const restore = () => {
    if (disposed) return

    clearTimer()
    timer = setTimeout(() => {
      if (disposed) return

      state.value = 'idle'
      timer = null
    }, timeoutMs.value)
  }

  const copy = async () => {
    if (disposed) return

    clearTimer()
    const revision = ++requestRevision
    const value = toValue(options.value)
    const isCurrent = () => !disposed && revision === requestRevision
    let fallbackAttempted = false

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
      } else {
        fallbackAttempted = true
        fallbackCopy(value)
      }
      if (isCurrent()) {
        state.value = 'copied'
      }
    } catch {
      if (!isCurrent()) return

      if (fallbackAttempted) {
        state.value = 'error'
      } else {
        try {
          fallbackCopy(value)
          if (isCurrent()) {
            state.value = 'copied'
          }
        } catch {
          if (isCurrent()) {
            state.value = 'error'
          }
        }
      }
    }

    if (isCurrent()) {
      restore()
    }
  }

  onScopeDispose(() => {
    disposed = true
    requestRevision += 1
    clearTimer()
  })

  return {
    copy,
    state,
  }
}
