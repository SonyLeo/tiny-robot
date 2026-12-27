import { StrictMode, createRef, useRef, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sender, type SenderHandle } from '../src/sender'

afterEach(cleanup)

Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] })
Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
  configurable: true,
  value: () => new DOMRect(0, 0, 0, 0),
})

function editorElement() {
  const editor = document.querySelector('[contenteditable="true"]')
  if (!editor) throw new Error('Sender editor was not mounted')
  return editor as HTMLElement
}

function Harness(props: ComponentProps<typeof Sender>) {
  const sender = useRef<SenderHandle>(null)
  return (
    <>
      <Sender {...props} ref={sender} />
      <button type="button" onClick={() => sender.current?.setContent('程序化内容')}>
        Set content
      </button>
    </>
  )
}

it('keeps editor instances isolated in StrictMode and emits the current text', async () => {
  const first = vi.fn()
  const second = vi.fn()
  const firstRef = { current: null as SenderHandle | null }
  render(
    <StrictMode>
      <Sender ref={firstRef} defaultValue="A" onUpdate={first} data-testid="sender-a" />
      <Sender defaultValue="B" onUpdate={second} data-testid="sender-b" />
    </StrictMode>,
  )

  const editors = Array.from(document.querySelectorAll('[contenteditable="true"]')) as HTMLElement[]
  expect(editors).toHaveLength(2)
  await act(async () => {
    firstRef.current?.setContent('A!')
  })
  await waitFor(() => expect(first).toHaveBeenCalled())
  expect(second).not.toHaveBeenCalled()
  expect(editors[1].textContent).toContain('B')
})

it('silently applies an external modelValue and does not emit an update', async () => {
  const onUpdate = vi.fn()
  const { rerender } = render(<Sender modelValue="first" onUpdate={onUpdate} />)
  rerender(<Sender modelValue="second" onUpdate={onUpdate} />)
  await waitFor(() => expect(editorElement().textContent).toContain('second'))
  expect(onUpdate).not.toHaveBeenCalled()
})

it('queues external modelValue changes while composing', async () => {
  const { rerender } = render(<Sender modelValue="draft" />)
  const editor = editorElement()
  fireEvent.compositionStart(editor)
  rerender(<Sender modelValue="outside" />)
  expect(editor.textContent).toContain('draft')
  fireEvent.compositionEnd(editor)
  await waitFor(() => expect(editor.textContent).toContain('outside'))
})

it('uses the latest queued external value after composition and cancels pending work on unmount', async () => {
  const ref = createRef<SenderHandle>()
  const onUpdate = vi.fn()
  const { rerender, unmount } = render(<Sender ref={ref} modelValue="draft" onUpdate={onUpdate} />)
  fireEvent.compositionStart(editorElement())
  rerender(<Sender ref={ref} modelValue="first" onUpdate={onUpdate} />)
  fireEvent.compositionEnd(editorElement())
  rerender(<Sender ref={ref} modelValue="latest" onUpdate={onUpdate} />)
  await waitFor(() => expect(ref.current?.getContent()).toBe('latest'))
  expect(onUpdate).not.toHaveBeenCalled()
  fireEvent.compositionStart(editorElement())
  rerender(<Sender ref={ref} modelValue="after-unmount" onUpdate={onUpdate} />)
  fireEvent.compositionEnd(editorElement())
  unmount()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(onUpdate).not.toHaveBeenCalled()
})

it('submits current content and clears it through the public actions', async () => {
  const onSubmit = vi.fn()
  const onClear = vi.fn()
  render(<Harness defaultValue="draft" onSubmit={onSubmit} onClear={onClear} />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(onSubmit).toHaveBeenCalledWith('draft')
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
  await waitFor(() => expect(editorElement().textContent).toBe(''))
  expect(onClear).toHaveBeenCalledOnce()
})

it('normalizes multiline paste for single and multiple modes', async () => {
  const { rerender } = render(<Sender defaultValue="" mode="single" />)
  const editor = editorElement()
  fireEvent.paste(editor, { clipboardData: { getData: () => 'a\r\nb' } })
  await waitFor(() => expect(editor.textContent).toContain('a b'))
  rerender(<Sender defaultValue="" mode="multiple" />)
  const multiple = editorElement()
  fireEvent.paste(multiple, { clipboardData: { getData: () => 'a\r\nb' } })
  await waitFor(() => expect(multiple.textContent).toContain('a\nb'))
})

it('emits values that return to the initial value and emits clear from an initially empty editor', async () => {
  const ref = createRef<SenderHandle>()
  const events: string[] = []
  render(<Sender ref={ref} defaultValue="" onUpdate={(value) => events.push(value)} />)
  act(() => ref.current?.setContent('draft'))
  act(() => ref.current?.clear())
  expect(events).toEqual(['draft', ''])
})

it('refreshes action state after silent external updates', async () => {
  const onUpdate = vi.fn()
  const { rerender } = render(<Sender modelValue="" onUpdate={onUpdate} />)
  expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  rerender(<Sender modelValue="outside" onUpdate={onUpdate} />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(false))
  expect(screen.getByRole('button', { name: 'Clear' })).toBeDefined()
  rerender(<Sender modelValue="" onUpdate={onUpdate} />)
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull())
  expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(true)
  expect(onUpdate).not.toHaveBeenCalled()
})

it('keeps one Editor and its draft across ordinary prop and callback updates', async () => {
  const ref = createRef<SenderHandle>()
  const first = vi.fn()
  const latest = vi.fn()
  const { rerender } = render(<Sender ref={ref} defaultValue="first" onUpdate={first} />)
  const initialEditor = ref.current?.editor
  act(() => ref.current?.setContent('draft'))
  first.mockClear()
  rerender(
    <Sender
      ref={ref}
      defaultValue="ignored"
      onUpdate={latest}
      placeholder="changed"
      mode="multiple"
      enterkeyhint="done"
      disabled
    />,
  )
  expect(ref.current?.editor).toBe(initialEditor)
  expect(ref.current?.getContent()).toBe('draft')
  expect(latest).not.toHaveBeenCalled()
  expect(first).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(ref.current?.getContent()).toBe('draft')
  rerender(<Sender ref={ref} defaultValue="ignored" onUpdate={latest} />)
  expect(latest).not.toHaveBeenCalled()
  act(() => ref.current?.setContent('next'))
  expect(latest).toHaveBeenCalledExactlyOnceWith('next')
})

it('does not submit from keyboard events during IME', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  render(<Sender ref={ref} defaultValue="draft" onSubmit={onSubmit} />)
  const element = editorElement()
  await waitFor(() => expect(element.textContent).toBe('draft'))
  element.focus()
  fireEvent.compositionStart(element)
  fireEvent.keyDown(element, { key: 'Enter', isComposing: true, keyCode: 229 })
  expect(onSubmit).not.toHaveBeenCalled()
})

it.each([
  ['enter', {}],
  ['ctrlEnter', { ctrlKey: true }],
  ['ctrlEnter', { metaKey: true }],
  ['shiftEnter', { shiftKey: true }],
] as const)('submits with the %s keyboard shortcut', (submitType, modifiers) => {
  const onSubmit = vi.fn()
  render(<Sender defaultValue="draft" submitType={submitType} onSubmit={onSubmit} />)
  fireEvent.keyDown(editorElement(), { key: 'Enter', keyCode: 13, ...modifiers })
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('draft')
})

it('consumes Enter for an invalid draft without inserting a paragraph', () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  render(<Sender ref={ref} onSubmit={onSubmit} />)
  fireEvent.keyDown(editorElement(), { key: 'Enter', keyCode: 13 })
  expect(ref.current?.getContent()).toBe('')
  expect(ref.current?.editor?.state.doc.childCount).toBe(1)
  expect(onSubmit).not.toHaveBeenCalled()
})

it('uses the Vue newline shortcuts and switches a single editor to multiple mode', () => {
  const ref = createRef<SenderHandle>()
  render(<Sender ref={ref} defaultValue="draft" />)
  act(() => {
    const editor = ref.current?.editor
    if (editor) editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  })
  fireEvent.keyDown(editorElement(), { key: 'Enter', shiftKey: true })
  expect(document.querySelector('.tr-sender')?.classList.contains('is-multiple')).toBe(true)
  expect(ref.current?.editor?.state.doc.childCount).toBe(2)
  expect(editorElement().getAttribute('aria-multiline')).toBe('true')
})

it('refreshes dynamic placeholder without replacing the Editor', () => {
  const ref = createRef<SenderHandle>()
  const { rerender } = render(<Sender ref={ref} placeholder="first" />)
  const editor = ref.current?.editor
  expect(document.querySelector('[data-placeholder]')?.getAttribute('data-placeholder')).toBe('first')
  rerender(<Sender ref={ref} placeholder="latest" />)
  expect(ref.current?.editor).toBe(editor)
  expect(document.querySelector('[data-placeholder]')?.getAttribute('data-placeholder')).toBe('latest')
})

it('destroys its Editor after unmount', async () => {
  const ref = createRef<SenderHandle>()
  const { unmount } = render(
    <StrictMode>
      <Sender ref={ref} />
    </StrictMode>,
  )
  const editor = ref.current?.editor
  unmount()
  await waitFor(() => expect(editor?.isDestroyed).toBe(true))
})
