<script setup lang="ts">
import { computed } from 'vue'
import { useSenderContext } from '../../sender/context'
import { shouldShowSenderWordCounter } from '@opentiny/tiny-robot-core'

const { characterCount, maxLength, isOverLimit, showWordLimit } = useSenderContext()

const show = computed(() =>
  shouldShowSenderWordCounter({ showWordLimit: showWordLimit.value, maxLength: maxLength.value }),
)
</script>

<template>
  <span v-if="show" class="tr-sender-word-counter" data-testid="sender-word-counter">
    <span :class="{ 'is-over-limit': isOverLimit }">{{ characterCount }}</span>
    <span>/{{ maxLength }}</span>
  </span>
</template>
