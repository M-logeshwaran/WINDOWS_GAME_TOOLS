import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export type SoundEventKey = "nav" | "switch" | "launch" | "error" | "notification" | "startup";

export const SOUND_EVENTS: { key: SoundEventKey; label: string; sub: string }[] = [
  { key: "nav", label: "Navigation", sub: "Moving between items in rows and lists" },
  { key: "switch", label: "Section switch", sub: "Home / Library / Game Tuning / Search / History / Profile / Settings" },
  { key: "launch", label: "Game launch", sub: "Plays when you launch a game" },
  { key: "error", label: "Error", sub: "Launch failures and network problems" },
  { key: "notification", label: "Notification", sub: "Toasts like \"Game Added\"" },
  { key: "startup", label: "Startup", sub: "GameFun startup reveal" },
];

export interface AudioEngineSettings {
  master: number; // 0 to 100
  bg_music_volume: number; // 0 to 100
  bg_music_enabled: boolean;
  sfx_enabled: boolean;
  events: Partial<Record<SoundEventKey, string>>;
}

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private actx: AudioContext | null = null;
  private musicAudio: HTMLAudioElement | null = null;
  private previewAudio: HTMLAudioElement | null = null;
  private previewBufferSource: AudioBufferSourceNode | null = null;
  private wasPlayingBeforeGame = false;
  private wasPlayingBeforeBlur = false;

  private audioBufferCache = new Map<string, AudioBuffer>();
  private audioDataUrlCache = new Map<string, string>();
  private pendingDecodePromises = new Map<string, Promise<AudioBuffer | null>>();

  public settings: AudioEngineSettings = {
    master: 80,
    bg_music_volume: 45,
    bg_music_enabled: true,
    sfx_enabled: true,
    events: {},
  };

  private currentMusicPath = "";

  private constructor() {
    // Unlock AudioContext on first user gesture
    const unlock = () => {
      this.ensureAudioContext();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true, passive: true });
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  public async ensureAudioContext(): Promise<AudioContext | null> {
    try {
      if (!this.actx || this.actx.state === "closed") {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          this.actx = new AudioContextClass();
        }
        this.audioBufferCache.clear();
      }
      if (this.actx && this.actx.state === "suspended") {
        await this.actx.resume().catch(() => {});
      }
      return this.actx;
    } catch (err) {
      console.warn("[GameFun Audio] AudioContext init error:", err);
      return null;
    }
  }

  public updateSettings(newSettings: Partial<AudioEngineSettings>) {
    this.settings = { ...this.settings, ...newSettings };
    this.applyMusicVolume();
  }

  // --- Background Music Management ---

  public setBackgroundMusic(path: string | null, volume?: number, enabled?: boolean) {
    if (volume !== undefined) this.settings.bg_music_volume = volume;
    if (enabled !== undefined) this.settings.bg_music_enabled = enabled;

    if (!path || path.trim() === "") {
      this.stopBackgroundMusic();
      this.currentMusicPath = "";
      return;
    }

    const pathChanged = path !== this.currentMusicPath;
    this.currentMusicPath = path;

    if (!this.settings.bg_music_enabled) {
      this.stopBackgroundMusic();
      return;
    }

    if (pathChanged || !this.musicAudio || this.musicAudio.paused) {
      this.playBackgroundMusic(path);
    }
  }

  public playBackgroundMusic(path?: string) {
    const targetPath = path || this.currentMusicPath;
    if (!targetPath || !this.settings.bg_music_enabled) return;

    try {
      if (!this.musicAudio) {
        this.musicAudio = new Audio();
        this.musicAudio.loop = true;
      }

      const fileSrc = convertFileSrc(targetPath);
      if (this.musicAudio.src !== fileSrc) {
        this.musicAudio.src = fileSrc;
      }

      this.applyMusicVolume();
      this.musicAudio.play().catch(() => {
        // Autoplay may wait for user gesture
      });
      this.wasPlayingBeforeGame = true;
      this.wasPlayingBeforeBlur = true;
    } catch (err) {
      console.warn("[GameFun Audio] playBackgroundMusic error:", err);
    }
  }

  public stopBackgroundMusic() {
    if (this.musicAudio) {
      try {
        this.musicAudio.pause();
        this.musicAudio.currentTime = 0;
      } catch {}
    }
    this.wasPlayingBeforeGame = false;
    this.wasPlayingBeforeBlur = false;
  }

  public toggleBackgroundMusic(): boolean {
    if (!this.currentMusicPath || !this.settings.bg_music_enabled) return false;
    if (!this.musicAudio) {
      this.playBackgroundMusic(this.currentMusicPath);
      return true;
    }

    if (this.musicAudio.paused) {
      this.playBackgroundMusic(this.currentMusicPath);
      return true;
    } else {
      this.musicAudio.pause();
      this.wasPlayingBeforeGame = false;
      this.wasPlayingBeforeBlur = false;
      return false;
    }
  }

  public isMusicPlaying(): boolean {
    return Boolean(this.musicAudio && !this.musicAudio.paused);
  }

  public applyMusicVolume() {
    if (!this.musicAudio) return;
    const effectiveVol =
      (Math.max(0, Math.min(100, this.settings.master)) / 100) *
      (Math.max(0, Math.min(100, this.settings.bg_music_volume)) / 100);
    this.musicAudio.volume = Math.max(0, Math.min(1, effectiveVol));
  }

  // --- Game State Audio Handlers ---

  public pauseMusicForGame() {
    this.wasPlayingBeforeGame = Boolean(this.musicAudio && !this.musicAudio.paused);
    if (this.musicAudio) {
      this.musicAudio.pause();
    }
    this.stopPreview();
  }

  public resumeMusicAfterGame() {
    this.ensureAudioContext();
    if (this.wasPlayingBeforeGame && this.settings.bg_music_enabled && this.currentMusicPath) {
      this.playBackgroundMusic(this.currentMusicPath);
    }
  }

  public handleWindowBlur() {
    if (this.musicAudio && !this.musicAudio.paused) {
      this.wasPlayingBeforeBlur = true;
      this.musicAudio.pause();
    }
  }

  public handleWindowFocus() {
    this.ensureAudioContext();
    if (this.wasPlayingBeforeBlur && !document.hidden && this.settings.bg_music_enabled && this.currentMusicPath) {
      if (this.musicAudio && this.musicAudio.paused) {
        this.musicAudio.play().catch(() => {});
      }
    }
  }

  // --- Custom File Decoding & Playback ---

  public async getAudioDataUrl(path: string): Promise<string | null> {
    if (this.audioDataUrlCache.has(path)) {
      return this.audioDataUrlCache.get(path)!;
    }
    try {
      const dataUrl = await invoke<string>("read_audio_file_as_data_url", { path });
      this.audioDataUrlCache.set(path, dataUrl);
      return dataUrl;
    } catch (err) {
      console.warn("[GameFun Audio] Native audio file read failed:", path, err);
      return null;
    }
  }

  public async getAudioBuffer(path: string): Promise<AudioBuffer | null> {
    if (this.audioBufferCache.has(path)) {
      return this.audioBufferCache.get(path)!;
    }
    if (this.pendingDecodePromises.has(path)) {
      return this.pendingDecodePromises.get(path)!;
    }

    const decodePromise = (async (): Promise<AudioBuffer | null> => {
      try {
        const actx = await this.ensureAudioContext();
        if (!actx) return null;

        const dataUrl = await this.getAudioDataUrl(path);
        if (!dataUrl) return null;

        const res = await fetch(dataUrl);
        const arrayBuf = await res.arrayBuffer();

        const audioBuffer = await new Promise<AudioBuffer>((resolve, reject) => {
          actx.decodeAudioData(
            arrayBuf.slice(0),
            (decoded) => resolve(decoded),
            (decodeErr) => reject(decodeErr)
          );
        });

        this.audioBufferCache.set(path, audioBuffer);
        return audioBuffer;
      } catch (err) {
        console.warn("[GameFun Audio] Failed to decode sound for", path, err);
        return null;
      } finally {
        this.pendingDecodePromises.delete(path);
      }
    })();

    this.pendingDecodePromises.set(path, decodePromise);
    return decodePromise;
  }

  private async playAudioBuffer(buffer: AudioBuffer, volume: number): Promise<boolean> {
    try {
      const actx = await this.ensureAudioContext();
      if (!actx) return false;

      const source = actx.createBufferSource();
      const gainNode = actx.createGain();
      gainNode.gain.value = Math.max(0, Math.min(1, volume));

      source.buffer = buffer;
      source.connect(gainNode);
      gainNode.connect(actx.destination);

      source.onended = () => {
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {}
      };

      source.start(0);
      return true;
    } catch (err) {
      console.warn("[GameFun Audio] Failed to play AudioBuffer:", err);
      return false;
    }
  }

  // --- Sound Effects Trigger ---

  public async playSound(kind: SoundEventKey) {
    if (!this.settings.sfx_enabled) return;

    const volume = Math.max(0, Math.min(1, this.settings.master / 100));
    if (volume <= 0.001) return;

    const customPath = this.settings.events[kind];
    if (customPath && customPath.trim() !== "") {
      const cached = this.audioBufferCache.get(customPath);
      if (cached && (await this.playAudioBuffer(cached, volume))) {
        return;
      }

      const buffer = await this.getAudioBuffer(customPath);
      if (buffer && (await this.playAudioBuffer(buffer, volume))) {
        return;
      }

      const dataUrl = await this.getAudioDataUrl(customPath);
      if (dataUrl) {
        try {
          const a = new Audio(dataUrl);
          a.volume = volume;
          await a.play();
          return;
        } catch {}
      }
    }

    this.playSynthTone(kind, volume);
  }

  public playSynthTone(kind: SoundEventKey, volume: number) {
    const actx = this.actx;
    if (!actx) {
      this.ensureAudioContext();
      return;
    }

    try {
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      const gain = actx.createGain();

      osc.connect(gain);
      gain.connect(actx.destination);

      switch (kind) {
        case "nav":
          osc.type = "sine";
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);
          gain.gain.setValueAtTime(0.08 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
          osc.start(now);
          osc.stop(now + 0.045);
          break;

        case "switch":
          osc.type = "sine";
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);
          gain.gain.setValueAtTime(0.12 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
          osc.start(now);
          osc.stop(now + 0.075);
          break;

        case "launch":
          osc.type = "sine";
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(680, now + 0.12);
          osc.frequency.exponentialRampToValueAtTime(1020, now + 0.22);
          gain.gain.setValueAtTime(0.2 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
          osc.start(now);
          osc.stop(now + 0.23);
          break;

        case "error":
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.setValueAtTime(150, now + 0.07);
          gain.gain.setValueAtTime(0.18 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
          osc.start(now);
          osc.stop(now + 0.16);
          break;

        case "notification":
          osc.type = "sine";
          osc.frequency.setValueAtTime(780, now);
          osc.frequency.exponentialRampToValueAtTime(1040, now + 0.09);
          gain.gain.setValueAtTime(0.15 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
          osc.start(now);
          osc.stop(now + 0.095);
          break;

        case "startup":
          osc.type = "sine";
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);
          gain.gain.setValueAtTime(0.22 * volume, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
          osc.start(now);
          osc.stop(now + 0.36);
          break;
      }
    } catch {}
  }

  // --- Sound Preview ---

  public stopPreview() {
    if (this.previewBufferSource) {
      try {
        this.previewBufferSource.stop();
        this.previewBufferSource.disconnect();
      } catch {}
      this.previewBufferSource = null;
    }
    if (this.previewAudio) {
      try {
        this.previewAudio.pause();
        this.previewAudio.currentTime = 0;
        this.previewAudio.src = "";
      } catch {}
      this.previewAudio = null;
    }
  }

  public async previewSound(key: SoundEventKey) {
    this.stopPreview();

    const volume = Math.max(0, Math.min(1, this.settings.master / 100));
    if (volume <= 0.001) return;

    const customPath = this.settings.events[key];
    if (customPath && customPath.trim() !== "") {
      const buffer = await this.getAudioBuffer(customPath);
      if (buffer) {
        try {
          const actx = await this.ensureAudioContext();
          if (actx) {
            const source = actx.createBufferSource();
            const gainNode = actx.createGain();
            gainNode.gain.value = volume;
            source.buffer = buffer;
            source.connect(gainNode);
            gainNode.connect(actx.destination);
            this.previewBufferSource = source;
            source.onended = () => {
              if (this.previewBufferSource === source) {
                this.previewBufferSource = null;
              }
              try {
                source.disconnect();
                gainNode.disconnect();
              } catch {}
            };
            source.start(0);
            return;
          }
        } catch (err) {
          console.warn("[GameFun Audio] Preview buffer error:", err);
        }
      }

      const dataUrl = await this.getAudioDataUrl(customPath);
      if (dataUrl) {
        try {
          const a = new Audio(dataUrl);
          a.volume = volume;
          this.previewAudio = a;
          a.onended = () => {
            if (this.previewAudio === a) this.previewAudio = null;
          };
          await a.play();
          return;
        } catch {}
      }
    }

    this.playSynthTone(key, volume);
  }

  public clearAudioCache() {
    this.stopPreview();
    this.stopBackgroundMusic();
    this.audioBufferCache.clear();
    this.audioDataUrlCache.clear();
    this.pendingDecodePromises.clear();
  }

  public removeCustomSound(key: SoundEventKey) {
    const customPath = this.settings.events[key];
    if (customPath) {
      this.audioBufferCache.delete(customPath);
      this.audioDataUrlCache.delete(customPath);
      this.pendingDecodePromises.delete(customPath);
    }
    const events = { ...this.settings.events };
    delete events[key];
    this.settings.events = events;
  }
}

export const audioEngine = AudioEngine.getInstance();
