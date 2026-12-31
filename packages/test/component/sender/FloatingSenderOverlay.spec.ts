import { expect, test } from '@playwright/experimental-ct-vue'
import FloatingSenderOverlayFixture from './FloatingSenderOverlay.fixture.vue'

test.describe('Sender popups in floating Layout', () => {
  for (const type of ['mention', 'suggestion'] as const) {
    test(`${type} popup mounts in the floating overlay host and remains interactive`, async ({ mount, page }) => {
      await mount(FloatingSenderOverlayFixture, { props: { type } })
      const editor = page.locator('.tiptap')
      const surface = page.locator('[data-tr-layout-mode="floating"]')
      const host = surface.locator('[data-tr-floating-overlay-host]')
      const popup = page.locator(type === 'mention' ? '.mention-list' : '.suggestion-list')

      await surface.evaluate((element) => element.setAttribute('data-tr-color-mode', 'dark'))
      await editor.fill(type === 'mention' ? '@' : 'E')
      await expect(popup).toBeVisible()
      await expect
        .poll(() => popup.evaluate((element) => element.parentElement?.hasAttribute('data-tr-floating-overlay-host')))
        .toBe(true)
      await expect(popup).toHaveCSS('pointer-events', 'auto')
      await expect(host).toHaveCSS('pointer-events', 'none')
      await expect(editor).toHaveCSS('color', 'rgb(230, 230, 230)')
      await expect(popup).toHaveCSS('background-color', 'rgb(51, 51, 51)')
      await expect(popup).toHaveCSS('z-index', type === 'mention' ? '1000' : '2000')

      await popup.locator(type === 'mention' ? '.mention-item' : '.suggestion-list__item').click()
      await expect(popup).toHaveCount(0)
      await expect(editor).toContainText(type === 'mention' ? 'Alice' : 'ECS')
    })
  }

  for (const mode of ['normal', 'floating'] as const) {
    test(`narrow viewport keeps the ${mode} Suggestion popup inside the screen`, async ({ mount, page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await mount(FloatingSenderOverlayFixture, { props: { type: 'suggestion', mode } })
      const editor = page.getByTestId('sender-editor').locator('[contenteditable="true"]')
      const option = page.getByText('ECS', { exact: true })

      await editor.fill('E')
      await expect
        .poll(() =>
          option.evaluate((element) => {
            const { left, right } = element.closest('.tr-sender-suggestion-list')!.getBoundingClientRect()
            return [Math.floor(left), Math.ceil(right)]
          }),
        )
        .toEqual([8, 367])
      await option.click()
      await expect(page.getByTestId('content')).toHaveText('ECS')
    })
  }

  test('narrow viewport keeps a long Mention option inside the screen', async ({ mount, page }) => {
    await page.setViewportSize({ width: 300, height: 812 })
    const mentionLabel = 'Alice '.repeat(24).trim()
    await mount(FloatingSenderOverlayFixture, { props: { type: 'mention', mode: 'normal', mentionLabel } })
    const editor = page.getByTestId('sender-editor').locator('[contenteditable="true"]')
    const option = page.getByRole('button', { name: mentionLabel })

    await editor.fill('@')
    await expect
      .poll(() =>
        option.evaluate((element) => {
          const { left, right } = element.parentElement!.getBoundingClientRect()
          return [Math.floor(left), Math.ceil(right)]
        }),
      )
      .toEqual([8, 292])
    await option.click()
    await expect(editor).toContainText(mentionLabel)
  })

  test('moves an open popup when Layout switches between normal and floating modes', async ({ mount, page }) => {
    const component = await mount(FloatingSenderOverlayFixture, { props: { type: 'suggestion', mode: 'normal' } })
    const editor = page.locator('.tiptap')
    const popup = page.locator('.suggestion-list')

    await editor.fill('E')
    await expect(popup).toBeVisible()
    await expect.poll(() => popup.evaluate((element) => element.parentElement === document.body)).toBe(true)

    await component.getByTestId('toggle-mode').click()
    await expect
      .poll(() => popup.evaluate((element) => element.parentElement?.hasAttribute('data-tr-floating-overlay-host')))
      .toBe(true)

    await component.getByTestId('toggle-mode').click()
    await expect.poll(() => popup.evaluate((element) => element.parentElement === document.body)).toBe(true)
  })

  test('tracks an outer Layout mode change through a nested normal Layout', async ({ mount, page }) => {
    const component = await mount(FloatingSenderOverlayFixture, { props: { type: 'suggestion', nested: true } })
    const editor = page.locator('.tiptap')
    const popup = page.locator('.suggestion-list')

    await editor.fill('E')
    await expect(popup).toBeVisible()
    await expect
      .poll(() => popup.evaluate((element) => element.parentElement?.hasAttribute('data-tr-floating-overlay-host')))
      .toBe(true)

    await component.getByTestId('toggle-mode').click()
    await expect.poll(() => popup.evaluate((element) => element.parentElement === document.body)).toBe(true)

    await component.getByTestId('toggle-mode').click()
    await expect
      .poll(() => popup.evaluate((element) => element.parentElement?.hasAttribute('data-tr-floating-overlay-host')))
      .toBe(true)
  })
})
