<script setup lang="ts">
import { computed } from 'vue'
import { TinyTooltip } from '@opentiny/vue'
import type { ActionButtonProps } from '../types/common'
import { normalizeTooltipContent } from '../utils/tooltip'
import { toCssUnit } from '../../shared/utils'

const props = withDefaults(defineProps<ActionButtonProps>(), {
  disabled: false,
  active: false,
  tooltipPlacement: 'top',
})

const ACTION_BUTTON_SIZE_MAP = {
  normal: '32px',
  small: '28px',
} as const

const tooltipRenderFn = computed(() => normalizeTooltipContent(props.tooltip))

const resolveButtonStyle = (size: ActionButtonProps['size']) => {
  if (size === 'small') {
    return {
      '--tr-action-button-size': ACTION_BUTTON_SIZE_MAP.small,
    }
  }

  if (size === 'normal') {
    return {
      '--tr-action-button-size': ACTION_BUTTON_SIZE_MAP.normal,
    }
  }

  const finalSize = toCssUnit(size)

  return {
    '--tr-action-button-size': finalSize,
  }
}

const buttonStyle = computed(() => {
  if (props.size) {
    return resolveButtonStyle(props.size)
  }

  return {}
})
</script>

<template>
  <tiny-tooltip
    v-if="props.tooltip"
    :render-content="tooltipRenderFn"
    :placement="props.tooltipPlacement"
    effect="light"
    :visible-arrow="false"
    popper-class="tr-action-button-tooltip-popper"
  >
    <button
      :class="['tr-action-button', { active: props.active }]"
      :style="buttonStyle"
      :disabled="props.disabled"
      @focus.capture="(event: FocusEvent) => event.stopPropagation()"
    >
      <!-- 优先使用插槽，如果没有插槽则使用 icon prop -->
      <slot name="icon">
        <component :is="props.icon" />
      </slot>
    </button>
  </tiny-tooltip>

  <!-- 无 tooltip 时直接渲染按钮 -->
  <button
    v-else
    :class="['tr-action-button', { active: props.active }]"
    :style="buttonStyle"
    :disabled="props.disabled"
  >
    <slot name="icon">
      <component :is="props.icon" />
    </slot>
  </button>
</template>

<style lang="less">
@import '../styles/tooltip.less';

.tiny-tooltip.tiny-tooltip__popper.tr-action-button-tooltip-popper {
  .tr-sender-tooltip-light-popper-mixin();
}
</style>
