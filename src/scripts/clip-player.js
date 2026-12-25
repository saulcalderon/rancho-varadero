/* ============================================================================
   clip-player — draws exact frames of a scroll-scrubbed clip
   ----------------------------------------------------------------------------
   Two implementations with the same surface, chosen once per page by `pickSource()`:

   CanvasClip  WebCodecs. Streams the MP4, reads its sample table and decodes frame N straight into a <canvas> as
               soon as N's bytes have arrived (no need to wait for the whole file). A canvas keeps its last frame
               until the next one is drawn, so there is never a blank or half-seeked picture. Scrolling forward
               decodes one frame per step instead of seeking from the previous keyframe every time.
   VideoClip   Fallback for browsers without WebCodecs: a <video> moved with currentTime.

   Surface: el, frames, complete, shown, drawn, load(), open(), close(), want(frame), paint(), destroy().
   CanvasClip needs clips WITHOUT frame reordering (HEVC with bframes=0; AV1 always qualifies) and `+faststart`.
   scripts/codificar-clips.sh produces them that way.
   ========================================================================== */

const FPS = 24;
const STALL_MS = 6000;
const COLOR = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false };

/**
 * Best way to play the clips here. Prefers a codec the device decodes in hardware, in the order given (smallest files
 * first); then any codec it can decode at all; then the <video> fallback.
 * @param {{ name: string, codec: string }[]} codecs
 * @param {string} [forced] name of a codec to use no matter what ("h264" forces the <video> fallback)
 */
export async function pickSource(codecs, width, height, forced) {
  if (!('VideoDecoder' in window) || forced === 'h264') return 'h264';
  const list = forced ? codecs.filter((c) => c.name === forced) : codecs;
  const supported = async (codec, hardwareAcceleration) => {
    try {
      const r = await VideoDecoder.isConfigSupported({ codec, codedWidth: width, codedHeight: height, hardwareAcceleration });
      return !!r.supported;
    } catch {
      return false;
    }
  };
  const efficient = async (codec) => {
    try {
      const video = { contentType: `video/mp4; codecs="${codec}"`, width, height, bitrate: 8e6, framerate: FPS };
      return (await navigator.mediaCapabilities.decodingInfo({ type: 'file', video })).powerEfficient;
    } catch {
      return true;
    }
  };
  for (const c of list) if ((await supported(c.codec, 'prefer-hardware')) && (await efficient(c.codec))) return c.name;
  for (const c of list) if (await supported(c.codec, 'no-preference')) return c.name;
  return 'h264';
}

/**
 * Downloads clip.url into clip.data, calling onBytes() as it grows. Called again after a failure, it asks only for the
 * bytes that are missing. A connection can die without any error, so it gives up when nothing arrives for a while.
 */
async function download(clip, priority, onBytes = () => {}) {
  if (clip.size && clip.size === clip.total) return;
  const abort = new AbortController();
  clip.abort = abort;
  let stalled = false;
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stalled = true; abort.abort(); }, STALL_MS);
  };
  try {
    alive();
    const headers = clip.size ? { Range: `bytes=${clip.size}-` } : {};
    const res = await fetch(clip.url, { priority, headers, signal: abort.signal });
    if (!res.ok || !res.body) throw new Error(res.status + ' ' + clip.url);
    if (res.status !== 206) {
      clip.size = 0; // the whole file again: the same bytes land in the same place
      clip.total = Number(res.headers.get('content-length')) || 0;
      if (clip.data.length < clip.total) clip.data = new Uint8Array(clip.total);
    }
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      if (clip.size + value.length > clip.data.length) {
        const bigger = new Uint8Array(Math.max(clip.data.length * 2, clip.size + value.length));
        bigger.set(clip.data.subarray(0, clip.size));
        clip.data = bigger;
      }
      clip.data.set(value, clip.size);
      clip.size += value.length;
      onBytes();
    }
    if (clip.total && clip.size < clip.total) throw new Error('incomplete ' + clip.url);
  } catch (e) {
    throw stalled ? new Error('stalled ' + clip.url) : e;
  } finally {
    clearTimeout(timer);
  }
}

export class CanvasClip {
  constructor(url, onChange) {
    this.url = url;
    this.onChange = onChange;
    this.el = document.createElement('canvas');
    this.el.className = 'sw-scene__clip';
    this.ctx = this.el.getContext('2d', { alpha: false });
    this.frames = 0; // frames in the clip, known once the header arrives
    this.got = 0; // frames whose bytes have arrived, always a prefix of the clip
    this.complete = false;
    this.shown = false; // the canvas holds a real frame
    this.drawn = -1;
    this.failed = false;
    this.target = 0;
    this.table = null;
    this.data = new Uint8Array(0);
    this.size = 0;
    this.decoder = null;
    this.next = null; // decoded frame waiting for the next paint()
    this.errors = 0;
    this.stalls = 0; // times in a row the decoder had to be flushed to let go of a frame
    this.flushing = false;
  }

  // ---- download ----
  async load(priority) {
    await download(this, priority, () => {
      this.table ??= readSampleTable(this.data.subarray(0, this.size));
      if (!this.table) return;
      this.frames = this.table.samples.length;
      const before = this.got;
      while (this.got < this.frames && this.table.samples[this.got].end <= this.size) this.got++;
      if (this.got > before) { this.#feed(); this.onChange(); }
    });
    if (!this.table || this.got < this.frames) throw new Error('incomplete ' + this.url);
    this.complete = true;
  }

  // ---- decode ----
  open() {
    if (this.decoder || this.failed || !this.table) return;
    const { codec, description, width, height } = this.table;
    if (this.el.width !== width) { this.el.width = width; this.el.height = height; }
    this.fed = -1;
    this.pending = 0; // chunks sent to the decoder that have not come back as frames yet
    this.needsKey = true;
    this.flushing = false;
    this.asked = new Set();
    const decoder = new VideoDecoder({
      output: (frame) => { if (this.decoder === decoder) this.#output(frame); else frame.close(); },
      error: (e) => { if (this.decoder === decoder) this.#error(e); },
    });
    this.decoder = decoder;
    try {
      decoder.configure({ codec, description, codedWidth: width, codedHeight: height, colorSpace: COLOR, optimizeForLatency: true });
    } catch (e) {
      this.#error(e);
    }
  }

  want(frame) {
    this.target = frame;
    this.#feed();
  }

  /** Sends the decoder what it needs for the wanted frame, or for the closest earlier one already downloaded. */
  #feed() {
    if (!this.decoder || !this.got) return;
    const goal = Math.min(this.target, this.got - 1);
    if (goal === this.fed || (goal === this.drawn && !this.pending)) return;
    const { samples } = this.table;
    let key = goal;
    while (!samples[key].key) key--;
    // Going forward inside the same group of frames only decodes the new ones; anything else restarts at a keyframe.
    const onward = !this.needsKey && goal > this.fed && this.fed >= key;
    // Never pile up work: a jump waits for the current decode, a continuation may run slightly ahead of it.
    if (this.pending > (onward ? 4 : 0)) return;
    for (let i = onward ? this.fed + 1 : key; i <= goal; i++) {
      const s = samples[i];
      this.pending++;
      this.decoder.decode(new EncodedVideoChunk({
        type: s.key ? 'key' : 'delta', timestamp: Math.round((i * 1e6) / FPS), data: this.data.subarray(s.start, s.end),
      }));
    }
    this.fed = goal;
    this.needsKey = false;
    this.asked.add(goal);
    clearTimeout(this.timer);
    // Some decoders hold frames back until more input arrives. If that happens, flush; if it keeps happening, always flush.
    if (this.stalls >= 2) this.#flush();
    else this.timer = setTimeout(() => { this.stalls++; this.#flush(); }, 200);
  }

  #flush() {
    const decoder = this.decoder;
    if (!decoder || decoder.state !== 'configured' || !this.pending) return;
    this.needsKey = true;
    this.flushing = true;
    decoder.flush().then(() => {
      if (this.decoder !== decoder) return;
      this.flushing = false;
      this.pending = 0;
      this.#feed();
    }).catch(() => {});
  }

  #output(frame) {
    const i = Math.round((frame.timestamp * FPS) / 1e6);
    this.pending = Math.max(0, this.pending - 1);
    if (!this.pending) clearTimeout(this.timer);
    if (!this.flushing) this.stalls = 0;
    if (this.asked.has(i)) {
      this.asked.delete(i);
      this.next?.close();
      this.next = frame;
      this.onChange();
    } else {
      frame.close();
    }
    this.#feed();
  }

  /** Browsers may reclaim an idle decoder (QuotaExceededError). The canvas keeps its picture; open() starts another. */
  #error(e) {
    this.reason = String((e && e.message) || e);
    this.decoder = null;
    clearTimeout(this.timer);
    if (e?.name !== 'QuotaExceededError' && ++this.errors > 3) this.failed = this.broken = true;
    this.onChange();
  }

  /** Puts the latest decoded frame on the canvas. Call from requestAnimationFrame. */
  paint() {
    if (!this.next) return false;
    this.ctx.drawImage(this.next, 0, 0, this.el.width, this.el.height);
    this.drawn = Math.round((this.next.timestamp * FPS) / 1e6);
    this.next.close();
    this.next = null;
    this.shown = true;
    return true;
  }

  /** Frees the decoder and the canvas memory; the downloaded bytes stay. */
  close() {
    clearTimeout(this.timer);
    this.next?.close();
    this.next = null;
    const decoder = this.decoder;
    this.decoder = null;
    if (decoder && decoder.state !== 'closed') decoder.close();
    if (this.shown) this.el.width = this.el.height = 0;
    this.shown = false;
    this.drawn = -1;
  }

  destroy() {
    this.abort?.abort();
    this.close();
    this.el.remove();
  }
}

export class VideoClip {
  constructor(url, onChange) {
    this.url = url;
    this.onChange = onChange;
    this.frames = 0;
    this.got = 0;
    this.complete = false;
    this.shown = false;
    this.drawn = -1;
    this.failed = false;
    this.target = 0;
    this.data = new Uint8Array(0);
    this.size = 0;
    const v = document.createElement('video');
    v.className = 'sw-scene__clip';
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.setAttribute('tabindex', '-1');
    v.disablePictureInPicture = true; v.setAttribute('disableremoteplayback', '');
    v.addEventListener('loadedmetadata', () => { this.frames = Math.round(v.duration * FPS); this.got = this.frames; onChange(); });
    v.addEventListener('seeked', () => { this.landed = this.asked; onChange(); });
    v.addEventListener('error', () => { this.failed = !!v.src; this.reason = v.error?.message; onChange(); });
    this.el = v;
  }

  async load(priority) {
    await download(this, priority);
    this.src = URL.createObjectURL(new Blob([this.data.subarray(0, this.size)], { type: 'video/mp4' }));
    this.data = new Uint8Array(0);
    this.el.src = this.src;
    this.complete = true;
    this.prime();
  }

  /** Old iOS neither loads nor seeks a video that has never played: play and pause it once, before it is ever shown. */
  prime() {
    if (this.primed || !this.src || !window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
    this.el.play().then(() => { this.primed = true; this.el.pause(); this.asked = -1; this.want(this.target); }).catch(() => {});
  }

  open() {}

  want(frame) {
    this.target = frame;
    if (!this.frames || this.el.seeking || !this.el.paused || this.asked === frame) return;
    this.asked = frame;
    this.el.currentTime = (frame + 0.5) / FPS;
  }

  paint() {
    if (this.landed == null || this.landed === this.drawn) return false;
    this.drawn = this.landed;
    this.shown = true;
    this.want(this.target);
    return true;
  }

  close() {}

  destroy() {
    this.abort?.abort();
    this.el.removeAttribute('src');
    if (this.src) URL.revokeObjectURL(this.src);
    this.el.remove();
  }
}

// ---- MP4 ----

/** Reads the header of a single-track, faststart MP4. Returns null while it is still incomplete. */
export function readSampleTable(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  const boxes = (from, to) => {
    const found = {};
    for (let at = from; at + 8 <= to; ) {
      const size = view.getUint32(at) || to - at;
      found[type(at + 4)] = { at: at + 8, end: at + size };
      if (size < 8) break;
      at += size;
    }
    return found;
  };
  const moov = boxes(0, bytes.length).moov;
  if (!moov || moov.end > bytes.length) return null;
  const inside = (box, ...path) => path.reduce((b, name) => boxes(b.at, b.end)[name], box);
  const stbl = inside(moov, 'trak', 'mdia', 'minf', 'stbl');
  const { stsd, stsz, stsc, stco, co64, stss } = boxes(stbl.at, stbl.end);

  // Codec: the sample entry starts after the version, flags and entry count (8 bytes); its own boxes, 78 bytes in.
  const entry = stsd.at + 8;
  const width = view.getUint16(entry + 8 + 24);
  const height = view.getUint16(entry + 8 + 26);
  const { av1C, hvcC } = boxes(entry + 8 + 78, stsd.end);
  let codec, description;
  if (av1C) {
    codec = av1Codec(bytes.subarray(av1C.at, av1C.end));
  } else {
    description = bytes.slice(hvcC.at, hvcC.end);
    codec = hevcCodec(description);
  }

  // Samples: size of each one, how many go in each chunk, and where each chunk starts.
  const fixed = view.getUint32(stsz.at + 4);
  const count = view.getUint32(stsz.at + 8);
  const keys = new Set();
  if (stss) for (let i = 0, n = view.getUint32(stss.at + 4); i < n; i++) keys.add(view.getUint32(stss.at + 8 + i * 4) - 1);
  const runs = view.getUint32(stsc.at + 4);
  const chunks = view.getUint32((stco || co64).at + 4);
  const samples = [];
  for (let chunk = 0, run = 0; chunk < chunks; chunk++) {
    while (run + 1 < runs && view.getUint32(stsc.at + 8 + (run + 1) * 12) <= chunk + 1) run++;
    let start = stco ? view.getUint32(stco.at + 8 + chunk * 4) : Number(view.getBigUint64(co64.at + 8 + chunk * 8));
    for (let k = view.getUint32(stsc.at + 8 + run * 12 + 4); k > 0 && samples.length < count; k--) {
      const i = samples.length;
      const end = start + (fixed || view.getUint32(stsz.at + 12 + i * 4));
      samples.push({ start, end, key: !stss || keys.has(i) });
      start = end;
    }
  }
  return { codec, description, width, height, samples };
}

function av1Codec(c) {
  const level = String(c[1] & 31).padStart(2, '0');
  return `av01.${c[1] >> 5}.${level}${c[2] & 128 ? 'H' : 'M'}.${c[2] & 64 ? '10' : '08'}`;
}

function hevcCodec(c) {
  let compat = ((c[2] << 24) | (c[3] << 16) | (c[4] << 8) | c[5]) >>> 0;
  let reversed = 0;
  for (let i = 0; i < 32; i++) { reversed = ((reversed << 1) | (compat & 1)) >>> 0; compat >>>= 1; }
  const constraints = [...c.subarray(6, 12)];
  while (constraints.length && !constraints.at(-1)) constraints.pop();
  const profile = ['', 'A', 'B', 'C'][c[1] >> 6] + (c[1] & 31);
  return ['hvc1', profile, reversed.toString(16), (c[1] & 32 ? 'H' : 'L') + c[12], ...constraints.map((x) => x.toString(16))].join('.');
}
