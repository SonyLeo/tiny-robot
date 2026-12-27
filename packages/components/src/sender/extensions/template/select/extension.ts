/**
 * TemplateSelect 扩展定义
 */

import { BaseTemplateSelect } from '@opentiny/tiny-robot-core/sender/editor'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import type { TemplateOptions } from '../types'
import TemplateSelectView from './template-select-view.vue'
import { selectDropdownStatePlugin, selectZeroWidthPlugin, selectKeyboardPlugin } from './plugins'
import { NODE_TYPE_NAMES } from '../../constants'

/**
 * TemplateSelect 节点定义
 */
export const TemplateSelect = BaseTemplateSelect.extend<TemplateOptions>({
  name: NODE_TYPE_NAMES.TEMPLATE_SELECT,

  // 使用 Vue 组件渲染
  addNodeView() {
    // @ts-expect-error - Vue SFC type compatibility
    return VueNodeViewRenderer(TemplateSelectView)
  },

  // 添加插件
  addProseMirrorPlugins() {
    return [selectDropdownStatePlugin(), selectZeroWidthPlugin(), selectKeyboardPlugin()]
  },
})
