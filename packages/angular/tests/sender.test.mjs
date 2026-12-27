import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import '@angular/compiler'
import { Component, getPlatform, provideZonelessChangeDetection, signal, getDebugNode } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { FormControl, ReactiveFormsModule } from '@angular/forms'
import { Plugin } from '@tiptap/pm/state'
import { TrSenderComponent } from '../dist/fesm2022/opentiny-tiny-robot-angular.mjs'

function installDom() {
  const dom = new JSDOM('<app-sender-test></app-sender-test>', { url: 'https://example.test' })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.Node = dom.window.Node
  globalThis.HTMLElement = dom.window.HTMLElement
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window)
  globalThis.requestAnimationFrame = (callback) => dom.window.setTimeout(callback, 0)
  globalThis.cancelAnimationFrame = (handle) => dom.window.clearTimeout(handle)
  return dom
}

async function waitForEditor(app) {
  await app.whenStable()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await app.whenStable()
}

function senderInstance(element) {
  const debugNode = getDebugNode(element)
  if (!debugNode?.componentInstance) throw new Error('Sender component instance was not mounted')
  return debugNode.componentInstance
}

test('Sender input output delivers one string per change without native InputEvent receipts', async () => {
  const dom = installDom()
  class Host {
    receipts = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template: '<tr-sender (input)="receipts.push($event)" />',
  })(Host)

  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const editor = sender.editor()
    editor.commands.insertContent('正文')
    const nativeInput = new dom.window.InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: '正文',
    })
    editor.view.dom.dispatchEvent(nativeInput)
    await waitForEditor(app)
    assert.equal(nativeInput.defaultPrevented, false)
    assert.deepEqual(
      host.receipts.map((receipt) => typeof receipt),
      ['string'],
    )
    assert.deepEqual(host.receipts, ['正文'])
    editor.commands.clearContent()
    editor.view.dom.dispatchEvent(
      new dom.window.InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }),
    )
    await waitForEditor(app)
    assert.deepEqual(
      host.receipts.map((receipt) => typeof receipt),
      ['string', 'string'],
    )
    assert.deepEqual(host.receipts, ['正文', ''])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender mounts per instance and publishes current text in Zoneless mode', async () => {
  const dom = installDom()
  class Host {
    first = signal('A')
    second = signal('B')
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template:
      '<tr-sender #firstSender="trSender" [modelValue]="first()" /><tr-sender #secondSender="trSender" [modelValue]="second()" />',
  })(Host)

  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const elements = document.querySelectorAll('tr-sender')
    assert.equal(elements.length, 2)
    const first = senderInstance(elements[0])
    const second = senderInstance(elements[1])
    assert.notEqual(first.editor(), second.editor())
    assert.equal(first.content(), 'A')
    assert.equal(first.canSubmit(), true)
    first.editor().commands.insertContent('输入')
    await waitForEditor(app)
    assert.equal(first.getContent(), '输入A')
    assert.equal(second.getContent(), 'B')
    assert.equal(first.content(), '输入A')
    first.editor().commands.clearContent()
    assert.equal(first.content(), '')
    assert.equal(first.canSubmit(), false)
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender applies external values silently and queues them during IME', async () => {
  const dom = installDom()
  class Host {
    value = signal('初始')
    events = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template: '<tr-sender #sender="trSender" [modelValue]="value()" (modelValueChange)="events.push($event)" />',
  })(Host)

  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    host.events.length = 0
    host.value.set('外部值')
    await waitForEditor(app)
    assert.equal(sender.getContent(), '外部值')
    assert.deepEqual(host.events, [])

    const editorElement = document.querySelector('[contenteditable="true"]')
    editorElement.dispatchEvent(new dom.window.CompositionEvent('compositionstart', { bubbles: true, data: '中' }))
    host.value.set('组合结束后的外部值')
    await waitForEditor(app)
    assert.equal(sender.getContent(), '外部值')
    editorElement.dispatchEvent(new dom.window.CompositionEvent('compositionend', { bubbles: true, data: '中' }))
    await new Promise((resolve) => setTimeout(resolve, 10))
    await waitForEditor(app)
    assert.equal(sender.getContent(), '组合结束后的外部值')
    assert.deepEqual(host.events, [])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender observes appended transactions and emits submit and clear actions', async () => {
  const dom = installDom()
  class Host {
    submits = []
    clears = 0
    updates = []
    inputs = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template:
      '<tr-sender #sender="trSender" defaultValue="正文" (submit)="submits.push($event)" (cleared)="clears = clears + 1" (modelValueChange)="updates.push($event)" (input)="inputs.push($event)" />',
  })(Host)

  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const editor = sender.editor()
    editor.registerPlugin(
      new Plugin({
        appendTransaction(transactions, _oldState, newState) {
          if (transactions.some((transaction) => transaction.getMeta('sender-test-append'))) {
            return newState.tr.insertText('追加')
          }
          return null
        },
      }),
    )
    editor.view.dispatch(editor.state.tr.setMeta('sender-test-append', true))
    await waitForEditor(app)
    assert.equal(sender.getContent(), '追加正文')
    assert.deepEqual(host.updates, ['追加正文'])
    assert.deepEqual(host.inputs, ['追加正文'])
    assert.equal(sender.submit(), true)
    assert.deepEqual(host.submits, ['追加正文'])
    sender.clear()
    await waitForEditor(app)
    assert.equal(sender.getContent(), '')
    assert.equal(host.clears, 1)
    assert.deepEqual(host.updates, ['追加正文', ''])
    assert.deepEqual(host.inputs, ['追加正文', ''])
    assert.equal(editor.isDestroyed, false)
  } finally {
    const editor = senderInstance(document.querySelector('tr-sender')).editor()
    app.destroy()
    assert.equal(editor.isDestroyed, true)
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender bridges real Reactive Forms, publishes once and respects form disabled', async () => {
  const dom = installDom()
  class Host {
    control = new FormControl('表单初值')
    updates = []
    inputs = []
    submits = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent, ReactiveFormsModule],
    template:
      '<tr-sender [formControl]="control" (modelValueChange)="updates.push($event)" (input)="inputs.push($event)" (submit)="submits.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const editor = sender.editor()
    assert.equal(sender.content(), '表单初值')
    assert.equal(sender.canSubmit(), true)
    host.control.setValue('外部')
    assert.equal(sender.content(), '外部')
    assert.deepEqual(host.updates, [])
    assert.deepEqual(host.inputs, [])
    // Editing in the same turn as writeValue must publish the new document.
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, '输入')
    assert.equal(host.control.value, '外部输入')
    assert.deepEqual(host.updates, ['外部输入'])
    assert.deepEqual(host.inputs, ['外部输入'])
    editor.view.dom.dispatchEvent(new dom.window.FocusEvent('blur'))
    assert.equal(host.control.touched, true)
    host.control.disable()
    await waitForEditor(app)
    assert.equal(editor.isEditable, false)
    assert.equal(sender.canSubmit(), false)
    assert.equal(sender.submit(), false)
    assert.equal(document.querySelector('[aria-label="Submit"]').disabled, true)
    assert.equal(document.querySelector('[aria-label="Clear"]').disabled, true)
    sender.clear()
    assert.equal(sender.content(), '外部输入')
    assert.deepEqual(host.submits, [])
    host.control.enable()
    await waitForEditor(app)
    assert.equal(editor.isEditable, true)
    assert.equal(sender.canSubmit(), true)
    document.querySelector('[aria-label="Submit"]').click()
    assert.deepEqual(host.submits, ['外部输入'])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Forms writeValue waits for composition and preserves silent delivery', async () => {
  const dom = installDom()
  class Host {
    control = new FormControl('原文')
    events = []
    submits = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent, ReactiveFormsModule],
    template:
      '<tr-sender [formControl]="control" (modelValueChange)="events.push($event)" (submit)="submits.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const element = sender.editor().view.dom
    element.dispatchEvent(new dom.window.CompositionEvent('compositionstart', { bubbles: true }))
    host.control.setValue('外部甲')
    host.control.setValue('外部乙')
    assert.equal(sender.content(), '原文')
    element.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }),
    )
    assert.deepEqual(host.submits, [])
    element.dispatchEvent(new dom.window.CompositionEvent('compositionend', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 10))
    await waitForEditor(app)
    assert.equal(sender.content(), '外部乙')
    assert.equal(host.control.value, '外部乙')
    assert.deepEqual(host.events, [])
    element.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    assert.deepEqual(host.submits, ['外部乙'])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender buttons and Enter use current document, loading cancels and clear updates once', async () => {
  const dom = installDom()
  class Host {
    loading = signal(false)
    disabled = signal(false)
    submitDisabled = signal(false)
    events = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template: `<tr-sender [loading]="loading()" [disabled]="disabled()" [submitDisabled]="submitDisabled()" [maxLength]="2" (submit)="events.push(['submit', $event])" (cancel)="events.push(['cancel'])" (modelValueChange)="events.push(['update', $event])" (input)="events.push(['input', $event])" (cleared)="events.push(['clear'])" />`,
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const editor = sender.editor()
    assert.equal(sender.canSubmit(), false)
    editor.commands.setContent('三个字')
    assert.equal(sender.canSubmit(), false)
    assert.equal(sender.submit(), false)
    editor.commands.setContent('正文')
    assert.equal(sender.canSubmit(), true)
    await waitForEditor(app)
    host.events.length = 0
    document.querySelector('[aria-label="Submit"]').click()
    editor.view.dom.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
    assert.deepEqual(host.events, [
      ['submit', '正文'],
      ['submit', '正文'],
    ])
    host.disabled.set(true)
    await waitForEditor(app)
    assert.equal(sender.submit(), false)
    assert.equal(sender.canSubmit(), false)
    assert.equal(document.querySelector('[aria-label="Clear"]').disabled, true)
    host.loading.set(true)
    await waitForEditor(app)
    document.querySelector('[aria-label="Cancel"]').click()
    assert.deepEqual(host.events.at(-1), ['cancel'])
    assert.equal(sender.content(), '正文')
    host.submitDisabled.set(true)
    await waitForEditor(app)
    const eventCount = host.events.length
    document.querySelector('[aria-label="Cancel"]').click()
    assert.equal(host.events.length, eventCount)
    host.disabled.set(false)
    host.submitDisabled.set(false)
    host.loading.set(false)
    await waitForEditor(app)
    host.events.length = 0
    document.querySelector('[aria-label="Clear"]').click()
    assert.equal(sender.content(), '')
    assert.equal(sender.canSubmit(), false)
    assert.deepEqual(host.events, [['update', ''], ['input', ''], ['clear']])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender destroys pending composition work without affecting another instance', async () => {
  const dom = installDom()
  class Host {
    mounted = signal(true)
    value = signal('A')
    updates = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template:
      '@if (mounted()) { <tr-sender [modelValue]="value()" (modelValueChange)="updates.push($event)" /> } <tr-sender defaultValue="B" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const elements = document.querySelectorAll('tr-sender')
    const first = senderInstance(elements[0])
    const second = senderInstance(elements[1])
    const editor = first.editor()
    editor.view.dom.dispatchEvent(new dom.window.CompositionEvent('compositionstart', { bubbles: true }))
    host.value.set('pending')
    await waitForEditor(app)
    editor.view.dom.dispatchEvent(new dom.window.CompositionEvent('compositionend', { bubbles: true }))
    host.mounted.set(false)
    await waitForEditor(app)
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(editor.isDestroyed, true)
    assert.equal(first.editor(), null)
    assert.equal(second.editor().isDestroyed, false)
    assert.equal(second.content(), 'B')
    assert.deepEqual(host.updates, [])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Sender matches Vue submit and newline shortcut matrix and updates mode ARIA', async () => {
  const dom = installDom()
  class Host {
    mode = signal('single')
    shortcut = signal('enter')
    submits = []
    updates = []
  }
  Component({
    selector: 'app-sender-test',
    imports: [TrSenderComponent],
    template:
      '<tr-sender [mode]="mode()" [submitType]="shortcut()" (submit)="submits.push($event)" (modelValueChange)="updates.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await waitForEditor(app)
    const host = app.components[0].instance
    const sender = senderInstance(document.querySelector('tr-sender'))
    const editor = sender.editor()
    editor.commands.setContent('a')
    editor.commands.clearContent()
    assert.deepEqual(host.updates, ['a', ''])
    for (const [shortcut, newlineModifiers, submitModifiers] of [
      ['enter', { shiftKey: true }, {}],
      ['enter', { ctrlKey: true }, {}],
      ['enter', { metaKey: true }, {}],
      ['ctrlEnter', {}, { ctrlKey: true }],
      ['ctrlEnter', {}, { metaKey: true }],
      ['shiftEnter', {}, { shiftKey: true }],
    ]) {
      host.mode.set('multiple')
      host.shortcut.set(shortcut)
      await waitForEditor(app)
      assert.equal(editor.view.dom.getAttribute('aria-multiline'), 'true')
      host.mode.set('single')
      await waitForEditor(app)
      assert.equal(sender.currentMode(), 'single')
      assert.equal(editor.view.dom.getAttribute('aria-multiline'), 'false')
      editor.commands.setContent('正文')
      editor.commands.setTextSelection(3)
      host.submits.length = 0
      editor.view.dom.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', { key: 'Enter', ...newlineModifiers, bubbles: true, cancelable: true }),
      )
      await waitForEditor(app)
      assert.equal(editor.state.doc.childCount, 2, shortcut + ' inserts a paragraph')
      assert.equal(sender.currentMode(), 'multiple')
      assert.equal(editor.view.dom.getAttribute('aria-multiline'), 'true')
      assert.deepEqual(host.submits, [])
      const text = editor.getText()
      editor.view.dom.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', { key: 'Enter', ...submitModifiers, bubbles: true, cancelable: true }),
      )
      assert.deepEqual(host.submits, [text])
      const beforeComposition = JSON.stringify(editor.getJSON())
      editor.view.dom.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', {
          key: 'Enter',
          keyCode: 229,
          ...submitModifiers,
          bubbles: true,
          cancelable: true,
        }),
      )
      assert.deepEqual(host.submits, [text])
      assert.equal(JSON.stringify(editor.getJSON()), beforeComposition)
    }
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})
