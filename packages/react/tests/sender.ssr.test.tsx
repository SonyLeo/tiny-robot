// @vitest-environment node
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Sender } from '../src/sender'

it('renders a no-DOM placeholder without creating an editor', () => {
  const error = vi.spyOn(console, 'error')
  try {
    const html = renderToString(<Sender defaultValue="draft" />)
    expect(html).toContain('tr-sender')
    expect(error).not.toHaveBeenCalled()
  } finally {
    error.mockRestore()
  }
})
