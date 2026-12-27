import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { TrSenderComponent } from '@opentiny/tiny-robot-angular'

@Component({
  selector: 'app-sender-scenario',
  imports: [TrSenderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="mounted.set(!mounted())">{{ mounted() ? 'Unmount A' : 'Mount A' }}</button>
    <button type="button" (click)="draft.set('最新草稿')">Set A draft</button>
    @if (mounted()) {
      <section aria-label="Sender A">
        <tr-sender
          [modelValue]="draft()"
          (modelValueChange)="draft.set($event)"
          (input)="record('A', 'input', $event)"
          (submit)="record('A', 'submit', $event)"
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

  record(instance: string, event: string, text: string) {
    const entry = JSON.stringify({ instance, event, args: [text] })
    this.events.update((previous) => [...previous, entry])
  }
}
