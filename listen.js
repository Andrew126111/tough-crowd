// Web worker: turns recorded speech into timed text on this computer. The audio never leaves it.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const ready = pipeline('automatic-speech-recognition', 'onnx-community/whisper-base.en', { dtype: 'q8', device: 'wasm' });
ready.catch(() => {}); // reported when a transcription is asked for

onmessage = async ({ data: { id, audio } }) => {
  try {
    const out = await (await ready)(audio, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
    const end = audio.length / 16000;
    postMessage({ id, segments: out.chunks.map((c) => ({ start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? end, text: c.text.trim() })) });
  } catch (error) {
    postMessage({ id, error: String(error) });
  }
};
