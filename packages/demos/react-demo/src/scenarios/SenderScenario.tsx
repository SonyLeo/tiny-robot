import { useState } from 'react'
import { TrSender } from '@opentiny/tiny-robot-react'

export function SenderScenario() {
  const [mounted, setMounted] = useState(true)
  const [draft, setDraft] = useState('')
  const [events, setEvents] = useState<string[]>([])

  function record(instance: string, event: string, text: string) {
    const entry = JSON.stringify({ instance, event, args: [text] })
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
      {mounted && (
        <section aria-label="Sender A">
          <TrSender
            modelValue={draft}
            onUpdate={setDraft}
            onInput={(text) => record('A', 'input', text)}
            onSubmit={(text) => record('A', 'submit', text)}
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
