import { expect, test } from '@playwright/test'
import { createSenderTestHelper } from '../../helpers'
import { createTemplateTestHelper } from '../../helpers/template-helper'

test('smoke mixed template editing, selection, deletion, and submit', async ({ page }) => {
  await page.goto('/')
  await page.click('text=Sender 组件')
  const helper = createSenderTestHelper(page)
  const template = createTemplateTestHelper(page)

  await helper.toggleTemplate()
  await template.setMixedTemplate()
  await template.focusTemplateEnd(0)
  await template.pressBackspace()
  await page.keyboard.type('改')
  await expect(template.getTemplateContent(0)).toHaveText('原改')
  await template.openTemplateSelect()
  await page.locator(template.selectors.templateSelectOption).first().click()
  await helper.clickSubmit()

  const detail = await helper.getSubmitDetail()
  expect(detail).toEqual({
    argsLength: 2,
    textContent: '前缀 原改 中间 gpt-4 后缀',
    structuredData: [
      { type: 'text', content: '前缀 ' },
      { type: 'block', content: '原改' },
      { type: 'text', content: ' 中间 ' },
      { type: 'select', content: 'gpt-4' },
      { type: 'text', content: ' 后缀' },
    ],
    extra: null,
  })
})

test('styles a TemplateSelect popup in a themed custom mount on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Sender 组件' }).click()
  const helper = createSenderTestHelper(page)
  const target = page.getByTestId('template-select-teleport-target')
  await target.evaluate((element) => element.setAttribute('data-tr-color-mode', 'dark'))
  await helper.toggleTemplate()
  await page.getByTestId('toggle-template-append-to-btn').click()
  await page.getByTestId('set-template-select-btn').click()
  await page.getByText('请选择模型', { exact: true }).click()

  const option = target.getByText('GPT-4', { exact: true })
  await expect(option).toBeInViewport()
  await expect(option).toHaveCSS('color', 'rgb(230, 230, 230)')
  await expect
    .poll(() => option.evaluate((element) => getComputedStyle(element.parentElement!).position))
    .toBe('absolute')
  await expect
    .poll(() => option.evaluate((element) => getComputedStyle(element.parentElement!).backgroundColor))
    .toBe('rgb(51, 51, 51)')
  await option.click()
  await expect(option).toHaveCount(0)
})
