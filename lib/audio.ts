/**
 * Christmas audio engine (Web Audio API)
 *
 * - Nếu có file `public/audio/christmas.mp3` (ví dụ tải từ Pixabay Music) → phát file đó (loop).
 * - Nếu không → tự tổng hợp "Jingle Bells" (giai điệu thuộc phạm vi công cộng — James Lord Pierpont, 1857)
 *   bằng bộ synth chuông + bass + pad + tiếng chuông xe tuần lộc, kèm reverb.
 * - Hiệu ứng âm thanh: pháo hoa (launch/boom/crackle) và tiếng chuông khi mở quà.
 */

const MUSIC_FILE = '/audio/christmas.mp3'

const BPM = 132
const SPB = 60 / BPM // seconds per beat
const LOOP_BEATS = 64
const LOOP_SEC = LOOP_BEATS * SPB

type Voice = 'lead' | 'bass' | 'pad' | 'bell'
interface MusicEvent {
  beat: number
  voice: Voice
  midi: number[]
  dur: number // beats
  vel: number
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

// ---- Bản nhạc: điệp khúc Jingle Bells (C major) --------------------------------
const E = 76, D = 74, C = 72, F = 77, G = 79
const MELODY: [number, number][] = [
  // Jingle bells, jingle bells, jingle all the way
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
  // Oh what fun it is to ride in a one-horse open sleigh, hey!
  [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
  [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
  // Jingle bells, jingle bells, jingle all the way
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
  // Oh what fun it is to ride in a one-horse open sleigh!
  [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
  [G, 1], [G, 1], [F, 1], [D, 1], [C, 4],
]

// Hợp âm mỗi ô nhịp: root (bass) + voicing (pad)
const CHORDS: Record<string, { root: number; pad: number[] }> = {
  C: { root: 36, pad: [60, 64, 67] },
  F: { root: 41, pad: [60, 65, 69] },
  D7: { root: 38, pad: [60, 62, 66] },
  G: { root: 43, pad: [59, 62, 67] },
  G7: { root: 43, pad: [59, 65, 67] },
}
const PROGRESSION = ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C']

function buildScore(): MusicEvent[] {
  const ev: MusicEvent[] = []
  let beat = 0
  for (const [m, d] of MELODY) {
    ev.push({ beat, voice: 'lead', midi: [m], dur: d, vel: 0.9 })
    beat += d
  }
  PROGRESSION.forEach((name, bar) => {
    const ch = CHORDS[name]
    const b0 = bar * 4
    ev.push({ beat: b0, voice: 'pad', midi: ch.pad, dur: 4, vel: 1 })
    // oom-pah bass: root – fifth – root – fifth
    ;[0, 1, 2, 3].forEach((k) =>
      ev.push({ beat: b0 + k, voice: 'bass', midi: [ch.root + (k % 2 ? 7 : 0)], dur: 1, vel: k === 0 ? 1 : 0.75 }),
    )
    // sleigh bells mỗi móc đơn, nhấn phách
    for (let k = 0; k < 8; k++)
      ev.push({ beat: b0 + k * 0.5, voice: 'bell', midi: [0], dur: 0.25, vel: k % 2 === 0 ? 1 : 0.55 })
  })
  return ev.sort((a, b) => a.beat - b.beat)
}

class ChristmasAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private music!: GainNode
  private sfx!: GainNode
  private reverbSend!: GainNode
  private noise!: AudioBuffer
  private mode: 'file' | 'synth' = 'synth'
  private mediaEl: HTMLAudioElement | null = null
  private score = buildScore()
  private evIdx = 0
  private loopIdx = 0
  private loopStart = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private enabled = true
  private initPromise: Promise<void> | null = null

  get ready() {
    return !!this.ctx
  }

  /** Phải gọi trong một user gesture (click) vì chính sách autoplay của trình duyệt */
  init(): Promise<void> {
    if (!this.initPromise) this.initPromise = this.doInit()
    return this.initPromise
  }

  private async doInit() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    this.ctx = ctx

    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    comp.connect(ctx.destination)

    this.master = ctx.createGain()
    this.master.gain.value = 0.85
    this.master.connect(comp)

    this.music = ctx.createGain()
    this.music.gain.value = 0.55
    this.music.connect(this.master)

    this.sfx = ctx.createGain()
    this.sfx.gain.value = 0.7
    this.sfx.connect(this.master)

    // Reverb tổng hợp (impulse response giảm dần theo hàm mũ)
    const reverb = ctx.createConvolver()
    reverb.buffer = this.makeImpulse(2.8, 2.6)
    this.reverbSend = ctx.createGain()
    this.reverbSend.gain.value = 0.35
    this.reverbSend.connect(reverb)
    reverb.connect(this.master)

    // White noise buffer dùng chung
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    if (ctx.state === 'suspended') await ctx.resume()

    // Ưu tiên file nhạc thật nếu đã đặt vào public/audio/
    try {
      const res = await fetch(MUSIC_FILE, { method: 'HEAD' })
      if (res.ok && (res.headers.get('content-type') ?? '').includes('audio')) {
        const el = new Audio(MUSIC_FILE)
        el.loop = true
        el.crossOrigin = 'anonymous'
        ctx.createMediaElementSource(el).connect(this.music)
        this.mediaEl = el
        this.mode = 'file'
      }
    } catch {
      /* dùng synth */
    }
  }

  private makeImpulse(seconds: number, decay: number) {
    const ctx = this.ctx!
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c)
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
    }
    return buf
  }

  // ---------------------------------------------------------------- music ----
  async playMusic() {
    await this.init()
    if (!this.enabled) return
    const ctx = this.ctx!
    this.music.gain.cancelScheduledValues(ctx.currentTime)
    this.music.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3)
    if (this.mode === 'file') {
      void this.mediaEl!.play().catch(() => {})
      return
    }
    if (this.timer) return
    this.evIdx = 0
    this.loopIdx = 0
    this.loopStart = ctx.currentTime + 0.15
    this.timer = setInterval(this.tick, 25)
    this.tick()
  }

  stopMusic() {
    if (!this.ctx) return
    this.music.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15)
    if (this.mode === 'file') setTimeout(() => this.mediaEl?.pause(), 500)
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  setEnabled(on: boolean) {
    this.enabled = on
    if (on) void this.playMusic()
    else this.stopMusic()
  }

  private tick = () => {
    const ctx = this.ctx!
    const horizon = ctx.currentTime + 0.25
    for (;;) {
      const ev = this.score[this.evIdx]
      const t = this.loopStart + this.loopIdx * LOOP_SEC + ev.beat * SPB
      if (t > horizon) break
      if (t >= ctx.currentTime - 0.02) this.playEvent(ev, t)
      this.evIdx++
      if (this.evIdx >= this.score.length) {
        this.evIdx = 0
        this.loopIdx++
      }
    }
  }

  private playEvent(ev: MusicEvent, t: number) {
    const dur = ev.dur * SPB
    switch (ev.voice) {
      case 'lead':
        this.celesta(mtof(ev.midi[0]), t, dur, 0.22 * ev.vel, this.music)
        break
      case 'bass':
        this.bass(mtof(ev.midi[0]), t, dur, 0.32 * ev.vel)
        break
      case 'pad':
        ev.midi.forEach((m) => this.pad(mtof(m), t, dur))
        break
      case 'bell':
        this.sleighBell(t, 0.05 * ev.vel)
        break
    }
  }

  /** Chuông/celesta FM: carrier sine + modulator tỉ lệ 3.5 → âm sắc kim loại */
  private celesta(f: number, t: number, dur: number, vel: number, out: AudioNode) {
    const ctx = this.ctx!
    const car = ctx.createOscillator()
    const mod = ctx.createOscillator()
    const modGain = ctx.createGain()
    const amp = ctx.createGain()
    car.frequency.value = f
    mod.frequency.value = f * 3.5
    modGain.gain.setValueAtTime(f * 1.6, t)
    modGain.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5)
    mod.connect(modGain).connect(car.frequency)

    const tail = Math.max(dur, 0.3) + 0.9
    amp.gain.setValueAtTime(0.0001, t)
    amp.gain.exponentialRampToValueAtTime(vel, t + 0.006)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + tail)
    car.connect(amp)
    amp.connect(out)
    amp.connect(this.reverbSend)

    // lớp triangle mềm phía dưới cho thân âm
    const body = ctx.createOscillator()
    const bodyAmp = ctx.createGain()
    body.type = 'triangle'
    body.frequency.value = f
    bodyAmp.gain.setValueAtTime(0.0001, t)
    bodyAmp.gain.exponentialRampToValueAtTime(vel * 0.45, t + 0.02)
    bodyAmp.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25)
    body.connect(bodyAmp).connect(out)

    ;[car, mod, body].forEach((o) => {
      o.start(t)
      o.stop(t + tail + 0.05)
    })
  }

  private bass(f: number, t: number, dur: number, vel: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    const lp = ctx.createBiquadFilter()
    o.type = 'triangle'
    o.frequency.value = f
    lp.type = 'lowpass'
    lp.frequency.value = 600
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vel, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.9)
    o.connect(lp).connect(g).connect(this.music)
    o.start(t)
    o.stop(t + dur)
  }

  private pad(f: number, t: number, dur: number) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1100
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.022, t + 0.35)
    g.gain.setValueAtTime(0.022, t + dur - 0.2)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4)
    lp.connect(g)
    g.connect(this.music)
    g.connect(this.reverbSend)
    for (const detune of [-7, 7]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = detune
      o.connect(lp)
      o.start(t)
      o.stop(t + dur + 0.5)
    }
  }

  private noiseBurst(t: number, opts: { type: BiquadFilterType; freq: number; q?: number; gain: number; decay: number; out?: AudioNode }) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = opts.type
    f.frequency.value = opts.freq
    if (opts.q) f.Q.value = opts.q
    const g = ctx.createGain()
    g.gain.setValueAtTime(opts.gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.decay)
    src.connect(f).connect(g).connect(opts.out ?? this.sfx)
    src.start(t, Math.random() * 1.5)
    src.stop(t + opts.decay + 0.05)
    return { src, filter: f, gain: g }
  }

  private sleighBell(t: number, vel: number) {
    this.noiseBurst(t, { type: 'highpass', freq: 7000, gain: vel, decay: 0.09, out: this.music })
    this.noiseBurst(t + 0.012, { type: 'bandpass', freq: 9500, q: 4, gain: vel * 0.8, decay: 0.07, out: this.music })
  }

  // ------------------------------------------------------------------ sfx ----
  private get sfxOk() {
    return this.ctx && this.enabled && this.ctx.state === 'running'
  }

  /** Tiếng pháo bay lên */
  launch() {
    if (!this.sfxOk) return
    const t = this.ctx!.currentTime
    const { filter } = this.noiseBurst(t, { type: 'bandpass', freq: 600, q: 2, gain: 0.08, decay: 0.9 })
    filter.frequency.exponentialRampToValueAtTime(3500, t + 0.8)
  }

  /** Tiếng nổ + lách tách. distance: 0 (gần) → 1 (xa) */
  boom(distance = 0.5) {
    if (!this.sfxOk) return
    const t = this.ctx!.currentTime + distance * 0.15
    const vol = 0.9 - distance * 0.45
    this.noiseBurst(t, { type: 'lowpass', freq: 220, gain: vol, decay: 1.6 })
    this.noiseBurst(t, { type: 'lowpass', freq: 1200, gain: vol * 0.35, decay: 0.35 })
    for (let i = 0; i < 14; i++) {
      const ct = t + 0.25 + Math.random() * 1.1
      this.noiseBurst(ct, { type: 'highpass', freq: 3000 + Math.random() * 4000, gain: 0.05 + Math.random() * 0.06, decay: 0.03 })
    }
  }

  /** Arpeggio chuông khi mở quà */
  chime() {
    if (!this.sfxOk) return
    const t = this.ctx!.currentTime
    ;[84, 88, 91, 96].forEach((m, i) => this.celesta(mtof(m), t + i * 0.07, 0.3, 0.12, this.sfx))
  }

  // ---------------------------------------------------- hiệu ứng hoạt hình ----
  /** Quét tần số (hoạt hình "boing", "pop", "squeak"…) */
  private sweep(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const ctx = this.ctx!
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.sfx)
    o.start(t)
    o.stop(t + dur + 0.02)
    return o
  }

  /** Lò xo nảy */
  boing() {
    if (!this.sfxOk) return
    const o = this.sweep('sine', 180, 520, 0.35, 0.3)
    const lfo = this.ctx!.createOscillator()
    const lg = this.ctx!.createGain()
    lfo.frequency.value = 22
    lg.gain.value = 40
    lfo.connect(lg).connect(o.frequency)
    lfo.start()
    lfo.stop(this.ctx!.currentTime + 0.4)
  }

  /** Tiếng chim cánh cụt kêu chíp */
  squeak() {
    if (!this.sfxOk) return
    const base = 900 + Math.random() * 400
    this.sweep('triangle', base, base * 1.8, 0.09, 0.15)
    this.sweep('triangle', base * 1.2, base * 2.1, 0.08, 0.12, 0.11)
  }

  /** Bong bóng nổ "pop" */
  pop() {
    if (!this.sfxOk) return
    this.sweep('sine', 600 + Math.random() * 300, 120, 0.12, 0.25)
  }

  /** Ném bóng tuyết "vút" */
  whoosh() {
    if (!this.sfxOk) return
    const t = this.ctx!.currentTime
    const { filter } = this.noiseBurst(t, { type: 'bandpass', freq: 400, q: 1.5, gain: 0.12, decay: 0.45 })
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.4)
  }

  /** Bóng tuyết vỡ "bụp" */
  splat() {
    if (!this.sfxOk) return
    const t = this.ctx!.currentTime
    this.noiseBurst(t, { type: 'lowpass', freq: 900, gain: 0.35, decay: 0.18 })
    this.noiseBurst(t, { type: 'highpass', freq: 4000, gain: 0.08, decay: 0.12 })
  }

  /** "Ho ho ho!" — 3 âm trầm có formant nguyên âm "o" */
  hoho() {
    if (!this.sfxOk) return
    const ctx = this.ctx!
    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.28
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(140 - i * 8, t)
      o.frequency.exponentialRampToValueAtTime(105 - i * 8, t + 0.22)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24)
      const out = ctx.createGain()
      out.gain.value = 0.6
      for (const [f, q, a] of [
        [450, 6, 1],
        [800, 8, 0.5],
      ]) {
        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = f
        bp.Q.value = q
        const ga = ctx.createGain()
        ga.gain.value = a
        o.connect(bp).connect(ga).connect(g)
      }
      g.connect(out).connect(this.sfx)
      out.connect(this.reverbSend)
      o.start(t)
      o.stop(t + 0.26)
    }
  }
}

/** Singleton dùng chung toàn app (an toàn với React StrictMode) */
export const audio = typeof window !== 'undefined' ? new ChristmasAudio() : (null as unknown as ChristmasAudio)
