import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import '@angular/compiler'
import { Component, getDebugNode, getPlatform, provideZonelessChangeDetection, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import {
  TrSenderComponent,
  TrAttachmentsComponent,
  TrUploadButtonComponent,
  TrVoiceButtonComponent,
} from '../dist/fesm2022/opentiny-tiny-robot-angular.mjs'
function installDom() {
  const dom = new JSDOM('<app-business-test></app-business-test>', { url: 'https://example.test' })
  for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'File'])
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

test('attachments register, remove in order and reappear when parent sends its decision', async () => {
  const dom = installDom()
  class Host {
    files = signal([{ id: 'one', url: '/one.pdf', name: 'one.pdf' }])
    events = []
    submissions = []
  }
  Component({
    selector: 'app-business-test',
    imports: [TrSenderComponent, TrAttachmentsComponent],
    template: `<tr-sender (structuredSubmit)="submissions.push($event)"><tr-attachments [items]="files()" (remove)="events.push('remove')" (itemsChange)="events.push('update')" /></tr-sender>`,
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const host = app.components[0].instance
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    assert.equal(sender.canSubmit(), true)
    sender.submit()
    assert.equal(host.submissions[0].extra.externalPayloads[0].payload[0].name, 'one.pdf')
    document.querySelector('[aria-label="移除文件"]').click()
    await stable(app)
    assert.deepEqual(host.events, ['remove', 'update'])
    assert.equal(sender.canSubmit(), false)
    host.files.set([{ id: 'one', url: '/one.pdf', name: 'one.pdf' }])
    await stable(app)
    assert.match(document.body.textContent, /one.pdf/)
    assert.equal(sender.canSubmit(), true)
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})

test('voice preserves external edits and accepts tail callbacks; upload validates maxCount', async () => {
  const dom = installDom()
  let callbacks
  let stops = 0
  class Host {
    config = {
      autoReplace: true,
      customHandler: {
        isSupported: () => true,
        start: (next) => {
          callbacks = next
          next.onStart()
        },
        stop: () => {
          stops++
        },
      },
    }
    finals = []
    errors = []
  }
  Component({
    selector: 'app-business-test',
    imports: [TrSenderComponent, TrVoiceButtonComponent, TrUploadButtonComponent],
    template: `<tr-sender defaultValue="draft"><tr-voice-button [speechConfig]="config" (speechFinal)="finals.push($event)" /><tr-upload-button [maxCount]="1" (error)="errors.push($event)" /></tr-sender>`,
  })(Host)
  const app = await bootstrapApplication(Host, { providers: [provideZonelessChangeDetection()] })
  try {
    await stable(app)
    const host = app.components[0].instance
    const sender = getDebugNode(document.querySelector('tr-sender')).componentInstance
    const upload = getDebugNode(document.querySelector('tr-upload-button')).componentInstance
    upload.change({ target: { files: [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')], value: '' } })
    assert.equal(host.errors.length, 1)
    document.querySelector('[aria-label="Voice"]').click()
    await stable(app)
    callbacks.onFinal('first')
    assert.equal(sender.getContent(), 'first')
    sender.setContent('manual')
    callbacks.onFinal('later')
    assert.equal(sender.getContent(), 'manual')
    document.querySelector('[aria-label="Voice"]').click()
    await stable(app)
    assert.equal(stops, 1)
    callbacks.onFinal('tail')
    assert.equal(sender.getContent(), 'manual')
    assert.deepEqual(host.finals, ['first', 'later', 'tail'])
  } finally {
    app.destroy()
    getPlatform()?.destroy()
    dom.window.close()
  }
})
