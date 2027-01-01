<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref } from 'vue'
import { Extension } from '@tiptap/vue-3'
import { Layout, Sender, type StructuredData, type TemplateItem } from '@opentiny/tiny-robot'

const props = defineProps<{ host: 'body' | 'custom' | 'floating' | 'shadow' }>()
const show = reactive({ a: false, b: false })
const outside = ref<HTMLButtonElement>()
const lastSubmit = ref('')
const flushed = ref(0)
const calls = reactive({
  a: { apply: 0, lateCommands: 0, lateFocus: 0 },
  b: { apply: 0, lateCommands: 0, lateFocus: 0 },
})

const shadowHost = document.createElement('div')
const shadowTarget = document.createElement('div')
shadowTarget.dataset.testid = 'lifecycle-shadow'
if (props.host === 'shadow') {
  shadowHost.attachShadow({ mode: 'open' }).append(shadowTarget)
  document.body.append(shadowHost)
}
onBeforeUnmount(() => shadowHost.remove())

const makeItems = (content: string): TemplateItem[] => [
  { type: 'block', id: 'lifecycle-block', content },
  {
    type: 'select',
    id: 'lifecycle-select',
    content: '',
    placeholder: '选择',
    options: [{ label: '选项', value: 'picked' }],
  },
]
const items = ref(makeItems('初始'))
const template = Sender.Template.configure({
  items,
  appendTo: {
    body: 'body',
    custom: '#sender-lifecycle-target',
    floating: '[data-tr-floating-overlay-host]',
    shadow: shadowTarget,
  }[props.host],
})

function observeEditor(id: 'a' | 'b') {
  return Extension.create({
    name: 'observeSenderLifecycle',
    onBeforeCreate() {
      const editor = this.editor
      const prototype = Object.getPrototypeOf(editor)
      let destroyed = false
      editor.on('destroy', () => queueMicrotask(() => (destroyed = true)))

      // Count command attempts before the getter can throw. Count each template application once, regardless of transactions.
      Object.defineProperties(editor, {
        commands: {
          get() {
            if (destroyed) calls[id].lateCommands++
            const commands = Reflect.get(prototype, 'commands', editor) as typeof editor.commands
            const setTemplateData = commands.setTemplateData
            commands.setTemplateData = (...args) => {
              calls[id].apply++
              return setTemplateData(...args)
            }
            return commands
          },
        },
        view: {
          get() {
            const view = Reflect.get(prototype, 'view', editor)
            if (!destroyed) return view
            return new Proxy(view, {
              get(target, property) {
                if (property === 'dispatch' || property === 'focus') calls[id].lateFocus++
                return Reflect.get(target, property)
              },
            })
          },
        },
      })
    },
  })
}

const extensions = {
  a: [template, observeEditor('a')],
  b: [template, observeEditor('b')],
}

function replace() {
  items.value = makeItems(items.value[0].content + '新')
}

function editOption() {
  const select = items.value[1]
  if (select.type === 'select' && select.options) {
    select.options = select.options.map((option) => ({ ...option, label: '深度修改' }))
  }
}

async function flushTasks() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  flushed.value++
}

async function replaceAndUnmount() {
  replace()
  await nextTick()
  show.a = false
  await nextTick()
  outside.value?.focus()
  await flushTasks()
}

function submit(...args: [string, StructuredData?]) {
  lastSubmit.value = JSON.stringify(args)
}
</script>

<template>
  <section>
    <button ref="outside" data-testid="outside" type="button">外部焦点</button>
    <button data-testid="toggle-a" type="button" @click="show.a = !show.a">切换 A</button>
    <button data-testid="toggle-b" type="button" @click="show.b = !show.b">切换 B</button>
    <button data-testid="replace" type="button" @click="replace">替换模板</button>
    <button data-testid="edit-option" type="button" @click="editOption">修改选项</button>
    <button data-testid="flush" type="button" @click="flushTasks">等待回调</button>
    <button data-testid="replace-unmount" type="button" @click="replaceAndUnmount">替换并卸载</button>
    <output data-testid="calls-a">{{ JSON.stringify(calls.a) }}</output>
    <output data-testid="calls-b">{{ JSON.stringify(calls.b) }}</output>
    <output data-testid="flushed">{{ flushed }}</output>
    <output data-testid="last-submit">{{ lastSubmit }}</output>
    <div id="sender-lifecycle-target" />
    <Layout v-if="props.host === 'floating'" mode="floating">
      <template #main>
        <Sender v-if="show.a" data-testid="sender-a" :extensions="extensions.a" @submit="submit" />
        <Sender v-if="show.b" data-testid="sender-b" :extensions="extensions.b" @submit="submit" />
      </template>
    </Layout>
    <template v-else>
      <Sender v-if="show.a" data-testid="sender-a" :extensions="extensions.a" @submit="submit" />
      <Sender v-if="show.b" data-testid="sender-b" :extensions="extensions.b" @submit="submit" />
    </template>
  </section>
</template>
