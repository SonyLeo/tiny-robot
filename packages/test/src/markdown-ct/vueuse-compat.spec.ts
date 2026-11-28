import { expect, test } from '@playwright/experimental-ct-vue'
import type { ElementHandle, Locator, Page } from '@playwright/test'
import VueUseCompatStory from './VueUseCompat.story.vue'

const openFileChooser = async (page: Page, action: () => Promise<void>) => {
  const chooserPromise = page.waitForEvent('filechooser')
  await action()
  const chooser = await chooserPromise
  const input = await chooser.element()
  return input
}

const readFileInput = (input: ElementHandle) =>
  input.evaluate((element) => {
    const fileInput = element as HTMLInputElement
    return {
      accept: fileInput.accept,
      multiple: fileInput.multiple,
      value: fileInput.value,
    }
  })

const installListenerProbe = async (component: Locator) => {
  await component.evaluate(() => {
    type ListenerRecord = {
      element: Element
      type: string
      handler: EventListenerOrEventListenerObject | null
    }
    const records = { added: [] as ListenerRecord[], removed: [] as ListenerRecord[] }
    const originalAdd = EventTarget.prototype.addEventListener
    const originalRemove = EventTarget.prototype.removeEventListener
    EventTarget.prototype.addEventListener = function (type, handler, options) {
      if (this instanceof Element && this.classList.contains('tr-suggestion-pills__item')) {
        records.added.push({ element: this, type, handler })
      }
      return originalAdd.call(this, type, handler, options)
    }
    EventTarget.prototype.removeEventListener = function (type, handler, options) {
      if (this instanceof Element && this.classList.contains('tr-suggestion-pills__item')) {
        records.removed.push({ element: this, type, handler })
      }
      return originalRemove.call(this, type, handler, options)
    }
    ;(window as Window & { __listenerProbe?: typeof records }).__listenerProbe = records
  })
}

const readListenerProbe = (component: Locator) =>
  component.evaluate(() => {
    type ListenerRecord = {
      element: Element
      type: string
      handler: EventListenerOrEventListenerObject | null
    }
    const records = (window as Window & { __listenerProbe?: { added: ListenerRecord[]; removed: ListenerRecord[] } })
      .__listenerProbe
    const added = records?.added || []
    const removed = records?.removed || []
    return {
      added: added.length,
      removed: removed.length,
      identityMatches: removed.every((removedRecord) =>
        added.some(
          (addedRecord) =>
            addedRecord.element === removedRecord.element &&
            addedRecord.type === removedRecord.type &&
            addedRecord.handler === removedRecord.handler,
        ),
      ),
    }
  })

const readListenerProbeFromPage = (page: Page) =>
  page.evaluate(() => {
    type ListenerRecord = {
      element: Element
      type: string
      handler: EventListenerOrEventListenerObject | null
    }
    const records = (window as Window & { __listenerProbe?: { added: ListenerRecord[]; removed: ListenerRecord[] } })
      .__listenerProbe
    const added = records?.added || []
    const removed = records?.removed || []
    return {
      added: added.length,
      removed: removed.length,
      identityMatches: removed.every((removedRecord) =>
        added.some(
          (addedRecord) =>
            addedRecord.element === removedRecord.element &&
            addedRecord.type === removedRecord.type &&
            addedRecord.handler === removedRecord.handler,
        ),
      ),
    }
  })

test.describe('VueUse 11 compatibility contracts', () => {
  test('preserves upload props for button clicks and exposed open overrides', async ({ mount, page }) => {
    const component = await mount(VueUseCompatStory, {
      props: { accept: '.png', multiple: true, reset: true },
    })
    await expect(component.locator('.tr-action-button')).toHaveCount(1)
    const button = component.locator('.tr-action-button')
    let input = await openFileChooser(page, () => button.click())
    await expect.poll(() => readFileInput(input)).toEqual({ accept: '.png', multiple: true, value: '' })

    input = await openFileChooser(page, () => component.getByTestId('open-with-override').click())
    await expect.poll(() => readFileInput(input)).toEqual({ accept: 'text/plain', multiple: false, value: '' })

    const selectedChooserPromise = page.waitForEvent('filechooser')
    await component.getByTestId('open-with-override').click()
    const selectedChooser = await selectedChooserPromise
    await selectedChooser.setFiles({ name: 'selected.txt', mimeType: 'text/plain', buffer: Buffer.from('selected') })

    input = await openFileChooser(page, () => component.getByTestId('open-with-props').click())
    await expect.poll(() => readFileInput(input)).toEqual({ accept: '.png', multiple: true, value: '' })

    await component.update({ props: { accept: '.pdf', multiple: false, reset: false } })
    input = await openFileChooser(page, () => component.getByTestId('open-with-props').click())
    await expect.poll(() => readFileInput(input)).toEqual({ accept: '.pdf', multiple: false, value: '' })

    await component.update({ props: { disabled: true } })
    await expect(component.locator('.tr-action-button')).toBeDisabled()
    const disabledChooser = page.waitForEvent('filechooser', { timeout: 500 })
    await button.click({ force: true })
    await expect(disabledChooser).rejects.toThrow()
    const disabledOpenChooser = page.waitForEvent('filechooser', { timeout: 500 })
    await component.getByTestId('open-with-props').click()
    await expect(disabledOpenChooser).resolves.toBeDefined()

    await component.update({ props: { disabled: false } })
    input = await openFileChooser(page, () => button.press('Enter'))
    await expect.poll(() => readFileInput(input)).toEqual({ accept: '.pdf', multiple: false, value: '' })
  })

  test('updates auto-scroll event types and removes listeners from replaced and unmounted items', async ({
    mount,
    page,
  }) => {
    const component = await mount(VueUseCompatStory, { props: { items: ['one', 'two'] } })
    await installListenerProbe(component)
    await component.update({ props: { autoScrollOn: 'click' } })
    const firstItem = component.locator('.tr-suggestion-pills__item').first()
    await expect.poll(() => readListenerProbe(component)).toMatchObject({ added: 2, removed: 0 })

    const setGeometry = async () =>
      page.evaluate(() => {
        const target = document.querySelector('.tr-suggestion-pills__container') as HTMLElement
        Object.defineProperties(target, {
          clientWidth: { configurable: true, value: 40 },
          scrollLeft: { configurable: true, value: 0, writable: true },
        })
        Object.defineProperties(target.firstElementChild!, {
          offsetLeft: { configurable: true, value: 100 },
          offsetWidth: { configurable: true, value: 40 },
        })
        ;(window as Window & { __scrollCalls?: number }).__scrollCalls ??= 0
        target.scrollTo = () => {
          ;(window as Window & { __scrollCalls?: number }).__scrollCalls!++
        }
      })
    await setGeometry()
    await firstItem.click()
    await expect.poll(() => page.evaluate(() => (window as Window & { __scrollCalls?: number }).__scrollCalls)).toBe(1)

    const oldItem = await firstItem.elementHandle()
    await component.update({ props: { items: ['replacement', 'two'] } })
    await expect.poll(() => readListenerProbe(component)).toMatchObject({ added: 5, removed: 3 })
    await oldItem?.evaluate((element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    await expect.poll(() => page.evaluate(() => (window as Window & { __scrollCalls?: number }).__scrollCalls)).toBe(1)

    await component.update({ props: { autoScrollOn: 'mouseenter' } })
    await expect.poll(() => readListenerProbe(component)).toMatchObject({ added: 7, removed: 5 })
    await setGeometry()
    const activeItem = component.locator('.tr-suggestion-pills__item').first()
    await activeItem.dispatchEvent('mouseenter')
    await expect.poll(() => page.evaluate(() => (window as Window & { __scrollCalls?: number }).__scrollCalls)).toBe(2)

    await component.update({ props: { autoScrollOn: undefined } })
    await expect.poll(() => readListenerProbe(component)).toMatchObject({ removed: 7, identityMatches: true })
    await activeItem.dispatchEvent('mouseenter')
    await expect.poll(() => page.evaluate(() => (window as Window & { __scrollCalls?: number }).__scrollCalls)).toBe(2)

    await component.update({ props: { autoScrollOn: 'mouseenter' } })
    await expect.poll(() => readListenerProbe(component)).toMatchObject({ added: 9, removed: 7 })
    const retainedItem = await activeItem.elementHandle()
    await component.unmount()
    await expect.poll(() => readListenerProbeFromPage(page)).toMatchObject({ removed: 9, identityMatches: true })
    await retainedItem?.evaluate((element) => element.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true })))
  })
})
