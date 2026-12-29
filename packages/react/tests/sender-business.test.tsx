import { StrictMode, createRef, useEffect } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  Sender,
  Attachments,
  UploadButton,
  VoiceButton,
  useSenderContext,
  type SenderHandle,
  type SpeechCallbacks,
} from '../src/sender'
import type { Attachment } from '@opentiny/tiny-robot-core/attachments'

afterEach(cleanup)
Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] })
Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect() })

it('registers duplicate sources, updates dynamic payloads and unregisters each independently in StrictMode', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  function Source({ value }: { value: string }) {
    const { registerContent } = useSenderContext()
    useEffect(() => registerContent('custom', value), [registerContent, value])
    return null
  }
  const { rerender } = render(
    <StrictMode>
      <Sender ref={ref} onSubmit={onSubmit}>
        <Source value="A" />
        <Source value="B" />
      </Sender>
    </StrictMode>,
  )
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(false))
  act(() => {
    ref.current?.submit()
  })
  expect(onSubmit).toHaveBeenLastCalledWith('', undefined, {
    externalPayloads: [
      { source: 'custom', payload: 'A' },
      { source: 'custom', payload: 'B' },
    ],
  })
  rerender(
    <StrictMode>
      <Sender ref={ref} onSubmit={onSubmit}>
        <Source value="C" />
      </Sender>
    </StrictMode>,
  )
  act(() => {
    ref.current?.submit()
  })
  expect(onSubmit).toHaveBeenLastCalledWith('', undefined, { externalPayloads: [{ source: 'custom', payload: 'C' }] })
  rerender(
    <StrictMode>
      <Sender ref={ref} onSubmit={onSubmit} />
    </StrictMode>,
  )
  expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(true)
})

it('registers attachment content, emits removal before update, and accepts parent decisions', async () => {
  const ref = createRef<SenderHandle>()
  const onSubmit = vi.fn()
  const events: string[] = []
  const files = [{ id: 'one', url: '/one.pdf', name: 'one.pdf' }]
  const props = { items: files, onRemove: () => events.push('remove'), onItemsChange: () => events.push('update') }
  const { rerender } = render(
    <Sender ref={ref} onSubmit={onSubmit}>
      <Attachments {...props} />
    </Sender>,
  )
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' }).hasAttribute('disabled')).toBe(false))
  act(() => {
    ref.current?.submit()
  })
  expect(onSubmit.mock.lastCall?.[2].externalPayloads[0].payload[0].name).toBe('one.pdf')
  fireEvent.click(screen.getByRole('button', { name: '移除文件' }))
  expect(events).toEqual(['remove', 'update'])
  expect(screen.queryByText('one.pdf')).toBeNull()
  rerender(
    <Sender ref={ref} onSubmit={onSubmit}>
      <Attachments {...props} items={[...files]} />
    </Sender>,
  )
  await waitFor(() => expect(screen.getByText('one.pdf')).toBeDefined())
})

it('validates uploads and retains voice draft after external editing', async () => {
  let callbacks: SpeechCallbacks | undefined
  const handler = {
    isSupported: () => true,
    start: (next: SpeechCallbacks) => {
      callbacks = next
      next.onStart()
    },
    stop: vi.fn(),
  }
  const config = { customHandler: handler, autoReplace: true }
  const onSelect = vi.fn()
  const onError = vi.fn()
  const onFinal = vi.fn()
  const ref = createRef<SenderHandle>()
  render(
    <Sender ref={ref} defaultValue="draft">
      <UploadButton maxCount={1} onSelect={onSelect} onError={onError} />
      <VoiceButton speechConfig={config} onSpeechFinal={onFinal} />
    </Sender>,
  )
  const input = document.querySelector('input[type=file]')!
  fireEvent.change(input, { target: { files: [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')] } })
  expect(onError).toHaveBeenCalledOnce()
  expect(onSelect).not.toHaveBeenCalled()
  fireEvent.click(await screen.findByRole('button', { name: 'Voice' }))
  await waitFor(() => expect(callbacks).toBeDefined())
  act(() => callbacks?.onFinal('first'))
  expect(ref.current?.getContent()).toBe('first')
  act(() => ref.current?.setContent('manual'))
  act(() => callbacks?.onFinal('later'))
  expect(ref.current?.getContent()).toBe('manual')
  expect(onFinal).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('button', { name: 'Voice' }))
  await waitFor(() => expect(handler.stop).toHaveBeenCalledOnce())
  act(() => callbacks?.onFinal('tail'))
  expect(ref.current?.getContent()).toBe('manual')
})

it('previews only successful images and honors cancelable download and custom actions', async () => {
  const preview = vi.fn((event: MouseEvent, _file: Attachment) => {
    void event
  })
  const download = vi.fn((event: MouseEvent, _file: Attachment) => event.preventDefault())
  const action = vi.fn()
  const handler = vi.fn()
  const files = [
    { id: 'one', url: '/one.png', name: 'one.png', fileType: 'image' as const },
    { id: 'two', url: '/two.png', name: 'two.png', fileType: 'image' as const },
    {
      id: 'pending',
      url: '/pending.png',
      name: 'pending.png',
      fileType: 'image' as const,
      status: 'uploading' as const,
    },
  ]
  const { rerender } = render(<Attachments items={files} variant="picture" onPreview={preview} />)
  fireEvent.click(screen.getByRole('img', { name: 'one.png' }))
  expect(preview).toHaveBeenCalledOnce()
  expect(document.querySelector('.tr-image-preview')).toBeDefined()
  const dialog = document.querySelector('.tr-image-preview')!
  expect(dialog.querySelector('[aria-label="上一张"]')?.hasAttribute('disabled')).toBe(true)
  fireEvent.click(dialog.querySelector('[aria-label="下一张"]')!)
  expect(dialog.querySelector('[aria-label="下一张"]')?.hasAttribute('disabled')).toBe(true)
  fireEvent.click(dialog.querySelector('[aria-label="关闭预览"]')!)
  fireEvent.click(screen.getByRole('img', { name: 'pending.png' }))
  expect(document.querySelector('.tr-image-preview')).toBeNull()
  rerender(
    <Attachments
      items={files.slice(0, 1)}
      variant="card"
      onDownload={download}
      onAction={action}
      actions={[
        { type: 'download', label: '下载' },
        { type: 'custom', label: '自定义', handler },
      ]}
    />,
  )
  fireEvent.click(screen.getByRole('link', { name: '下载' }))
  expect(download).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: '自定义' }))
  expect(handler).toHaveBeenCalledOnce()
  expect(action).toHaveBeenCalledOnce()
})
