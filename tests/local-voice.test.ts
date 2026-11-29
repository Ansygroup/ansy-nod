import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalVoiceProvider } from '../src/providers/local-voice/index.ts';

function wavBytes(samples: number[], rate = 16000) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  bytes.set(Buffer.from('RIFF'), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(Buffer.from('WAVEfmt '), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  bytes.set(Buffer.from('data'), 36);
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, s, true));
  return bytes;
}

test('local voice provider transcribes and synthesizes via configured binaries', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nod-local-voice-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const piper = join(root, 'piper');
  const whisper = join(root, 'whisper-cli');
  const model = join(root, 'model.bin');
  const voice = join(root, 'voice.onnx');
  const wav = wavBytes([0, 1200, -1200, 0]);
  const wavB64 = Buffer.from(wav).toString('base64');
  await writeFile(piper, `#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--output_file" ] && out="$2"; shift; done\nprintf '%s' '${wavB64}' | base64 -d > "$out"\n`);
  await writeFile(whisper, `#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = "--output-file" ] && out="$2"; shift; done\nprintf 'hello world' > "$out.txt"\n`);
  await writeFile(model, 'x');
  await writeFile(voice, 'x');
  await chmod(piper, 0o755);
  await chmod(whisper, 0o755);

  const provider = createLocalVoiceProvider({
    whisperBin: whisper,
    whisperModel: model,
    piperBin: piper,
    piperVoice: voice,
  });
  assert.equal(provider.configured, true);
  assert.equal(provider.transcriptionConfigured, true);
  assert.equal(provider.defaultVoice, 'local:piper');
  assert.equal(provider.voices?.length, 1);
  const audio = await provider.synthesize('hello');
  assert.equal(audio.mimeType, 'audio/wav');
  assert.ok(audio.bytes.length > 44);
  const text = await provider.transcribe!({ bytes: wavBytes([0, 8000, -8000, 0]), mimeType: 'audio/wav', name: 'a.wav' });
  assert.equal(text, 'hello world');
});

test('local voice provider reports unconfigured without binaries', async () => {
  const provider = createLocalVoiceProvider({});
  assert.equal(provider.configured, false);
  assert.equal(provider.transcriptionConfigured, false);
  assert.deepEqual(provider.voices, []);
  await assert.rejects(provider.synthesize('hi'), { message: /NOD_PIPER_BIN/ });
  await assert.rejects(
    provider.transcribe!({ bytes: wavBytes([1, 2]), mimeType: 'audio/wav', name: 'a.wav' }),
    { message: /NOD_WHISPER_CPP_BIN/ },
  );
});
