import type { Page } from '@playwright/test'
import { expect, openScenario, test } from './helpers/harness'

async function events(page: Page): Promise<unknown[][]> {
  return JSON.parse(await page.getByTestId('business-events').innerText())
}

test.beforeEach(async ({ page }) => openScenario(page, 'sender-business'))

test('file selection registers the current payload and removal updates eligibility', async ({ page }) => {
  const sender = page.getByRole('region', { name: 'Business sender A' })
  const chooser = page.waitForEvent('filechooser')
  await sender.getByRole('button', { name: 'Choose attachment' }).click()
  await (await chooser).setFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('note') })
  await expect(sender.getByText('note.txt', { exact: true })).toBeVisible()
  await sender.locator('[contenteditable="true"]').press('Enter')
  await expect.poll(async () => (await events(page)).filter(([name]) => name === 'submit').length).toBe(1)
  const submission = (await events(page)).find(([name]) => name === 'submit')
  expect(submission).toHaveLength(4)
  expect(submission?.[1]).toBe('')
  expect(submission?.[3]).toMatchObject({
    externalPayloads: [{ source: 'attachments', payload: [{ id: 'note.txt', name: 'note.txt' }] }],
  })
  await sender.getByText('note.txt', { exact: true }).hover()
  await sender.getByRole('button', { name: '移除文件' }).click()
  await expect
    .poll(async () => (await events(page)).slice(-2))
    .toEqual([
      ['remove', 'note.txt'],
      ['items', []],
    ])
  await sender.locator('[contenteditable="true"]').press('Enter')
  await expect.poll(async () => (await events(page)).filter(([name]) => name === 'submit').length).toBe(1)
})

test('registered content stays with its Sender and is released on unmount', async ({ page }) => {
  const first = page.getByRole('region', { name: 'Business sender A' })
  const second = page.getByRole('region', { name: 'Business sender B' })
  const chooser = page.waitForEvent('filechooser')
  await first.getByRole('button', { name: 'Choose attachment' }).click()
  await (await chooser).setFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('note') })
  await second.locator('[contenteditable="true"]').fill('other')
  await second.locator('[contenteditable="true"]').press('Enter')
  await expect
    .poll(async () => (await events(page)).filter(([name]) => name === 'submit B').map(([name, text]) => [name, text]))
    .toEqual([['submit B', 'other']])
  await page.getByRole('button', { name: 'Unmount A' }).click()
  await expect(first).toHaveCount(0)
  await second.locator('[contenteditable="true"]').fill('again')
  await second.locator('[contenteditable="true"]').press('Enter')
  await expect
    .poll(async () => (await events(page)).filter(([name]) => name === 'submit B').map(([name, text]) => [name, text]))
    .toEqual([
      ['submit B', 'other'],
      ['submit B', 'again'],
    ])
})

test('voice recovers after an error and delivers final text', async ({ page }) => {
  const sender = page.getByRole('region', { name: 'Business sender A' })
  const editor = sender.locator('[contenteditable="true"]')
  const voice = sender.getByRole('group', { name: 'Voice action' }).getByRole('button')
  await editor.fill('草稿')
  await editor.press('End')
  await voice.click()
  await page.getByRole('button', { name: 'Speech error' }).click()
  await expect(editor).toHaveText('草稿')
  await voice.click()
  await page.getByRole('button', { name: 'Speech final' }).click()
  await page.getByRole('button', { name: 'Speech end' }).click()
  await expect(editor).toHaveText('草稿语音')
  await expect
    .poll(async () =>
      (await events(page)).filter(([name]) => ['start', 'error', 'final', 'end'].includes(String(name))),
    )
    .toEqual([['start'], ['error', 'denied'], ['start'], ['final', '语音'], ['end']])
  await editor.press('Enter')
  await expect.poll(async () => (await events(page)).find(([name]) => name === 'submit')?.[1]).toBe('草稿语音 ')
})
