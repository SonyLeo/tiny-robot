import { useRef, useState } from 'react'
import {
  TrSender,
  TrAttachments,
  UploadButton,
  VoiceButton,
  type Attachment,
  type SpeechCallbacks,
  type SpeechHandler,
} from '@opentiny/tiny-robot-react'

export function SenderBusinessScenario() {
  const [mounted, setMounted] = useState(true)
  const [draft, setDraft] = useState('')
  const [items, setItems] = useState<Attachment[]>([])
  const [events, setEvents] = useState<string[]>([])
  const speech = useRef<SpeechCallbacks>()
  const handler = useRef<SpeechHandler>({
    isSupported: () => true,
    start(callbacks) {
      speech.current = callbacks
      callbacks.onStart()
    },
    stop() {},
  }).current
  function record(event: string, ...args: unknown[]) {
    setEvents((previous) => [...previous, JSON.stringify([event, ...args])])
  }
  function select(files: File[]) {
    record(
      'select',
      files.map(({ name, size }) => ({ name, size })),
    )
    setItems(files.map((rawFile) => ({ id: rawFile.name, name: rawFile.name, rawFile })))
  }
  return (
    <>
      <button type="button" onClick={() => setMounted(!mounted)}>
        {mounted ? 'Unmount A' : 'Mount A'}
      </button>
      <button type="button" onClick={() => speech.current?.onFinal('语音')}>
        Speech final
      </button>
      <button type="button" onClick={() => speech.current?.onError(new Error('denied'))}>
        Speech error
      </button>
      <button type="button" onClick={() => speech.current?.onEnd()}>
        Speech end
      </button>
      {mounted && (
        <section aria-label="Business sender A">
          <TrSender
            modelValue={draft}
            onUpdate={setDraft}
            clearable
            onSubmit={(...args) => record('submit', ...args)}
            onClear={() => record('clear')}
            actionsInline={
              <>
                <UploadButton aria-label="Choose attachment" onSelect={select} />
                <div role="group" aria-label="Voice action">
                  <VoiceButton
                    speechConfig={{ customHandler: handler }}
                    onSpeechStart={() => record('start')}
                    onSpeechFinal={(text) => record('final', text)}
                    onSpeechError={(error) => record('error', error.message)}
                    onSpeechEnd={() => record('end')}
                  />
                </div>
              </>
            }
          >
            <TrAttachments
              items={items}
              variant="card"
              onRemove={(file) => record('remove', file.id)}
              onItemsChange={(files) => {
                record(
                  'items',
                  files.map(({ id }) => id),
                )
                setItems(files)
              }}
            />
          </TrSender>
        </section>
      )}
      <section aria-label="Business sender B">
        <TrSender onSubmit={(...args) => record('submit B', ...args)} />
      </section>
      <output data-testid="business-events">[{events.join(',')}]</output>
    </>
  )
}
