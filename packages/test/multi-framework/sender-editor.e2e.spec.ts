import type { Page } from '@playwright/test'
import { dispatchCompositionEvent, pressComposingKey } from '../helpers/ime'
import { expect, openScenario, test } from './helpers/harness'

function editor(page: Page, instance: 'A' | 'B') {
  return page.getByRole('region', { name: 'Sender ' + instance }).locator('[contenteditable="true"]')
}

async function receipts(page: Page) {
  const events: { instance: string; event: string; args: unknown[] }[] = JSON.parse(
    await page.getByTestId('sender-events').innerText(),
  )
  return events.map(({ instance, event, args }) => [instance, event, args[0]])
}

test('SE-06 publishes a single edit, guards composing Enter and submits the current draft once', async ({ page }) => {
  await openScenario(page, 'sender')
  const first = editor(page, 'A')
  await expect(first).toHaveAttribute('enterkeyhint', 'send')
  await first.focus()
  await dispatchCompositionEvent(first, 'compositionstart', '你好')
  await page.keyboard.insertText('你好')
  await pressComposingKey(first, 'Enter')
  await expect(first).toHaveText('你好')
  await dispatchCompositionEvent(first, 'compositionend', '你好')
  await expect.poll(() => receipts(page)).toEqual([['A', 'input', '你好']])
  await first.press('Enter')
  await expect
    .poll(() => receipts(page))
    .toEqual([
      ['A', 'input', '你好'],
      ['A', 'submit', '你好'],
    ])
  await expect(first).toHaveText('你好')
})

test('SE-07 defers silent external writes through composition and keeps instances isolated', async ({ page }) => {
  await openScenario(page, 'sender', { theme: 'dark' })
  const first = editor(page, 'A')
  const second = editor(page, 'B')
  await second.fill('独立草稿')
  await first.focus()
  await dispatchCompositionEvent(first, 'compositionstart', '中')
  await page.getByRole('button', { name: 'Set A draft' }).dispatchEvent('click')
  await expect(first).toBeEmpty()
  await dispatchCompositionEvent(first, 'compositionend', '中')
  await expect(first).toHaveText('最新草稿')
  await page.getByRole('button', { name: 'Unmount A' }).click()
  await expect(first).toHaveCount(0)
  await second.press('Enter')
  await page.getByRole('button', { name: 'Mount A', exact: true }).click()
  await expect(first).toHaveText('最新草稿')
  await first.press('Enter')
  await expect
    .poll(() => receipts(page))
    .toEqual([
      ['B', 'submit', '独立草稿'],
      ['A', 'submit', '最新草稿'],
    ])
})
