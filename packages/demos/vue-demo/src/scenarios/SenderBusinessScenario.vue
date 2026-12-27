<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  TrSender,
  TrAttachments,
  UploadButton,
  VoiceButton,
  type Attachment,
  type SpeechCallbacks,
  type SpeechHandler,
} from '@opentiny/tiny-robot'

const mounted = shallowRef(true)
const draft = shallowRef('')
const items = shallowRef<Attachment[]>([])
const events = shallowRef<string[]>([])
let speech: SpeechCallbacks | undefined
const handler: SpeechHandler = {
  isSupported: () => true,
  start(callbacks) {
    speech = callbacks
    callbacks.onStart()
  },
  stop() {},
}

function record(event: string, ...args: unknown[]) {
  events.value = [...events.value, JSON.stringify([event, ...args])]
}

function select(files: File[]) {
  record(
    'select',
    files.map(({ name, size }) => ({ name, size })),
  )
  items.value = files.map((rawFile) => ({ id: rawFile.name, name: rawFile.name, rawFile }))
}

function updateItems(files: Attachment[]) {
  record(
    'items',
    files.map(({ id }) => id),
  )
  items.value = files
}
</script>

<template>
  <button type="button" @click="mounted = !mounted">{{ mounted ? 'Unmount A' : 'Mount A' }}</button>
  <button type="button" @click="speech?.onFinal('语音')">Speech final</button>
  <button type="button" @click="speech?.onError(new Error('denied'))">Speech error</button>
  <button type="button" @click="speech?.onEnd()">Speech end</button>
  <section v-if="mounted" aria-label="Business sender A">
    <TrSender v-model="draft" clearable @submit="(...args) => record('submit', ...args)" @clear="record('clear')">
      <template #header>
        <TrAttachments
          :items="items"
          variant="card"
          @remove="(file) => record('remove', file.id)"
          @update:items="updateItems"
        />
      </template>
      <template #actions-inline>
        <UploadButton aria-label="Choose attachment" @select="select" />
        <div role="group" aria-label="Voice action">
          <VoiceButton
            :speech-config="{ customHandler: handler }"
            @speech-start="record('start')"
            @speech-final="record('final', $event)"
            @speech-error="record('error', $event.message)"
            @speech-end="record('end')"
          />
        </div>
      </template>
    </TrSender>
  </section>
  <section aria-label="Business sender B"><TrSender @submit="(...args) => record('submit B', ...args)" /></section>
  <output data-testid="business-events">[{{ events.join(',') }}]</output>
</template>
