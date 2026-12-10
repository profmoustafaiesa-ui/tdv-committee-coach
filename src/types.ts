export type AxisId =
  | 'self_motivation'
  | 'maturity'
  | 'talents_lang'
  | 'quran_tajweed'
  | 'aqeedah'
  | 'fiqh'
  | 'seerah'
  | 'ethics_history'
  | 'general_culture'
  | 'visual_iq'
  | 'mock_exam';

export type ChatPersona = 'committee' | 'coach' | 'advisor';

export interface CommitteeChatTurn {
  id?: string;
  role: 'committee' | 'student';
  persona?: ChatPersona;
  text: string;
  coachNote?: string;
  score?: number;
  timestamp?: string;
}

export interface QuestionItem {
  id: string;
  episodeId: string;
  axisId: AxisId;
  axisLabel: string;
  qNum: string;
  question: string;
  coachInsight: string;
  modelAnswer: string;
  isEnglish?: boolean;
}

export interface CurriculumModule {
  id: string;
  axisId: AxisId;
  axisLabel: string;
  title: string;
  shortTitle: string;
  intro: string;
  outro: string;
  questions: QuestionItem[];
}

export interface QuranPassage {
  id: string;
  surah: string;
  level: string;
  text: string;
  tajweedTargets: string[];
  committeeTip: string;
}

export interface TimelinePhase {
  phase: string;
  title: string;
  detail: string;
}

export interface ConstitutionData {
  programName: string;
  cycleNote: string;
  officialPortal: string;
  officialEmail: string;
  keyFacts: string[];
  timeline: TimelinePhase[];
}

export interface ContentBundle {
  contentVersion: string;
  updatedAt: string;
  changelog: string;
  modules: CurriculumModule[];
  quranPassages: QuranPassage[];
  constitution: ConstitutionData;
}

export interface OTAManifest {
  appVersion: string;
  appVersionCode: number;
  contentVersion: string;
  updatedAt: string;
  contentUrl: string;
  apkDownloadUrl: string;
  releaseNotes: string;
  forceUpdate?: boolean;
}

export interface EvaluationSubScores {
  clarity: number;
  depth: number;
  language: number;
  authenticity: number;
  committeeFit: number;
}

export interface CommitteeEvaluation {
  id: string;
  timestamp: string;
  questionId: string;
  axisId: AxisId;
  axisLabel: string;
  questionText: string;
  studentTranscript: string;
  usedAudio: boolean;
  mode: 'gemini' | 'offline';
  overallScore: number;
  verdict: 'ممتاز — جاهز للجنة' | 'جيد جداً — يحتاج صقل بسيط' | 'مقبول — يحتاج تعميق' | 'يحتاج إعادة تدريب';
  subScores: EvaluationSubScores;
  committeeReaction: string;
  egyptianCoachFeedback: string;
  strengths: string[];
  improvements: string[];
  upgradedAnswer: string;
  followUpQuestion?: string;
}

export interface QuranEvaluation {
  id: string;
  timestamp: string;
  passageId: string;
  surah: string;
  mode: 'gemini' | 'offline';
  overallScore: number;
  makharij: number;
  ahkam: number;
  mudud: number;
  fluency: number;
  praisePoints: string[];
  mistakesFound: string[];
  coachAdvice: string;
  nextDrill: string;
}

export type VisualGameType =
  | 'matrix'
  | 'rotation'
  | 'mirror'
  | 'sequence'
  | 'odd_one_out'
  | 'xor_grid';

export type DifficultyLevel = 'easy' | 'medium' | 'committee';

export interface VisualSessionRecord {
  id: string;
  timestamp: string;
  mode: 'practice' | 'exam';
  gameType: VisualGameType | 'mixed';
  difficulty: DifficultyLevel;
  correct: number;
  total: number;
  accuracy: number;
  avgSeconds: number;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  otaManifestUrl: string;
  autoCheckOta: boolean;
  autoSpeakReplies: boolean;
  voiceRate: number;
  studentName: string;
  githubSyncToken: string;
  githubSyncRepo: string;
}

export interface UserProgress {
  masteredQuestionIds: string[];
  evaluations: CommitteeEvaluation[];
  quranEvaluations: QuranEvaluation[];
  visualSessions: VisualSessionRecord[];
  streakDays: number;
  lastActiveDate: string;
  totalPracticeMinutes: number;
}

export interface OTAStatus {
  checking: boolean;
  lastCheckedAt: string | null;
  currentAppVersion: string;
  currentAppVersionCode: number;
  currentContentVersion: string;
  remoteManifest: OTAManifest | null;
  contentUpdatedJustNow: boolean;
  apkUpdateAvailable: boolean;
  error: string | null;
}
