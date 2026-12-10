import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Eye,
  Home,
  Mic,
  Settings,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type {
  AppSettings,
  CommitteeChatTurn,
  CommitteeEvaluation,
  ContentBundle,
  OTAStatus,
  QuestionItem,
  QuranEvaluation,
  UserProgress,
  VisualSessionRecord,
} from './types';
import {
  APP_VERSION,
  APP_VERSION_CODE,
  addCommitteeEvaluation,
  addQuranEvaluation,
  addVisualSession,
  loadChatHistory,
  loadContentBundle,
  loadProgress,
  loadSettings,
  saveChatHistory,
  saveSettings,
  toggleMasteredQuestion,
} from './services/storage';
import { checkAndApplyOtaUpdate } from './services/otaUpdater';
import { HomeHub } from './components/HomeHub';
import { CommitteeRoom } from './components/CommitteeRoom';
import { VisualGamesArena } from './components/VisualGamesArena';
import { CurriculumBank } from './components/CurriculumBank';
import { ParentSettings } from './components/ParentSettings';

type TabKey = 'home' | 'committee' | 'visual' | 'curriculum' | 'parent';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [committeeSubMode, setCommitteeSubMode] = useState<'interview' | 'quran' | 'chat'>('chat');
  const [focusedQuestion, setFocusedQuestion] = useState<QuestionItem | null>(null);

  const [bundle, setBundle] = useState<ContentBundle>(() => loadContentBundle());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [chatHistory, setChatHistory] = useState<CommitteeChatTurn[]>(() => loadChatHistory());

  const [ota, setOta] = useState<OTAStatus>(() => ({
    checking: false,
    lastCheckedAt: null,
    currentAppVersion: APP_VERSION,
    currentAppVersionCode: APP_VERSION_CODE,
    currentContentVersion: loadContentBundle().contentVersion,
    remoteManifest: null,
    contentUpdatedJustNow: false,
    apkUpdateAvailable: false,
    error: null,
  }));

  const runOtaCheck = useCallback(async () => {
    setOta((prev) => ({ ...prev, checking: true, error: null, contentUpdatedJustNow: false }));
    try {
      const res = await checkAndApplyOtaUpdate(settings.otaManifestUrl, bundle.contentVersion);
      if (res.updatedBundle) {
        setBundle(res.updatedBundle);
      }
      setOta((prev) => ({
        ...prev,
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        currentContentVersion: res.updatedBundle?.contentVersion || prev.currentContentVersion,
        remoteManifest: res.manifest,
        contentUpdatedJustNow: Boolean(res.updatedBundle),
        apkUpdateAvailable: res.apkUpdateAvailable,
        error: null,
      }));
    } catch (e) {
      setOta((prev) => ({
        ...prev,
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        error: e instanceof Error ? e.message : 'تعذر الاتصال بخادم التحديثات',
      }));
    }
  }, [settings.otaManifestUrl, bundle.contentVersion]);

  useEffect(() => {
    if (settings.autoCheckOta && navigator.onLine) {
      runOtaCheck();
    }
    // Run once on startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleUpdateChatHistory = (turns: CommitteeChatTurn[]) => {
    setChatHistory(turns);
    saveChatHistory(turns);
  };

  const handleSaveEvaluation = (ev: CommitteeEvaluation) => {
    setProgress((prev) => addCommitteeEvaluation(prev, ev));
  };

  const handleSaveQuranEvaluation = (ev: QuranEvaluation) => {
    setProgress((prev) => addQuranEvaluation(prev, ev));
  };

  const handleVisualComplete = (rec: VisualSessionRecord) => {
    setProgress((prev) => addVisualSession(prev, rec));
  };

  const handleToggleMastered = (qId: string) => {
    setProgress((prev) => toggleMasteredQuestion(prev, qId));
  };

  const handleNavigate = (tab: TabKey, subMode?: string) => {
    if (tab === 'committee' && (subMode === 'interview' || subMode === 'quran' || subMode === 'chat')) {
      setCommitteeSubMode(subMode);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePracticeQuestion = (q: QuestionItem) => {
    setFocusedQuestion(q);
    setCommitteeSubMode('interview');
    setActiveTab('committee');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasGemini = Boolean(settings.geminiApiKey.trim());

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-mark">وقف</div>
          <div>
            <h1 className="brand-title">لجنة الوقف 2027</h1>
            <p className="brand-sub">واجهة محاكي المقابلة والألعاب البصرية</p>
          </div>
        </div>
        <div className="header-badges">
          <button
            className={`status-chip ${hasGemini ? 'ai-on' : ''}`}
            onClick={() => handleNavigate('parent')}
          >
            {hasGemini ? <Sparkles size={13} /> : <WifiOff size={13} />}
            {hasGemini ? 'اللجنة الذكية' : 'أوفلاين'}
          </button>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'home' && (
          <HomeHub
            bundle={bundle}
            progress={progress}
            ota={ota}
            hasGeminiKey={hasGemini}
            onNavigate={handleNavigate}
            onCheckOta={runOtaCheck}
          />
        )}

        {activeTab === 'committee' && (
          <CommitteeRoom
            bundle={bundle}
            progress={progress}
            settings={settings}
            chatHistory={chatHistory}
            initialSubMode={committeeSubMode}
            focusedQuestion={focusedQuestion}
            onSaveEvaluation={handleSaveEvaluation}
            onSaveQuranEvaluation={handleSaveQuranEvaluation}
            onUpdateChatHistory={handleUpdateChatHistory}
            onUpdateSettings={handleUpdateSettings}
            onOpenSettings={() => handleNavigate('parent')}
          />
        )}

        {activeTab === 'visual' && (
          <VisualGamesArena
            onSessionComplete={handleVisualComplete}
            recentSessions={progress.visualSessions}
          />
        )}

        {activeTab === 'curriculum' && (
          <CurriculumBank
            bundle={bundle}
            masteredIds={progress.masteredQuestionIds}
            voiceRate={settings.voiceRate}
            onToggleMastered={handleToggleMastered}
            onPracticeQuestion={handlePracticeQuestion}
          />
        )}

        {activeTab === 'parent' && (
          <ParentSettings
            bundle={bundle}
            progress={progress}
            chatHistory={chatHistory}
            settings={settings}
            ota={ota}
            onUpdateSettings={handleUpdateSettings}
            onCheckOta={runOtaCheck}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="التنقل الرئيسي">
        <button
          className={`nav-item ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => handleNavigate('home')}
        >
          <Home size={20} />
          <span>الرئيسية</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'committee' ? 'active' : ''}`}
          onClick={() => handleNavigate('committee')}
        >
          <Mic size={20} />
          <span>اللجنة</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'visual' ? 'active' : ''}`}
          onClick={() => handleNavigate('visual')}
        >
          <Eye size={20} />
          <span>البصري</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'curriculum' ? 'active' : ''}`}
          onClick={() => handleNavigate('curriculum')}
        >
          <BookOpen size={20} />
          <span>المنهج</span>
        </button>
        <button
          className={`nav-item ${activeTab === 'parent' ? 'active' : ''}`}
          onClick={() => handleNavigate('parent')}
        >
          <Settings size={20} />
          <span>الأب والتحديث</span>
        </button>
      </nav>
    </div>
  );
};
export default App;
