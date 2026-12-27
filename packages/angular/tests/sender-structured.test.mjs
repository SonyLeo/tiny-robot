import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import '@angular/compiler'
import { Component, getDebugNode, getPlatform, provideZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { TrSenderComponent, mention, suggestion, template } from '../dist/fesm2022/opentiny-tiny-robot-angular.mjs'

function installDom() {
  const dom = new JSDOM('<app-structured-test></app-structured-test>', { url: 'https://example.test' })
  for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver'])
    globalThis[key] = key === 'window' ? dom.window : key === 'document' ? dom.window.document : dom.window[key]
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window)
  globalThis.requestAnimationFrame = (callback) => dom.window.setTimeout(callback, 0)
  globalThis.cancelAnimationFrame = (handle) => dom.window.clearTimeout(handle)
  Object.defineProperty(dom.window.Range.prototype, 'getClientRects', { configurable: true, value: () => [] })
  Object.defineProperty(dom.window.Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new dom.window.DOMRect(),
  })
  return dom
}

async function stable(app) {
  await app.whenStable()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await app.whenStable()
}

test('Angular native NodeViews submit ordered data and clean up an open popup', async () => {
  const dom = installDom()
  class Host {
    extensions = [mention([{ label: 'Ada', value: 'engineer' }]), template([])]
    receipts = []
  }
  Component({
    selector: 'app-structured-test',
    imports: [TrSenderComponent],
    template: '<tr-sender [extensions]="extensions" (structuredSubmit)="receipts.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    const editor = sender.editor()
    editor.commands.setTemplateData([
      { type: 'text', content: 'Use ' },
      { type: 'block', content: 'notes' },
      { type: 'text', content: ' with ' },
      { type: 'select', content: '', placeholder: 'Choose model', options: [{ label: 'Fast model', value: 'fast' }] },
    ])
    await stable(app)
    assert.equal(document.querySelector('[data-node-view-content]').textContent, 'notes')
    document.querySelector('.template-select__trigger').click()
    await stable(app)
    document.querySelector('[role="option"]').click()
    await stable(app)
    sender.submit()
    assert.deepEqual(app.components[0].instance.receipts, [
      {
        text: 'Use notes with fast',
        structuredData: [
          { type: 'text', content: 'Use ' },
          { type: 'block', content: 'notes' },
          { type: 'text', content: ' with ' },
          { type: 'select', content: 'fast' },
        ],
      },
    ])
    editor.commands.clearContent()
    editor.commands.insertContent('@')
    await stable(app)
    assert.equal(document.querySelector('.mention-item').textContent.trim(), 'Ada')
  } finally {
    app.destroy()
    assert.equal(document.querySelector('.mention-list'), null)
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Angular suggestion selection has priority over Sender submit', async () => {
  const dom = installDom()
  class Host {
    extensions = [suggestion([{ content: 'Java' }])]
    receipts = []
  }
  Component({
    selector: 'app-structured-test',
    imports: [TrSenderComponent],
    template: '<tr-sender [extensions]="extensions" (submit)="receipts.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    sender.setContent('Ja')
    await stable(app)
    sender
      .editor()
      .view.dom.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true, cancelable: true }),
      )
    await stable(app)
    assert.equal(sender.getContent(), 'Java')
    assert.deepEqual(app.components[0].instance.receipts, [])
    sender.submit()
    assert.deepEqual(app.components[0].instance.receipts, ['Java'])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Angular mention-only drafts submit without counting labels and disabled select closes', async () => {
  const dom = installDom()
  class Host {
    extensions = [mention([]), template([])]
    receipts = []
  }
  Component({
    selector: 'app-structured-test',
    imports: [TrSenderComponent],
    template: '<tr-sender [extensions]="extensions" [maxLength]="1" (structuredSubmit)="receipts.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    sender.editor().commands.insertMention({ label: 'Long display name', value: 'id' })
    await stable(app)
    assert.equal(sender.canSubmit(), true)
    assert.equal(sender.hasEditorContent(), true)
    sender.submit()
    assert.deepEqual(app.components[0].instance.receipts[0], {
      text: '@Long display name',
      structuredData: [{ type: 'mention', content: 'Long display name', value: 'id' }],
    })
    sender.editor().commands.clearContent()
    sender.editor().commands.insertTemplateSelect({ placeholder: 'Pick', options: [{ label: 'One', value: '1' }] })
    await stable(app)
    document.querySelector('.template-select__trigger').click()
    await stable(app)
    assert.ok(document.querySelector('[role="option"]'))
    sender.setDisabledState(true)
    await stable(app)
    assert.equal(document.querySelector('[role="option"]'), null)
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('Angular template keyboard selection updates Zoneless ARIA and Enter without highlight closes', async () => {
  const dom = installDom()
  class Host {
    extensions = [template([])]
    receipts = []
  }
  Component({
    selector: 'app-structured-test',
    imports: [TrSenderComponent],
    template: '<tr-sender [extensions]="extensions" (submit)="receipts.push($event)" />',
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    sender.editor().commands.insertTemplateSelect({ placeholder: 'Pick', options: [{ label: 'One', value: '1' }] })
    await stable(app)
    const trigger = document.querySelector('.template-select__trigger')
    const editor = sender.editor().view.dom
    const key = (value, isComposing = false) =>
      editor.dispatchEvent(
        new dom.window.KeyboardEvent('keydown', { key: value, isComposing, bubbles: true, cancelable: true }),
      )
    trigger.click()
    await stable(app)
    key('Enter')
    await stable(app)
    assert.equal(document.querySelector('[role="option"]'), null)
    trigger.click()
    await stable(app)
    key('ArrowDown')
    await stable(app)
    assert.equal(document.querySelector('[role="option"]').getAttribute('aria-selected'), 'true')
    key('Enter', true)
    await stable(app)
    assert.ok(document.querySelector('[role="option"]'))
    key('Enter')
    await stable(app)
    assert.equal(document.querySelector('[role="option"]'), null)
    assert.equal(trigger.textContent.trim(), 'One')
    assert.deepEqual(app.components[0].instance.receipts, [])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})
