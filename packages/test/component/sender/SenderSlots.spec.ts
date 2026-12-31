import { expect, test } from '@playwright/experimental-ct-vue'
import SenderSlotsFixture from './fixtures/SenderSlots.fixture.vue'

for (const mode of ['single', 'multiple'] as const) {
  for (const defaultContent of [true, false]) {
    test(`SLOT-08 styles structured content in ${mode} mode with the ${defaultContent ? 'default view' : 'content slot'}`, async ({
      mount,
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      const component = await mount(SenderSlotsFixture, { props: { mode, defaultContent, structured: true } })
      const editor = component.getByTestId('sender-root').locator('[contenteditable="true"][enterkeyhint]')
      const external = component.getByTestId('external-editor')
      const style = expect.configure({ soft: true, timeout: 1000 })

      for (const theme of ['light', 'dark'] as const) {
        const dark = theme === 'dark'
        if (dark) await component.getByRole('button', { name: 'Toggle theme' }).click()
        await expect(component).toHaveAttribute('data-tr-color-mode', theme)
        await component.getByRole('button', { name: 'Insert template' }).click()
        const block = editor.getByTestId('sender-template-field')
        const trigger = editor.getByText('Choose model', { exact: true }).locator('..')
        const boundaries = block.locator('span[contenteditable="false"]')
        await style(block).toHaveCSS('display', 'inline-block')
        expect.soft(await block.evaluate((node) => node.getBoundingClientRect().width)).toBe(32)
        await style(boundaries.first()).toHaveCSS('font-size', '0px')
        await style(boundaries.last()).toHaveCSS('font-size', '0px')
        await style(trigger).toHaveCSS('display', 'inline-flex')
        await style(trigger).toHaveCSS('color', dark ? 'rgb(82, 145, 255)' : 'rgb(20, 118, 255)')
        await expect(external.getByTestId('sender-template-field')).toHaveCSS('display', 'inline')
        await expect(external.getByText('Choose model', { exact: true }).locator('..')).toHaveCSS('display', 'inline')

        await trigger.click()
        await style(trigger).toHaveCSS(
          'background-color',
          dark ? 'rgba(82, 145, 255, 0.25)' : 'rgba(20, 118, 255, 0.2)',
        )
        const option = page.getByText('GPT', { exact: true })
        await expect(option).toBeInViewport()
        await expect(option.locator('..')).toHaveCSS('position', 'fixed')
        await option.click()
        await expect(editor.getByText('GPT', { exact: true })).toBeVisible()

        await component.getByRole('button', { name: 'Clear editor' }).click()
        await editor.pressSequentially('@')
        await style(editor.getByText('@', { exact: true })).toHaveCSS(
          'background-color',
          dark ? 'rgba(82, 145, 255, 0.1)' : 'rgba(20, 118, 255, 0.05)',
        )
        const mentionOption = page.getByText('Alice', { exact: true })
        await expect(mentionOption).toBeInViewport()
        await editor.press('Enter')
        await expect(mentionOption).toHaveCount(0)
        const mention = editor.getByText('@Alice', { exact: true })
        await style(mention).toHaveCSS('padding', '2px 6px')
        await style(mention).toHaveCSS(
          'background-color',
          dark ? 'rgba(82, 145, 255, 0.15)' : 'rgba(20, 118, 255, 0.1)',
        )

        await component.getByRole('button', { name: 'Clear editor' }).click()
        await editor.pressSequentially('EC')
        const completion = editor.getByText('S', { exact: true })
        const tabHint = editor.getByText('TAB', { exact: true })
        await style(completion).toHaveCSS('color', dark ? 'rgb(128, 128, 128)' : 'rgb(153, 153, 153)')
        await style(tabHint).toHaveCSS('border-top-style', 'dashed')
        await editor.press('Tab')
        await expect(editor).toHaveText('ECS')
        await expect(page.getByText('ECS', { exact: true })).toHaveCount(1)
      }
    })
  }
}

test.describe('Sender public slots', () => {
  test('SLOT-01 renders header and prefix in single mode', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'single' } })

    await expect(component.getByTestId('header-slot')).toHaveText('header')
    await expect(component.getByTestId('prefix-slot')).toHaveText('prefix')
  })

  test('SLOT-02 uses the public content slot for the real editor', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'single' } })
    const slot = component.getByTestId('content-slot')

    await expect(slot).toBeVisible()
    await expect(slot.locator('.ProseMirror')).toHaveAttribute('contenteditable', 'true')
    await slot.locator('.ProseMirror').pressSequentially('slot content')
    await expect(slot.locator('.ProseMirror')).toHaveText('slot content')
  })

  test('SLOT-03 renders actions-inline with scoped state in single mode', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'single' } })

    await expect(component.getByTestId('actions-inline-slot')).toBeVisible()
    await expect(component.getByTestId('scope-state')).toHaveText('false|false|false')
  })

  test('SLOT-04 renders header, prefix, content, and migrated actions-inline slots in multiple mode', async ({
    mount,
  }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'multiple' } })

    await expect(component.getByTestId('header-slot')).toBeVisible()
    await expect(component.getByTestId('prefix-slot')).toBeVisible()
    const editor = component.getByTestId('content-slot').locator('.ProseMirror')
    await expect(editor).toBeVisible()
    await editor.pressSequentially('multiple slot content')
    await expect(editor).toHaveText('multiple slot content')
    await expect(component.getByTestId('actions-inline-slot')).toBeVisible()
  })

  test('SLOT-05 renders the scoped footer slot in multiple mode', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'multiple' } })

    await expect(component.getByTestId('footer-slot')).toBeVisible()
    await expect(component.getByTestId('footer-scope-state')).toHaveText('false|false|false')
    const editor = component.getByTestId('content-slot').locator('.ProseMirror')

    await component.getByTestId('footer-insert').click()
    await expect.poll(() => editor.textContent()).toBe('footer-insert ')
    await expect(component.getByTestId('footer-scope-state')).toHaveText('false|false|true')
    await expect(component.getByTestId('scope-state')).toHaveText('false|false|true')
    await component.getByTestId('insert-action').click()
    await expect.poll(() => editor.textContent()).toBe('footer-insert inserted ')
    await editor.press('Home')
    await component.getByTestId('footer-append').click()
    await expect.poll(() => editor.textContent()).toBe('footer-insert inserted footer-append')
    await component.getByTestId('footer-replace').click()
    await expect(editor).toHaveText('footer-replace')
    await component.getByTestId('footer-focus').click()
    await expect(editor).toBeFocused()
    await component.getByTestId('footer-blur').dispatchEvent('click')
    await expect(editor).not.toBeFocused()
  })

  test('SLOT-06 renders footer-right in the public multiple layout', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'multiple' } })

    await expect(component.getByTestId('footer-right-slot')).toBeVisible()
    await component.getByTestId('footer-right-slot').click()
    await expect(component.getByTestId('action-log')).toHaveText('false')
  })

  test('SLOT-07 exposes insert, append, replace, focus, blur, and scoped state', async ({ mount }) => {
    const component = await mount(SenderSlotsFixture, { props: { mode: 'single' } })
    const editor = component.getByTestId('content-slot').locator('.ProseMirror')

    await editor.pressSequentially('base')
    await expect(component.getByTestId('scope-state')).toHaveText('false|false|true')
    await component.getByTestId('insert-action').click()
    await expect(editor).toHaveText('baseinserted ')
    await component.getByTestId('append-action').click()
    await expect(editor).toHaveText('baseinserted appended')
    await component.getByTestId('replace-action').click()
    await expect(editor).toHaveText('replaced')
    await component.getByTestId('focus-action').click()
    await expect(editor).toBeFocused()
    await component.getByTestId('blur-action').dispatchEvent('click')
    await expect(editor).not.toBeFocused()
  })
})
