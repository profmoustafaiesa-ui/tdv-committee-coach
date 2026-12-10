import defaultBundleRaw from '../data/contentBundle.json';
import type {
  AppSettings,
  AxisId,
  CommitteeChatTurn,
  CommitteeEvaluation,
  ContentBundle,
  QuranEvaluation,
  UserProgress,
  VisualSessionRecord,
} from '../types';

export const APP_VERSION = '1.3.0';
export const APP_VERSION_CODE = 6;
export const DEFAULT_OTA_MANIFEST_URL =
  'https://profmoustafaiesa-ui.github.io/tdv-committee-coach/ota/manifest.json';

const PRECONFIGURED_KEY: string =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PRECONFIGURED_GEMINI_KEY || '';

const KEYS = {
  SETTINGS: 'tdv_coach_settings_v1',
  PROGRESS: 'tdv_coach_progress_v1',
  OTA_BUNDLE: 'tdv_coach_ota_bundle_v1',
  CHAT_HISTORY: 'tdv_coach_chat_history_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: PRECONFIGURED_KEY,
  geminiModel: 'auto',
  otaManifestUrl: DEFAULT_OTA_MANIFEST_URL,
  autoCheckOta: true,
  autoSpeakReplies: true,
  voiceRate: 1.0,
  studentName: 'بطل المنحة',
  githubSyncToken: '',
  githubSyncRepo: 'profmoustafaiesa-ui/tdv-student-sync',
};

export const DEFAULT_PROGRESS: UserProgress = {
  masteredQuestionIds: [],
  evaluations: [],
  quranEvaluations: [],
  visualSessions: [],
  streakDays: 1,
  lastActiveDate: new Date().toISOString().slice(0, 10),
  totalPracticeMinutes: 0,
};

export const DEFAULT_CHAT_HISTORY: CommitteeChatTurn[] = [
  {
    id: 'init_1',
    role: 'committee',
    persona: 'committee',
    text: 'السلام عليكم ورحمة الله وبركاته. أهلاً بك في قاعة مقابلة وقف الديانة التركي (TDV 2027). هذه الواجهة تحمل كامل دستور المنحة ومنهج التدريب والذاكرة التراكمية لمستواك. تفضل بالجلوس وعرّفنا بنفسك أولاً، ولماذا اخترت التقديم لمدارس الأناضول إمام وخطيب الدولية؟',
    timestamp: new Date().toISOString(),
  },
];

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
    // Auto-fill preconfigured key if local key is empty, and always use automatic model routing for retired models
    if (!merged.geminiApiKey && PRECONFIGURED_KEY) {
      merged.geminiApiKey = PRECONFIGURED_KEY;
    }
    // Always use automatic live model discovery so retired models never cause errors
    merged.geminiModel = 'auto';
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadChatHistory(): CommitteeChatTurn[] {
  try {
    const raw = localStorage.getItem(KEYS.CHAT_HISTORY);
    if (!raw) return [...DEFAULT_CHAT_HISTORY];
    const parsed = JSON.parse(raw) as CommitteeChatTurn[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEFAULT_CHAT_HISTORY];
  } catch {
    return [...DEFAULT_CHAT_HISTORY];
  }
}

export function saveChatHistory(turns: CommitteeChatTurn[]): void {
  localStorage.setItem(KEYS.CHAT_HISTORY, JSON.stringify(turns.slice(-60)));
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(KEYS.PROGRESS);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = { ...DEFAULT_PROGRESS, ...JSON.parse(raw) } as UserProgress;
    return updateStreak(parsed);
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: UserProgress): void {
  localStorage.setItem(KEYS.PROGRESS, JSON.stringify(progress));
}

function updateStreak(progress: UserProgress): UserProgress {
  const today = new Date().toISOString().slice(0, 10);
  if (progress.lastActiveDate === today) return progress;
  const last = new Date(progress.lastActiveDate + 'T00:00:00Z');
  const now = new Date(today + 'T00:00:00Z');
  const diffDays = Math.round((now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
  const nextStreak = diffDays === 1 ? progress.streakDays + 1 : 1;
  const updated = { ...progress, streakDays: nextStreak, lastActiveDate: today };
  saveProgress(updated);
  return updated;
}

export function loadContentBundle(): ContentBundle {
  const fallback = defaultBundleRaw as unknown as ContentBundle;
  try {
    const raw = localStorage.getItem(KEYS.OTA_BUNDLE);
    if (!raw) return fallback;
    const cached = JSON.parse(raw) as ContentBundle;
    if (cached && Array.isArray(cached.modules) && cached.modules.length > 0) {
      return cached;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveOtaContentBundle(bundle: ContentBundle): void {
  localStorage.setItem(KEYS.OTA_BUNDLE, JSON.stringify(bundle));
}

export function addCommitteeEvaluation(
  progress: UserProgress,
  ev: CommitteeEvaluation
): UserProgress {
  const evaluations = [ev, ...progress.evaluations].slice(0, 120);
  const mastered = new Set(progress.masteredQuestionIds);
  if (ev.overallScore >= 82 && ev.questionId) {
    mastered.add(ev.questionId);
  }
  const updated: UserProgress = {
    ...progress,
    evaluations,
    masteredQuestionIds: Array.from(mastered),
    totalPracticeMinutes: progress.totalPracticeMinutes + 3,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  };
  saveProgress(updated);
  return updated;
}

export function addQuranEvaluation(
  progress: UserProgress,
  ev: QuranEvaluation
): UserProgress {
  const quranEvaluations = [ev, ...progress.quranEvaluations].slice(0, 60);
  const updated: UserProgress = {
    ...progress,
    quranEvaluations,
    totalPracticeMinutes: progress.totalPracticeMinutes + 4,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  };
  saveProgress(updated);
  return updated;
}

export function addVisualSession(
  progress: UserProgress,
  rec: VisualSessionRecord
): UserProgress {
  const visualSessions = [rec, ...progress.visualSessions].slice(0, 80);
  const updated: UserProgress = {
    ...progress,
    visualSessions,
    totalPracticeMinutes: progress.totalPracticeMinutes + Math.max(1, Math.round((rec.total * rec.avgSeconds) / 60)),
    lastActiveDate: new Date().toISOString().slice(0, 10),
  };
  saveProgress(updated);
  return updated;
}

export function toggleMasteredQuestion(
  progress: UserProgress,
  questionId: string
): UserProgress {
  const set = new Set(progress.masteredQuestionIds);
  if (set.has(questionId)) set.delete(questionId);
  else set.add(questionId);
  const updated: UserProgress = {
    ...progress,
    masteredQuestionIds: Array.from(set),
  };
  saveProgress(updated);
  return updated;
}

export interface AxisReadiness {
  axisId: AxisId;
  label: string;
  score: number;
  attempts: number;
}

export function computeReadiness(
  progress: UserProgress,
  bundle: ContentBundle
): { overall: number; axes: AxisReadiness[] } {
  const axisSpecs: { axisId: AxisId; label: string }[] = [
    { axisId: 'visual_iq', label: 'القدرة البصرية (Görsel)' },
    { axisId: 'quran_tajweed', label: 'القرآن والتجويد' },
    { axisId: 'self_motivation', label: 'التعريف والدافع' },
    { axisId: 'maturity', label: 'النضج والغربة' },
    { axisId: 'aqeedah', label: 'العقيدة الإسلامية' },
    { axisId: 'fiqh', label: 'فقه العبادات' },
    { axisId: 'seerah', label: 'السيرة والتاريخ' },
    { axisId: 'general_culture', label: 'الثقافة العامة واللغات' },
  ];

  const axes: AxisReadiness[] = axisSpecs.map((spec) => {
    if (spec.axisId === 'visual_iq') {
      const recent = progress.visualSessions.slice(0, 8);
      if (recent.length === 0) return { ...spec, score: 0, attempts: 0 };
      const avg = Math.round(recent.reduce((s, r) => s + r.accuracy, 0) / recent.length);
      return { ...spec, score: avg, attempts: progress.visualSessions.length };
    }
    if (spec.axisId === 'quran_tajweed') {
      const qAudio = progress.quranEvaluations.slice(0, 6).map((q) => q.overallScore);
      const qOral = progress.evaluations
        .filter((e) => e.axisId === 'quran_tajweed')
        .slice(0, 6)
        .map((e) => e.overallScore);
      const combined = [...qAudio, ...qOral];
      const epQs = bundle.modules.filter((m) => m.axisId === 'quran_tajweed').flatMap((m) => m.questions);
      const masteredCount = epQs.filter((q) => progress.masteredQuestionIds.includes(q.id)).length;
      const masteredPct = epQs.length > 0 ? Math.round((masteredCount / epQs.length) * 100) : 0;
      if (combined.length === 0) return { ...spec, score: Math.round(masteredPct * 0.6), attempts: masteredCount };
      const avg = Math.round(combined.reduce((a, b) => a + b, 0) / combined.length);
      return { ...spec, score: Math.min(100, Math.round(avg * 0.8 + masteredPct * 0.2)), attempts: combined.length };
    }

    const matchIds: AxisId[] =
      spec.axisId === 'seerah'
        ? ['seerah', 'ethics_history']
        : spec.axisId === 'general_culture'
        ? ['general_culture', 'talents_lang']
        : [spec.axisId];

    const evals = progress.evaluations.filter((e) => matchIds.includes(e.axisId)).slice(0, 8);
    const modQs = bundle.modules.filter((m) => matchIds.includes(m.axisId)).flatMap((m) => m.questions);
    const masteredCount = modQs.filter((q) => progress.masteredQuestionIds.includes(q.id)).length;
    const masteredPct = modQs.length > 0 ? Math.round((masteredCount / modQs.length) * 100) : 0;

    if (evals.length === 0) {
      return { ...spec, score: Math.round(masteredPct * 0.7), attempts: masteredCount };
    }
    const evalAvg = Math.round(evals.reduce((s, e) => s + e.overallScore, 0) / evals.length);
    return {
      ...spec,
      score: Math.min(100, Math.round(evalAvg * 0.75 + masteredPct * 0.25)),
      attempts: evals.length,
    };
  });

  const overall = Math.round(axes.reduce((s, a) => s + a.score, 0) / axes.length);
  return { overall, axes };
}
