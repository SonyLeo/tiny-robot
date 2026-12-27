import { computed, onUnmounted, ref, toValue } from 'vue'
import type { ComputedRef } from 'vue'
import type { SenderExternalPayload } from '../types/submit-extra'
import type { SenderContentRegister } from '../../shared/composables/useSenderContentRegistration'
import { createSenderContentRegistry } from '@opentiny/tiny-robot-core/sender/content'

interface UseSenderContentRegistryReturn {
  hasRegisteredContent: ComputedRef<boolean>
  registerContent: SenderContentRegister
  externalPayloads: ComputedRef<SenderExternalPayload[]>
}

export function useSenderContentRegistry(): UseSenderContentRegistryReturn {
  const registry = createSenderContentRegistry()
  const revision = ref(0)
  registry.subscribe(() => {
    revision.value++
  })
  const externalPayloads = computed(() => {
    void revision.value
    return registry.getPayloads()
  })
  const hasRegisteredContent = computed(() => externalPayloads.value.length > 0)
  const registerContent: SenderContentRegister = (source, payload) =>
    registry.registerContent(source, () => toValue(payload))
  onUnmounted(() => registry.dispose())
  return { hasRegisteredContent, registerContent, externalPayloads }
}
