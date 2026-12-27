import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import {
  TrSenderComponent,
  TrAttachmentsComponent,
  TrUploadButtonComponent,
  TrVoiceButtonComponent,
  type Attachment,
  type SpeechCallbacks,
  type SpeechHandler,
} from '@opentiny/tiny-robot-angular'

@Component({
  selector: 'app-sender-business-scenario',
  imports: [TrSenderComponent, TrAttachmentsComponent, TrUploadButtonComponent, TrVoiceButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="mounted.set(!mounted())">{{ mounted() ? 'Unmount A' : 'Mount A' }}</button>
    <button type="button" (click)="speech?.onFinal('语音')">Speech final</button>
    <button type="button" (click)="speech?.onError(error)">Speech error</button>
    <button type="button" (click)="speech?.onEnd()">Speech end</button>
    @if (mounted()) {
      <section aria-label="Business sender A">
        <tr-sender
          [modelValue]="draft()"
          (modelValueChange)="draft.set($event)"
          [clearable]="true"
          (structuredSubmit)="submit($event)"
          (cleared)="record('clear')"
        >
          <tr-attachments
            [items]="items()"
            variant="card"
            (remove)="record('remove', $event.id)"
            (itemsChange)="updateItems($event)"
          />
          <div senderActionsInline>
            <tr-upload-button label="Choose attachment" (select)="select($event)" />
            <div role="group" aria-label="Voice action">
              <tr-voice-button
                [speechConfig]="speechConfig"
                (speechStart)="record('start')"
                (speechFinal)="record('final', $event)"
                (speechError)="record('error', $event.message)"
                (speechEnd)="record('end')"
              />
            </div>
          </div>
        </tr-sender>
      </section>
    }
    <section aria-label="Business sender B"><tr-sender (structuredSubmit)="submit($event, 'submit B')" /></section>
    <output data-testid="business-events">[{{ events().join(',') }}]</output>
  `,
})
export class SenderBusinessScenarioComponent {
  readonly mounted = signal(true)
  readonly draft = signal('')
  readonly items = signal<Attachment[]>([])
  readonly events = signal<string[]>([])
  speech?: SpeechCallbacks
  readonly error = new Error('denied')
  readonly handler: SpeechHandler = {
    isSupported: () => true,
    start: (callbacks) => {
      this.speech = callbacks
      callbacks.onStart()
    },
    stop: () => {},
  }
  readonly speechConfig = { customHandler: this.handler }
  record(event: string, ...args: unknown[]) {
    this.events.update((previous) => [...previous, JSON.stringify([event, ...args])])
  }
  select(files: File[]) {
    this.record(
      'select',
      files.map(({ name, size }) => ({ name, size })),
    )
    this.items.set(files.map((rawFile) => ({ id: rawFile.name, name: rawFile.name, rawFile })))
  }
  updateItems(files: Attachment[]) {
    this.record(
      'items',
      files.map(({ id }) => id),
    )
    this.items.set(files)
  }
  submit(value: { text: string; structuredData?: unknown; extra?: unknown }, name = 'submit') {
    if (value.extra) this.record(name, value.text, value.structuredData, value.extra)
    else this.record(name, value.text, value.structuredData)
  }
}
