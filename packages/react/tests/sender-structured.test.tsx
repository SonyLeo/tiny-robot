import { createRef, StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sender, mention, suggestion, template, type SenderHandle } from '../src/sender'

afterEach(cleanup)
Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] })
Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect() })

it('renders native template NodeViews and submits ordered mixed content', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  render(
    <StrictMode>
      <Sender
        ref={ref}
        extensions={[mention([{ label: 'Ada', value: 'engineer' }]), template([])]}
        onSubmit={onSubmit}
      />
    </StrictMode>,
  )
  act(() => {
    ref.current?.editor?.commands.setTemplateData([
      { type: 'text', content: 'Use ' },
      { type: 'block', content: 'notes' },
      { type: 'text', content: ' with ' },
      { type: 'select', content: '', placeholder: 'Choose model', options: [{ label: 'Fast model', value: 'fast' }] },
    ])
  })
  await waitFor(() => expect(document.querySelector('[data-node-view-content]')?.textContent).toBe('notes'))
  fireEvent.click(screen.getByRole('button', { name: 'Choose model' }))
  fireEvent.click(screen.getByRole('option', { name: 'Fast model' }))
  act(() => ref.current?.submit())
  expect(onSubmit).toHaveBeenLastCalledWith('Use notes with fast', [
    { type: 'text', content: 'Use ' },
    { type: 'block', content: 'notes' },
    { type: 'text', content: ' with ' },
    { type: 'select', content: 'fast' },
  ])
})

it('lets mention selection consume Enter before Sender submit and removes the popup on unmount', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  const { unmount } = render(
    <Sender ref={ref} extensions={[mention([{ label: 'Ada', value: 'engineer' }])]} onSubmit={onSubmit} />,
  )
  act(() => ref.current?.editor?.commands.insertContent('@'))
  await screen.findByRole('option', { name: 'Ada' })
  fireEvent.keyDown(document.querySelector('[contenteditable="true"]')!, { key: 'Enter', keyCode: 13 })
  expect(onSubmit).not.toHaveBeenCalled()
  act(() => ref.current?.submit())
  expect(onSubmit).toHaveBeenCalledWith(
    '@Ada',
    expect.arrayContaining([{ type: 'mention', content: 'Ada', value: 'engineer' }]),
  )
  unmount()
  await waitFor(() => expect(document.querySelector('.mention-list')).toBeNull())
})

it('selects a suggestion before submitting and hides disabled popups', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  const extensions = [suggestion([{ content: 'Java' }])]
  const { rerender } = render(<Sender ref={ref} extensions={extensions} onSubmit={onSubmit} />)
  act(() => ref.current?.setContent('Ja'))
  await screen.findByRole('option', { name: 'Java' })
  fireEvent.keyDown(document.querySelector('[contenteditable="true"]')!, { key: 'Enter', keyCode: 13 })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(ref.current?.getContent()).toBe('Java')
  act(() => ref.current?.setContent('Jav'))
  rerender(<Sender ref={ref} extensions={extensions} onSubmit={onSubmit} disabled />)
  await waitFor(() => expect(screen.queryByRole('option', { name: 'Java' })).toBeNull())
})

it('allows a mention-only draft to submit within its word limit and shows Clear', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  render(<Sender ref={ref} maxLength={1} extensions={[mention([])]} onSubmit={onSubmit} />)
  act(() => ref.current?.editor?.commands.insertMention({ label: 'Long display name', value: 'id' }))
  expect(screen.getByRole('button', { name: 'Clear' })).toBeDefined()
  act(() => ref.current?.submit())
  expect(onSubmit).toHaveBeenCalledWith('@Long display name', [
    { type: 'mention', content: 'Long display name', value: 'id' },
  ])
})

it('closes a template select on disabled and does not alter another Editor', async () => {
  const a = createRef<SenderHandle>()
  const b = createRef<SenderHandle>()
  const extensions = [template([])]
  const { rerender } = render(
    <>
      <Sender ref={a} extensions={extensions} />
      <Sender ref={b} extensions={extensions} defaultValue="B" />
    </>,
  )
  act(() =>
    a.current?.editor?.commands.insertTemplateSelect({ placeholder: 'Pick', options: [{ label: 'One', value: '1' }] }),
  )
  const trigger = await screen.findByRole('button', { name: 'Pick' })
  fireEvent.click(trigger)
  expect(screen.getByRole('option', { name: 'One' })).toBeDefined()
  rerender(
    <>
      <Sender ref={a} extensions={extensions} disabled />
      <Sender ref={b} extensions={extensions} defaultValue="B" />
    </>,
  )
  await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
  expect(b.current?.getContent()).toBe('B')
})

it('handles template keyboard events from its Editor and closes Enter without a selection', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  render(<Sender ref={ref} extensions={[template([])]} onSubmit={onSubmit} />)
  act(() =>
    ref.current?.editor?.commands.insertTemplateSelect({
      placeholder: 'Pick',
      options: [{ label: 'One', value: '1' }],
    }),
  )
  const trigger = await screen.findByRole('button', { name: 'Pick' })
  const editor = ref.current!.editor!.view.dom
  fireEvent.click(trigger)
  fireEvent.keyDown(editor, { key: 'Enter', keyCode: 13 })
  expect(screen.queryByRole('option')).toBeNull()
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.click(trigger)
  fireEvent.keyDown(editor, { key: 'ArrowDown', keyCode: 40 })
  expect(screen.getByRole('option').getAttribute('aria-selected')).toBe('true')
  fireEvent.keyDown(editor, { key: 'Enter', keyCode: 13, isComposing: true })
  expect(screen.getByRole('option')).toBeDefined()
  fireEvent.keyDown(editor, { key: 'Enter', keyCode: 13 })
  expect(screen.queryByRole('option')).toBeNull()
  expect(screen.getByRole('button', { name: 'One' })).toBeDefined()
  expect(onSubmit).not.toHaveBeenCalled()
})
