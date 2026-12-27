import { useMemo, useRef, useState } from 'react'
import { TrSender, mention, suggestion, template, type SenderHandle } from '@opentiny/tiny-robot-react'

const templateItems: Parameters<typeof template>[0] = [
  { type: 'text', content: 'Use ' },
  { type: 'block', id: 'subject', content: 'notes' },
  { type: 'text', content: ' with ' },
  {
    type: 'select',
    id: 'model',
    content: '',
    placeholder: 'Choose model',
    options: [{ label: 'Fast model', value: 'fast' }],
  },
]

export function SenderScenario() {
  const [mounted, setMounted] = useState(true)
  const [draft, setDraft] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const senderRef = useRef<SenderHandle>(null)
  const structured = new URLSearchParams(location.search).get('structured')
  const extensions = useMemo(() => {
    if (structured === 'mixed') return [mention([{ id: 'ada', label: 'Ada', value: 'engineer' }]), template([])]
    if (structured === 'mention') return [mention([{ id: 'ada', label: 'Ada', value: 'engineer' }])]
    if (structured === 'suggestion') return [suggestion([{ content: 'Java' }])]
    return []
  }, [structured])

  function record(instance: string, event: string, ...args: unknown[]) {
    const entry = JSON.stringify({ instance, event, args })
    setEvents((previous) => [...previous, entry])
  }

  return (
    <div>
      <button type="button" onClick={() => setMounted(!mounted)}>
        {mounted ? 'Unmount A' : 'Mount A'}
      </button>
      <button type="button" onClick={() => setDraft('最新草稿')}>
        Set A draft
      </button>
      <button type="button" onClick={() => senderRef.current?.editor?.commands.setTemplateData(templateItems)}>
        Apply template
      </button>
      <button type="button" onClick={() => senderRef.current?.editor?.commands.focusFirstTemplate()}>
        Focus template A
      </button>
      {mounted && (
        <section aria-label="Sender A">
          <TrSender
            ref={senderRef}
            extensions={extensions}
            modelValue={draft}
            onUpdate={setDraft}
            onInput={(text) => record('A', 'input', text)}
            onSubmit={(text, data) => (structured ? record('A', 'submit', text, data) : record('A', 'submit', text))}
          />
        </section>
      )}
      <section aria-label="Sender B">
        <TrSender onSubmit={(text) => record('B', 'submit', text)} />
      </section>
      <output data-testid="sender-events">[{events.join(',')}]</output>
    </div>
  )
}
