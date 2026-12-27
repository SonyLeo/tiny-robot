import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core'
import { TrSenderComponent, mention, suggestion, template } from '@opentiny/tiny-robot-angular'

@Component({
  selector: 'app-sender-scenario',
  imports: [TrSenderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="mounted.set(!mounted())">{{ mounted() ? 'Unmount A' : 'Mount A' }}</button>
    <button type="button" (click)="draft.set('最新草稿')">Set A draft</button>
    <button type="button" (click)="applyTemplate()">Apply template</button>
    <button type="button" (click)="focusTemplate()">Focus template A</button>
    @if (mounted()) {
      <section aria-label="Sender A">
        <tr-sender
          #sender
          [extensions]="extensions"
          [modelValue]="draft()"
          (modelValueChange)="draft.set($event)"
          (input)="record('A', 'input', $event)"
          (submit)="recordPlainSubmit($event)"
          (structuredSubmit)="recordStructuredSubmit($event)"
        />
      </section>
    }
    <section aria-label="Sender B">
      <tr-sender (submit)="record('B', 'submit', $event)" />
    </section>
    <output data-testid="sender-events">[{{ events().join(',') }}]</output>
  `,
})
export class SenderScenarioComponent {
  readonly mounted = signal(true)
  readonly draft = signal('')
  readonly events = signal<string[]>([])
  readonly sender = viewChild<TrSenderComponent>('sender')
  readonly structured = new URLSearchParams(location.search).get('structured')
  readonly templateItems: Parameters<typeof template>[0] = [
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
  readonly extensions =
    this.structured === 'mixed'
      ? [mention([{ id: 'ada', label: 'Ada', value: 'engineer' }]), template([])]
      : this.structured === 'mention'
        ? [mention([{ id: 'ada', label: 'Ada', value: 'engineer' }])]
        : this.structured === 'suggestion'
          ? [suggestion([{ content: 'Java' }])]
          : []

  applyTemplate() {
    this.sender()?.editor()?.commands.setTemplateData(this.templateItems)
  }

  focusTemplate() {
    this.sender()?.editor()?.commands.focusFirstTemplate()
  }

  recordPlainSubmit(text: string) {
    if (!this.structured) this.record('A', 'submit', text)
  }

  recordStructuredSubmit(value: { text: string; structuredData?: unknown }) {
    if (this.structured) this.record('A', 'submit', value.text, value.structuredData)
  }

  record(instance: string, event: string, ...args: unknown[]) {
    const entry = JSON.stringify({ instance, event, args })
    this.events.update((previous) => [...previous, entry])
  }
}
