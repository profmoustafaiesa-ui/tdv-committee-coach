export interface RecordedAudioResult {
  blob: Blob;
  base64: string;
  mimeType: string;
  objectUrl: string;
  durationSeconds: number;
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;

  async start(onLevel?: (level: number) => void): Promise<void> {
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
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        // Ignore visualizer failure; recording still succeeds
      }
    }

    this.startedAt = Date.now();
    this.mediaRecorder.start(250);
  }

  async stop(): Promise<RecordedAudioResult> {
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

export function speakText(text: string, lang: 'ar' | 'en' = 'ar', rate = 1.0): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'en' ? 'en-US' : 'ar-SA';
    utter.rate = Math.max(0.75, Math.min(1.35, rate));
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) =>
      lang === 'en' ? v.lang.startsWith('en') : v.lang.startsWith('ar')
    );
    if (match) utter.voice = match;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore TTS error on unsupported devices
  }
}

export function stopSpeaking(): void {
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
    onError('التحويل التلقائي للصوت إلى نص غير مدعوم على هذا الجهاز؛ يمكنك استخدام التسجيل الصوتي المباشر مع اللجنة الذكية أو الكتابة.');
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
