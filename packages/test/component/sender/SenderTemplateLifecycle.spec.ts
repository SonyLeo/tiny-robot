import { expect, test } from '@playwright/experimental-ct-vue'
import SenderTemplateLifecycleFixture from './fixtures/SenderTemplateLifecycle.fixture.vue'

function calls(apply: number) {
  return JSON.stringify({ apply, lateCommands: 0, lateFocus: 0 })
}

test.describe('Sender template lifecycle', () => {
  for (const [host, parent] of [
    ['body', 'body'],
    ['custom', '#sender-lifecycle-target'],
    ['floating', '[data-tr-floating-overlay-host]'],
    ['shadow', '[data-testid="lifecycle-shadow"]'],
  ] as const) {
    test(`reuses the same template Ref after unmounting an open menu in ${host}`, async ({ mount, page }, testInfo) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      const fixture = await mount(SenderTemplateLifecycleFixture, { props: { host } })
      const control = (name: string) => fixture.getByTestId(name)
      const a = page.getByTestId('sender-a')
      const b = page.getByTestId('sender-b')
      const menu = page.locator('.template-select__dropdown')
      let content = '初始'

      for (let round = 1; round <= 3; round++) {
        await control('toggle-a').click()
        await expect(a.locator('.ProseMirror')).toContainText(content)
        await expect(control('calls-a')).toHaveText(calls(round))
        await a.locator('.template-select__trigger').click()
        await expect(menu).toBeVisible()
        expect(await menu.evaluate((element, selector) => element.parentElement?.matches(selector), parent)).toBe(true)

        await control('toggle-a').click()
        await expect(a).toHaveCount(0)
        await expect(menu).toHaveCount(0)
        await control('replace').click()
        content += '新'
        await control('flush').click()
        await expect(control('flushed')).toHaveText(String(round))
        await expect(control('calls-a')).toHaveText(calls(round))

        await control('toggle-b').click()
        const editor = b.locator('.ProseMirror')
        await expect(editor).toContainText(content)
        await expect(control('calls-b')).toHaveText(calls(round * 3 - 2))
        await control('replace').click()
        content += '新'
        await expect(editor).toContainText(content)
        await expect(editor).toBeFocused()
        await expect(control('calls-b')).toHaveText(calls(round * 3 - 1))
        await control('edit-option').click()
        await expect(control('calls-b')).toHaveText(calls(round * 3))
        await expect(editor).toBeFocused()
        const trigger = b.locator('.template-select__trigger')
        await trigger.click()
        await expect(menu.getByText('深度修改', { exact: true })).toBeVisible()
        if (round === 1) {
          const bounds = await menu.evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return {
              x,
              y,
              width,
              height,
              viewport: { width: innerWidth, height: innerHeight },
              colorScheme: getComputedStyle(element).colorScheme,
              hit: element.ownerDocument.elementFromPoint(x + width / 2, y + height / 2)?.className,
            }
          })
          await testInfo.attach('menu bounds', { body: JSON.stringify(bounds), contentType: 'application/json' })
        }
        await trigger.press('ArrowDown')
        await trigger.press('Enter')
        await expect(menu).toHaveCount(0)
        await b.getByTestId('sender-submit-button').click()
        await expect(control('last-submit')).toHaveText(
          JSON.stringify([
            content + 'picked',
            [
              { type: 'block', content },
              { type: 'select', content: 'picked' },
            ],
          ]),
        )
        await control('toggle-b').click()
        await expect(b).toHaveCount(0)
      }
      expect(errors).toEqual([])
    })
  }

  test('ignores pending focus after unmount and updates the surviving instance once', async ({ mount, page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const fixture = await mount(SenderTemplateLifecycleFixture, { props: { host: 'body' } })
    const control = (name: string) => fixture.getByTestId(name)
    const a = fixture.getByTestId('sender-a')
    const b = fixture.getByTestId('sender-b')

    await control('toggle-a').click()
    await control('toggle-b').click()
    await expect(control('calls-a')).toHaveText(calls(1))
    await expect(control('calls-b')).toHaveText(calls(1))
    await control('replace-unmount').click()
    await expect(a).toHaveCount(0)
    await expect(control('flushed')).toHaveText('1')
    await expect(control('calls-a')).toHaveText(calls(2))
    await expect(control('calls-b')).toHaveText(calls(2))
    await expect(b.locator('.ProseMirror')).toBeFocused()

    await control('replace').click()
    await expect(b.locator('.ProseMirror')).toContainText('初始新新')
    await expect(control('calls-b')).toHaveText(calls(3))
    await expect(control('calls-a')).toHaveText(calls(2))
    expect(errors).toEqual([])
  })
})
