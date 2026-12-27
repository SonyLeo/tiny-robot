import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { useEffect, useRef, useState } from 'react'
import { TemplateSelectDropdownPluginKey, isImeKeyEvent } from '@opentiny/tiny-robot-core/sender/editor'
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom'

export function MentionNodeView({ node, extension }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="mention" data-id={node.attrs.id} data-value={node.attrs.value}>
      {extension.options.char}
      {node.attrs.label}
    </NodeViewWrapper>
  )
}

export function TemplateBlockNodeView({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="template-block" data-id={node.attrs.id}>
      <span contentEditable={false} className="template-block__prefix">
        &nbsp;
      </span>
      <NodeViewContent<'span'> as="span" className="template-block__content" />
      <span contentEditable={false} className="template-block__suffix">
        &nbsp;
      </span>
    </NodeViewWrapper>
  )
}

interface SelectOption {
  label: string
  value: string
}

export function TemplateSelectNodeView({ node, editor, updateAttributes }: NodeViewProps) {
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const root = useRef<HTMLSpanElement>(null)
  const dropdown = useRef<HTMLSpanElement>(null)
  const options = node.attrs.options as SelectOption[]
  const selected = options.find((option) => option.value === node.attrs.value)

  useEffect(() => {
    const onTransaction = () => {
      const dropdown = TemplateSelectDropdownPluginKey.getState(editor.state)
      if (!editor.isEditable || !dropdown?.isOpen || dropdown.selectId !== node.attrs.id) {
        setOpen(false)
        setHighlighted(-1)
      }
    }
    editor.on('transaction', onTransaction)
    return () => {
      editor.off('transaction', onTransaction)
    }
  }, [editor, node.attrs.id])

  useEffect(() => {
    if (!open) return
    editor.view.dispatch(
      editor.state.tr.setMeta(TemplateSelectDropdownPluginKey, { type: 'open', selectId: node.attrs.id }),
    )
    const handleOutside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    const reference = root.current
    const floating = dropdown.current
    let active = true
    const cleanupPosition =
      reference && floating
        ? autoUpdate(reference, floating, () => {
            computePosition(reference, floating, {
              placement: 'bottom-start',
              strategy: 'fixed',
              middleware: [offset(4), flip(), shift({ padding: 8 })],
            }).then(({ x, y }) => {
              if (!active || !floating.isConnected) return
              floating.style.left = x + 'px'
              floating.style.top = y + 'px'
            })
          })
        : undefined
    return () => {
      active = false
      document.removeEventListener('mousedown', handleOutside)
      cleanupPosition?.()
      if (!editor.isDestroyed && TemplateSelectDropdownPluginKey.getState(editor.state)?.selectId === node.attrs.id)
        editor.view.dispatch(editor.state.tr.setMeta(TemplateSelectDropdownPluginKey, { type: 'close' }))
    }
  }, [open, editor, node.attrs.id])

  function choose(option: SelectOption) {
    if (!editor.isEditable) return
    updateAttributes({ value: option.value })
    setOpen(false)
    setHighlighted(-1)
    editor.commands.focus()
  }

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!editor.isEditable || !editor.view.dom.contains(event.target as Node) || isImeKeyEvent(event, editor.view))
        return
      if (!['Escape', 'ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setOpen(false)
        setHighlighted(-1)
      } else if (event.key === 'Enter') {
        const option = options[highlighted]
        if (option) choose(option)
        else {
          setOpen(false)
          setHighlighted(-1)
        }
      } else if (options.length) {
        setHighlighted((index) =>
          event.key === 'ArrowDown' ? (index + 1) % options.length : index <= 0 ? options.length - 1 : index - 1,
        )
      }
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [open, editor, options, highlighted, updateAttributes])

  return (
    <NodeViewWrapper as="span" className="template-select" contentEditable={false}>
      <span ref={root}>
        <button
          type="button"
          className="template-select__trigger"
          disabled={!editor.isEditable}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {selected?.label || node.attrs.placeholder}
        </button>
        {open && (
          <span ref={dropdown} className="template-select__dropdown" role="listbox" style={{ position: 'fixed' }}>
            {options.map((option, index) => (
              <button
                type="button"
                role="option"
                aria-selected={highlighted === index}
                key={option.value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
              </button>
            ))}
          </span>
        )}
      </span>
    </NodeViewWrapper>
  )
}
