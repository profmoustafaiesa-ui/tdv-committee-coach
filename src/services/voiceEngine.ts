export interface RecordedAudioResult {
  blob: Blob;
  base64: string;
  mimeType: string;
  objectUrl: string;
  durationSeconds: number;
}

interface AndroidVoiceInterface {
  isAvailable: () => boolean;
  speak: (text: string, lang: string, rate: number) => void;
  stopSpeak: () => void;
  openTtsSettings: () => void;
  startRecording: () => boolean;
  getRecordingAmplitude: () => number;
  stopRecording: () => void;
  cancelRecording: () => void;
  startStt: (lang: string) => void;
  stopStt: () => void;
}

interface VoiceWindow extends Window {
  AndroidVoice?: AndroidVoiceInterface;
  __onAndroidRecDone?: (base64: string, durationSec: number, mimeType: string) => void;
  __onAndroidRecError?: (msg: string) => void;
  __onAndroidSttResult?: (text: string, kind: string) => void;
  __onAndroidSttError?: (msg: string) => void;
  __onAndroidTtsEvent?: (status: string, msg: string) => void;
}

function getAndroidBridge(): AndroidVoiceInterface | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as VoiceWindow;
  if (w.AndroidVoice && typeof w.AndroidVoice.speak === 'function') {
    return w.AndroidVoice;
  }
  return null;
}

export function isNativeAndroidVoice(): boolean {
  return getAndroidBridge() !== null;
}

export function openNativeTtsSettings(): void {
  getAndroidBridge()?.openTtsSettings();
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private pollTimer: number | null = null;
  private usingNative = false;

  async start(onLevel?: (level: number) => void): Promise<void> {
    const bridge = getAndroidBridge();
    if (bridge) {
      this.usingNative = true;
      const w = window as unknown as VoiceWindow;
      let startError: string | null = null;
      w.__onAndroidRecError = (msg: string) => {
        startError = msg;
      };
      const ok = bridge.startRecording();
      if (!ok) {
        this.usingNative = false;
        throw new Error(startError || 'يرجى السماح بإذن الميكروفون ثم المحاولة مرة أخرى.');
      }
      if (onLevel) {
        this.pollTimer = window.setInterval(() => {
          try {
            onLevel(bridge.getRecordingAmplitude());
          } catch {
            // ignore
          }
        }, 90);
      }
      return;
    }

    this.usingNative = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('الميكروفون غير مدعوم في هذا المتصفح أو لم يتم منح الإذن.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    let mimeType = '';
    for (const t of preferredTypes) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) {
        mimeType = t;
        break;
      }
    }

    this.chunks = [];
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };

    if (onLevel) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioCtx();
        const src = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        src.connect(this.analyser);
        const data = new Uint8Array(this.analyser.frequencyBinCount);
        const tick = () => {
          if (!this.analyser) return;
          this.analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length / 255;
          onLevel(Math.min(1, avg * 2.4));
          this.rafId = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // Ignore visualizer failure
      }
    }

    this.startedAt = Date.now();
    this.mediaRecorder.start(250);
  }

  async stop(): Promise<RecordedAudioResult> {
    if (this.usingNative) {
      const bridge = getAndroidBridge();
      if (this.pollTimer !== null) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      return new Promise((resolve, reject) => {
        if (!bridge) {
          reject(new Error('محرك التسجيل غير متاح'));
          return;
        }
        const w = window as unknown as VoiceWindow;
        const timeout = window.setTimeout(() => {
          reject(new Error('انتهت مهلة معالجة التسجيل الصوتي.'));
        }, 8000);
        w.__onAndroidRecDone = (base64: string, durationSec: number, mimeType: string) => {
          clearTimeout(timeout);
          this.usingNative = false;
          const mime = mimeType || 'audio/mp4';
          const blob = base64ToBlob(base64, mime);
          const objectUrl = URL.createObjectURL(blob);
          resolve({ blob, base64, mimeType: mime, objectUrl, durationSeconds: durationSec });
        };
        w.__onAndroidRecError = (msg: string) => {
          clearTimeout(timeout);
          this.usingNative = false;
          reject(new Error(msg || 'تعذر حفظ التسجيل الصوتي'));
        };
        bridge.stopRecording();
      });
    }

    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('لم يبدأ التسجيل'));
        return;
      }
      const mr = this.mediaRecorder;
      const elapsed = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
      mr.onstop = async () => {
        try {
          const mimeType = (mr.mimeType || 'audio/webm').split(';')[0];
          const blob = new Blob(this.chunks, { type: mimeType });
          const base64 = await blobToBase64(blob);
          const objectUrl = URL.createObjectURL(blob);
          this.cleanup();
          resolve({ blob, base64, mimeType, objectUrl, durationSeconds: elapsed });
        } catch (err) {
          this.cleanup();
          reject(err);
        }
      };
      mr.stop();
    });
  }

  cancel(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.usingNative) {
      getAndroidBridge()?.cancelRecording();
      this.usingNative = false;
      return;
    }
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch {
      // ignore
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('فشل قراءة الملف الصوتي'));
    reader.readAsDataURL(blob);
  });
}

export function speakText(
  text: string,
  lang: 'ar' | 'en' = 'ar',
  rate = 1.0,
  onStatus?: (status: 'start' | 'done' | 'error' | 'stopped', msg?: string) => void
): void {
  const clean = (text || '').trim();
  if (!clean) return;

  const bridge = getAndroidBridge();
  if (bridge) {
    const w = window as unknown as VoiceWindow;
    w.__onAndroidTtsEvent = (status: string, msg: string) => {
      if (onStatus) {
        onStatus(status as 'start' | 'done' | 'error' | 'stopped', msg);
      }
    };
    bridge.speak(clean, lang, Math.max(0.65, Math.min(1.45, rate)));
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onStatus?.('error', 'النطق الصوتي غير مدعوم في هذا المتصفح.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang === 'en' ? 'en-US' : 'ar-SA';
    utter.rate = Math.max(0.75, Math.min(1.35, rate));
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) =>
      lang === 'en' ? v.lang.startsWith('en') : v.lang.startsWith('ar')
    );
    if (match) utter.voice = match;
    utter.onstart = () => onStatus?.('start');
    utter.onend = () => onStatus?.('done');
    utter.onerror = () => onStatus?.('error', 'تعذر تشغيل النطق في المتصفح.');
    window.speechSynthesis.speak(utter);
  } catch {
    onStatus?.('error', 'تعذر تشغيل النطق الصوتي.');
  }
}

export function stopSpeaking(): void {
  const bridge = getAndroidBridge();
  if (bridge) {
    bridge.stopSpeak();
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeechRecognizerHandle {
  stop: () => void;
}

export function startSpeechRecognition(
  lang: 'ar-EG' | 'en-US',
  onInterim: (text: string) => void,
  onFinal: (text: string) => void,
  onError: (msg: string) => void
): SpeechRecognizerHandle | null {
  const bridge = getAndroidBridge();
  if (bridge) {
    const w = window as unknown as VoiceWindow;
    w.__onAndroidSttResult = (text: string, kind: string) => {
      if (kind === 'final') {
        onFinal(text);
        onInterim(text);
      } else {
        onInterim(text);
      }
    };
    w.__onAndroidSttError = (msg: string) => {
      onError(msg);
    };
    bridge.startStt(lang);
    return {
      stop: () => bridge.stopStt(),
    };
  }

  const w = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };
  };
  const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Rec) {
    onError(
      'الإملاء الصوتي غير مدعوم في هذا المتصفح؛ يمكنك استخدام زر التسجيل الصوتي المباشر أو الكتابة.'
    );
    return null;
  }
  const rec = new Rec();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  let finalText = '';
  rec.onresult = (ev) => {
    let interim = '';
    for (let i = 0; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) {
        finalText += r[0].transcript + ' ';
      } else {
        interim += r[0].transcript;
      }
    }
    onInterim((finalText + interim).trim());
    if (finalText.trim()) onFinal(finalText.trim());
  };
  rec.onerror = (ev) => {
    if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
      onError(`تعذر التعرف على الصوت (${ev.error})`);
    }
  };
  rec.start();
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}
