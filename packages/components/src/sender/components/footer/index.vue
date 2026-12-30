<script setup lang="ts">
import { useSenderContext } from '../../context'
import { useSlotScope } from '../../composables/useSlotScope'
import { DefaultActionButtons, WordCounter } from '../../../sender-actions/index'

const { mode, showWordLimit, maxLength } = useSenderContext()
const slotScope = useSlotScope()
</script>

<template>
  <div v-if="mode === 'multiple'" class="tr-sender-footer">
    <div class="tr-sender-footer-left">
      <slot name="footer" v-bind="slotScope" />
    </div>
    <div class="tr-sender-footer-right">
      <WordCounter v-if="showWordLimit && maxLength" />
      <DefaultActionButtons>
        <template v-if="$slots['footer-right']" #prepend>
          <slot name="footer-right" v-bind="slotScope" />
        </template>
      </DefaultActionButtons>
    </div>
  </div>
</template>
