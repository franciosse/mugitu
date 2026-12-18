// Browser signals for the Player: beeps (Web Audio), vibration, French voice announcements.

export class Signals {
  private ctx: AudioContext | null = null;
  sound = true;
  voice = false;
  vibration = true;

  /** Must be called from a user gesture (iOS/Safari audio unlock). */
  unlock() {
    if (typeof window === "undefined") return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx ??= new Ctx();
      void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
    // Warm up speech synthesis with an empty utterance (required on iOS).
    if (this.voice && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance("");
      window.speechSynthesis.speak(u);
    }
  }

  beep(frequency = 880, durationMs = 140, volume = 0.35) {
    if (!this.sound || !this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durationMs / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + durationMs / 1000 + 0.02);
  }

  /** 3-2-1 countdown tick. */
  tick() {
    this.beep(660, 120);
  }

  /** Phase change: long high beep. */
  phase(kind: "work" | "rest" | "transition") {
    this.beep(kind === "work" ? 1046 : 523, 450, 0.45);
    this.vibrate(kind === "work" ? [250, 80, 250] : [400]);
  }

  finish() {
    this.beep(784, 200);
    setTimeout(() => this.beep(1046, 500), 220);
    this.vibrate([200, 100, 200, 100, 400]);
  }

  vibrate(pattern: number | number[]) {
    if (!this.vibration || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* not supported */
    }
  }

  speak(text: string) {
    if (!this.voice || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "fr-FR";
    const fr = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith("fr"));
    if (fr) u.voice = fr;
    u.rate = 1.05;
    synth.speak(u);
  }
}
