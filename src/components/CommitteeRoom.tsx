import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  RefreshCw,
} from 'lucide-react';
import type {
  AppSettings,
  CommitteeEvaluation,
  ContentBundle,
  QuestionItem,
  QuranEvaluation,
  QuranPassage,
} from '../types';
import {
  evaluateAnswerOffline,
  evaluateAnswerWithGemini,
  evaluateQuranAudioWithGemini,
  evaluateQuranOffline,
  runLiveCommitteeChatTurn,
  type CommitteeChatTurn,
} from '../services/committeeBrain';
import {
  VoiceRecorder,
  speakText,
  startSpeechRecognition,
  stopSpeaking,
  type RecordedAudioResult,
  type SpeechRecognizerHandle,
} from '../services/voiceEngine';

interface Props {
  bundle: ContentBundle;
  settings: AppSettings;
  initialSubMode?: 'interview' | 'quran' | 'chat';
  focusedQuestion?: QuestionItem | null;
  onSaveEvaluation: (ev: CommitteeEvaluation) => void;
  onSaveQuranEvaluation: (ev: QuranEvaluation) => void;
  onOpenSettings: () => void;
}

export const CommitteeRoom: React.FC<Props> = ({
  bundle,
  settings,
  initialSubMode = 'interview',
  focusedQuestion,
  onSaveEvaluation,
  onSaveQuranEvaluation,
  onOpenSettings,
}) => {
  const [subMode, setSubMode] = useState<'interview' | 'quran' | 'chat'>(initialSubMode);
  const allQuestions = useMemo(
    () => bundle.modules.flatMap((m) => m.questions),
    [bundle]
  );

  // Interview state
  const [selectedModuleId, setSelectedModuleId] = useState<string>('ALL');
  const [currentQuestion, setCurrentQuestion] = useState<QuestionItem>(
    () => focusedQuestion || allQuestions[0]
  );
  const [answerText, setAnswerText] = useState('');
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudioResult | null>(null);
  const [evaluation, setEvaluation] = useState<CommitteeEvaluation | null>(null);
  const [showCoachHintBefore, setShowCoachHintBefore] = useState(false);

  // Quran state
  const [selectedPassage, setSelectedPassage] = useState<QuranPassage>(
    () => bundle.quranPassages[0]
  );
  const [quranAudio, setQuranAudio] = useState<RecordedAudioResult | null>(null);
  const [quranEval, setQuranEval] = useState<QuranEvaluation | null>(null);

  // Live Chat state
  const [chatHistory, setChatHistory] = useState<CommitteeChatTurn[]>([
    {
      role: 'committee',
      text: 'السلام عليكم ورحمة الله وبركاته. أهلاً بك في قاعة مقابلة وقف الديانة التركي (TDV). تفضل بالجلوس وخذ نفساً هادئاً... عرّفنا بنفسك أولاً، ولماذا اخترت التقديم لمدارس الأناضول إمام وخطيب الدولية؟',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatAudio, setChatAudio] = useState<RecordedAudioResult | null>(null);

  // Shared voice & loading state
  const [isRecording, setIsRecording] = useState(false);
  const [isListeningStt, setIsListeningStt] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [recSeconds, setRecSeconds] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<VoiceRecorder | null>(null);
  const sttRef = useRef<SpeechRecognizerHandle | null>(null);
  const timerRef = useRef<number | null>(null);

  const hasGemini = Boolean(settings.geminiApiKey.trim());

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  useEffect(() => {
    if (focusedQuestion) {
      setSubMode('interview');
      setCurrentQuestion(focusedQuestion);
      setAnswerText('');
      setRecordedAudio(null);
      setEvaluation(null);
      setShowCoachHintBefore(false);
    }
  }, [focusedQuestion]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      sttRef.current?.stop();
      stopSpeaking();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const pickNextQuestion = (modId = selectedModuleId) => {
    const pool =
      modId === 'ALL'
        ? allQuestions
        : bundle.modules.find((m) => m.id === modId)?.questions || allQuestions;
    const filtered = pool.filter((q) => q.id !== currentQuestion?.id);
    const chosen = filtered.length > 0
      ? filtered[Math.floor(Math.random() * filtered.length)]
      : pool[0];
    setCurrentQuestion(chosen);
    setAnswerText('');
    setRecordedAudio(null);
    setEvaluation(null);
    setShowCoachHintBefore(false);
    setErrorMsg(null);
    stopSpeaking();
  };

  const toggleRecording = async (target: 'interview' | 'quran' | 'chat') => {
    setErrorMsg(null);
    if (isRecording) {
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRecording(false);
      setMicLevel(0);
      try {
        const res = await recorderRef.current?.stop();
        if (res) {
          if (target === 'interview') setRecordedAudio(res);
          else if (target === 'quran') setQuranAudio(res);
          else setChatAudio(res);
        }
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : 'تعذر حفظ التسجيل الصوتي');
      }
      return;
    }

    try {
      stopSpeaking();
      const rec = new VoiceRecorder();
      recorderRef.current = rec;
      setRecSeconds(0);
      await rec.start((lvl) => setMicLevel(lvl));
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch (e) {
      setErrorMsg(
        e instanceof Error
          ? e.message
          : 'تأكد من السماح للتطبيق باستخدام الميكروفون من إعدادات الهاتف.'
      );
    }
  };

  const toggleSpeechToText = () => {
    setErrorMsg(null);
    if (isListeningStt) {
      sttRef.current?.stop();
      sttRef.current = null;
      setIsListeningStt(false);
      return;
    }
    const lang = currentQuestion?.isEnglish ? 'en-US' : 'ar-EG';
    const handle = startSpeechRecognition(
      lang,
      (interim) => setAnswerText(interim),
      (finalText) => setAnswerText(finalText),
      (msg) => {
        setErrorMsg(msg);
        setIsListeningStt(false);
      }
    );
    if (handle) {
      sttRef.current = handle;
      setIsListeningStt(true);
    }
  };

  const handleEvaluateInterview = async () => {
    if (!answerText.trim() && !recordedAudio) {
      setErrorMsg('سجّل إجابتك بالصوت أو اكتبها أولاً قبل إرسالها للجنة.');
      return;
    }
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      let ev: CommitteeEvaluation;
      if (hasGemini) {
        ev = await evaluateAnswerWithGemini({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          question: currentQuestion,
          textAnswer: answerText.trim(),
          audio: recordedAudio,
        });
      } else {
        ev = evaluateAnswerOffline({
          question: currentQuestion,
          textAnswer: answerText.trim(),
          audioDurationSeconds: recordedAudio?.durationSeconds || 0,
        });
      }
      setEvaluation(ev);
      onSaveEvaluation(ev);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'حدث خطأ أثناء تقييم الإجابة');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleAnswerFollowUp = (followUpQ: string) => {
    setCurrentQuestion({
      id: `FU_${Date.now()}`,
      episodeId: currentQuestion.episodeId,
      axisId: currentQuestion.axisId,
      axisLabel: `${currentQuestion.axisLabel} (متابعة اللجنة)`,
      qNum: 'سؤال متابعة مفاجئ',
      question: followUpQ,
      coachInsight:
        'اللجنة تطرح سؤال المتابعة للتأكد أن إجابتك السابقة صادقة ومنبعها الفهم لا الحفظ. أجب بهدوء وبمثال عملي من حياتك.',
      modelAnswer: currentQuestion.modelAnswer,
    });
    setAnswerText('');
    setRecordedAudio(null);
    setEvaluation(null);
    setShowCoachHintBefore(false);
  };

  const handleEvaluateQuran = async () => {
    if (!quranAudio) {
      setErrorMsg('اضغط زر الميكروفون واقرأ الآيات بصوت واضح أولاً.');
      return;
    }
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      let ev: QuranEvaluation;
      if (hasGemini) {
        ev = await evaluateQuranAudioWithGemini({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          passage: selectedPassage,
          audio: quranAudio,
        });
      } else {
        ev = evaluateQuranOffline(selectedPassage, quranAudio.durationSeconds);
      }
      setQuranEval(ev);
      onSaveQuranEvaluation(ev);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'تعذر تقييم التلاوة الآن');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSendChatTurn = async () => {
    if (!chatInput.trim() && !chatAudio) return;
    if (!hasGemini) {
      setErrorMsg('الحوار الحر الحي مع اللجنة يحتاج تفعيل مفتاح Gemini API المجاني من تبويب «الأب والإعدادات».');
      return;
    }
    setIsEvaluating(true);
    setErrorMsg(null);
    const localInput = chatInput.trim();
    const localAudio = chatAudio;
    setChatInput('');
    setChatAudio(null);

    try {
      const res = await runLiveCommitteeChatTurn({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        history: chatHistory,
        studentMessage: localInput,
        audio: localAudio,
      });
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'student',
          text: res.studentTranscript || localInput || 'إجابة صوتية',
          score: res.turnScore,
          coachNote: res.coachTip,
        },
        {
          role: 'committee',
          text: res.committeeReply,
        },
      ]);
      speakText(res.committeeReply, 'ar', settings.voiceRate);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'فشل الاتصال باللجنة الحية');
    } finally {
      setIsEvaluating(false);
    }
  };

  const renderWaveBars = () => {
    const factors = [0.35, 0.7, 1.0, 0.85, 0.55, 0.95, 0.65, 0.4];
    return (
      <div className="waveform" aria-hidden="true">
        {factors.map((f, i) => (
          <div
            key={i}
            className={`wave-bar ${isRecording ? 'live' : ''}`}
            style={{
              height: isRecording ? `${Math.max(6, Math.round(6 + micLevel * 22 * f))}px` : '6px',
            }}
          />
        ))}
      </div>
    );
  };

  return (
    <>
      {/* Sub-mode Switcher */}
      <div className="pill-tabs">
        <button
          className={`pill-tab ${subMode === 'interview' ? 'active' : ''}`}
          onClick={() => setSubMode('interview')}
        >
          <Mic size={14} style={{ verticalAlign: 'middle' }} /> اختبار الأسئلة والتقييم
        </button>
        <button
          className={`pill-tab ${subMode === 'quran' ? 'active' : ''}`}
          onClick={() => setSubMode('quran')}
        >
          <BookOpen size={14} style={{ verticalAlign: 'middle' }} /> اختبار القرآن والتجويد
        </button>
        <button
          className={`pill-tab ${subMode === 'chat' ? 'active' : ''}`}
          onClick={() => setSubMode('chat')}
        >
          <MessageSquare size={14} style={{ verticalAlign: 'middle' }} /> مقابلة حية متصلة
        </button>
      </div>

      {errorMsg && (
        <div
          className="card"
          style={{ background: '#FCECE9', borderColor: '#EAB8B0', padding: '11px 14px', fontSize: 13 }}
        >
          <div className="row-between">
            <span style={{ color: '#9E2A1F', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={16} /> {errorMsg}
            </span>
            {!hasGemini && (
              <button className="btn btn-gold btn-sm" onClick={onOpenSettings}>
                الإعدادات
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUBMODE 1: STRUCTURED COMMITTEE INTERVIEW ==================== */}
      {subMode === 'interview' && currentQuestion && (
        <>
          <div className="card" style={{ padding: '12px 14px' }}>
            <div className="row-between" style={{ gap: 8 }}>
              <select
                className="select"
                value={selectedModuleId}
                onChange={(e) => {
                  setSelectedModuleId(e.target.value);
                  pickNextQuestion(e.target.value);
                }}
              >
                <option value="ALL">جميع المحاور الـ 11 (مقابلة شاملة)</option>
                {bundle.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.shortTitle} ({m.questions.length})
                  </option>
                ))}
              </select>
              <button
                className="btn btn-soft btn-sm"
                style={{ flexShrink: 0 }}
                onClick={() => pickNextQuestion()}
                title="سؤال آخر"
              >
                <RefreshCw size={15} /> سؤال آخر
              </button>
            </div>
          </div>

          {/* Committee Question Card */}
          <div className="card card-emerald-soft">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="tag">{currentQuestion.axisLabel}</span>
              <span className={`tag ${hasGemini ? 'gold' : ''}`}>
                {hasGemini ? 'اللجنة الذكية بالصوت مفعّلة' : 'الوضع الأوفلاين'}
              </span>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 16.5, fontWeight: 800, lineHeight: 1.75 }}>
              «{currentQuestion.question}»
            </p>
            <div className="row-wrap">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setErrorMsg(null);
                  speakText(
                    currentQuestion.question,
                    currentQuestion.isEnglish ? 'en' : 'ar',
                    settings.voiceRate,
                    (status, msg) => {
                      if (status === 'error' && msg) setErrorMsg(msg);
                    }
                  );
                }}
              >
                <Volume2 size={15} /> اسمع السؤال
              </button>
              <button className="btn btn-soft btn-sm" onClick={stopSpeaking}>
                <VolumeX size={15} /> إيقاف الصوت
              </button>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => setShowCoachHintBefore((v) => !v)}
              >
                {showCoachHintBefore ? 'إخفاء تلميح اللجنة' : 'تلميح: ليه السؤال ده؟'}
              </button>
            </div>

            {showCoachHintBefore && (
              <div className="coach-inline-note" style={{ marginTop: 10 }}>
                <strong>الهدف الخفي للجنة:</strong> {currentQuestion.coachInsight}
              </div>
            )}
          </div>

          {/* Multimodal Answer Input Card */}
          <div className="card">
            <h3 className="section-heading" style={{ fontSize: 14.5 }}>
              أجب أمام اللجنة (بالصوت أو بالكتابة)
            </h3>

            <div className="mic-panel">
              <button
                className={`mic-btn ${isRecording ? 'recording' : ''}`}
                onClick={() => toggleRecording('interview')}
                aria-label={isRecording ? 'إيقاف التسجيل' : 'بدء التسجيل الصوتي'}
              >
                {isRecording ? <Square size={24} fill="#FFFFFF" /> : <Mic size={28} />}
              </button>
              {renderWaveBars()}
              <div style={{ fontSize: 12.5, fontWeight: 700, color: isRecording ? '#B83B2E' : '#556660' }}>
                {isRecording
                  ? `جارٍ التسجيل... (${recSeconds} ثانية) — اضغط للإيقاف`
                  : recordedAudio
                  ? `تم تسجيل إجابتك الصوتية (${recordedAudio.durationSeconds} ثانية)`
                  : 'اضغط الميكروفون وتحدث أمام اللجنة بصوت واثق وهادئ'}
              </div>
              {recordedAudio && (
                <audio controls src={recordedAudio.objectUrl} style={{ width: '100%', height: 36 }} />
              )}
            </div>

            <div className="row-between" style={{ margin: '12px 0 6px' }}>
              <label style={{ fontSize: 13, fontWeight: 700 }}>أو اكتب / أملِ إجابتك نصياً:</label>
              <button
                className={`btn btn-sm ${isListeningStt ? 'btn-danger' : 'btn-soft'}`}
                onClick={toggleSpeechToText}
              >
                <Mic size={13} /> {isListeningStt ? 'إيقاف الإملاء' : 'إملاء صوتي للنص'}
              </button>
            </div>
            <textarea
              className="textarea"
              placeholder="اكتب إجابتك هنا بحرية، أو اكتفِ بالتسجيل الصوتي بالأعلى عند تفعيل Gemini..."
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
            />

            <button
              className="btn btn-primary btn-block"
              style={{ marginTop: 12 }}
              onClick={handleEvaluateInterview}
              disabled={isEvaluating || isRecording}
            >
              {isEvaluating ? (
                <>
                  <Loader2 size={17} /> اللجنة تقيّم إجابتك الآن...
                </>
              ) : (
                <>
                  <Send size={16} /> اعرض الإجابة على اللجنة للتقييم
                </>
              )}
            </button>
          </div>

          {/* Committee Scorecard Result */}
          {evaluation && (
            <div className="card">
              <div className="score-banner">
                <div>
                  <span className="tag gold" style={{ marginBottom: 4 }}>
                    {evaluation.mode === 'gemini' ? 'تقييم اللجنة الذكية (Gemini)' : 'تقييم محلي أوفلاين'}
                  </span>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{evaluation.verdict}</div>
                </div>
                <div className="score-big">{evaluation.overallScore}%</div>
              </div>

              <div className="subscore-grid">
                <div className="subscore-box">
                  <strong>{evaluation.subScores.clarity}/10</strong>
                  <span>الوضوح</span>
                </div>
                <div className="subscore-box">
                  <strong>{evaluation.subScores.depth}/10</strong>
                  <span>العمق</span>
                </div>
                <div className="subscore-box">
                  <strong>{evaluation.subScores.language}/10</strong>
                  <span>اللغة</span>
                </div>
                <div className="subscore-box">
                  <strong>{evaluation.subScores.authenticity}/10</strong>
                  <span>الصدق</span>
                </div>
                <div className="subscore-box">
                  <strong>{evaluation.subScores.committeeFit}/10</strong>
                  <span>معايير الوقف</span>
                </div>
              </div>

              <div className="card card-emerald-soft" style={{ marginBottom: 10, padding: 12 }}>
                <strong style={{ fontSize: 13.5, color: '#0F4C3A' }}>تعليق رئيس اللجنة:</strong>
                <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{evaluation.committeeReaction}</p>
              </div>

              <div className="card card-gold" style={{ marginBottom: 10, padding: 12 }}>
                <strong style={{ fontSize: 13.5, color: '#7A540E' }}>توجيه الكوتش المصري ليك:</strong>
                <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{evaluation.egyptianCoachFeedback}</p>
              </div>

              {evaluation.strengths.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 13.5, color: '#1D7A4F' }}>
                    <CheckCircle2 size={15} style={{ verticalAlign: 'middle' }} /> نقاط القوة:
                  </strong>
                  <ul className="clean-list">
                    {evaluation.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {evaluation.improvements.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 13.5, color: '#B83B2E' }}>
                    كيف ترفع درجتك إلى 95%+:
                  </strong>
                  <ul className="clean-list">
                    {evaluation.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="divider" />
              <div style={{ marginBottom: 12 }}>
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <strong style={{ fontSize: 13.5 }}>النسخة المطوّرة / النموذجية للإجابة:</strong>
                  <button
                    className="btn btn-soft btn-sm"
                    onClick={() => speakText(evaluation.upgradedAnswer, 'ar', settings.voiceRate)}
                  >
                    <Volume2 size={13} /> استمع
                  </button>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13.5,
                    background: '#F6F4EE',
                    padding: 12,
                    borderRadius: 10,
                    lineHeight: 1.75,
                  }}
                >
                  {evaluation.upgradedAnswer}
                </p>
              </div>

              <div className="row-wrap">
                {evaluation.followUpQuestion && (
                  <button
                    className="btn btn-gold"
                    style={{ flex: 1 }}
                    onClick={() => handleAnswerFollowUp(evaluation.followUpQuestion!)}
                  >
                    <Sparkles size={16} /> أجب سؤال المتابعة المفاجئ
                  </button>
                )}
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => pickNextQuestion()}>
                  <RefreshCw size={16} /> السؤال التالي
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* ==================== SUBMODE 2: QURAN & TAJWEED AUDIO EXAMINER ==================== */}
      {subMode === 'quran' && (
        <>
          <div className="card">
            <h3 className="section-heading">
              <BookOpen size={18} color="#0F4C3A" /> اختبار التلاوة والتجويد بالصوت الحي
            </h3>
            <select
              className="select"
              value={selectedPassage.id}
              onChange={(e) => {
                const found = bundle.quranPassages.find((p) => p.id === e.target.value);
                if (found) {
                  setSelectedPassage(found);
                  setQuranAudio(null);
                  setQuranEval(null);
                }
              }}
            >
              {bundle.quranPassages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.surah} — {p.level}
                </option>
              ))}
            </select>

            <div className="quran-box" style={{ marginTop: 12 }}>
              {selectedPassage.text}
            </div>

            <div style={{ marginTop: 12 }}>
              <strong style={{ fontSize: 13 }}>أحكام التجويد التي تدقق فيها اللجنة هنا:</strong>
              <ul className="clean-list">
                {selectedPassage.tajweedTargets.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>

            <div className="mic-panel" style={{ marginTop: 14 }}>
              <button
                className={`mic-btn ${isRecording ? 'recording' : ''}`}
                onClick={() => toggleRecording('quran')}
              >
                {isRecording ? <Square size={24} fill="#FFFFFF" /> : <Mic size={28} />}
              </button>
              {renderWaveBars()}
              <div style={{ fontSize: 12.5, fontWeight: 700, color: isRecording ? '#B83B2E' : '#556660' }}>
                {isRecording
                  ? `جارٍ تسجيل التلاوة... (${recSeconds} ثانية)`
                  : quranAudio
                  ? `تم تسجيل التلاوة (${quranAudio.durationSeconds} ثانية)`
                  : 'اضغط الميكروفون وابدأ التلاوة بالاستعاذة والبسملة'}
              </div>
              {quranAudio && (
                <audio controls src={quranAudio.objectUrl} style={{ width: '100%', height: 36 }} />
              )}
            </div>

            <button
              className="btn btn-primary btn-block"
              style={{ marginTop: 12 }}
              onClick={handleEvaluateQuran}
              disabled={isEvaluating || isRecording || !quranAudio}
            >
              {isEvaluating ? (
                <>
                  <Loader2 size={17} /> شيخ اللجنة يستمع ويقيّم تلاوتك...
                </>
              ) : (
                <>
                  <Sparkles size={16} /> قيّم التلاوة والتجويد الآن
                </>
              )}
            </button>
          </div>

          {quranEval && (
            <div className="card">
              <div className="score-banner">
                <div>
                  <strong style={{ fontSize: 16 }}>تقييم التلاوة والتجويد</strong>
                  <div className="muted">{quranEval.surah}</div>
                </div>
                <div className="score-big">{quranEval.overallScore}%</div>
              </div>
              <div className="subscore-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <div className="subscore-box">
                  <strong>{quranEval.makharij}/10</strong>
                  <span>المخارج</span>
                </div>
                <div className="subscore-box">
                  <strong>{quranEval.ahkam}/10</strong>
                  <span>الأحكام</span>
                </div>
                <div className="subscore-box">
                  <strong>{quranEval.mudud}/10</strong>
                  <span>المدود</span>
                </div>
                <div className="subscore-box">
                  <strong>{quranEval.fluency}/10</strong>
                  <span>الطلاقة</span>
                </div>
              </div>
              <div className="card card-gold" style={{ marginBottom: 10, padding: 12 }}>
                <strong style={{ fontSize: 13 }}>نصيحة الشيخ والكوتش:</strong>
                <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{quranEval.coachAdvice}</p>
              </div>
              {quranEval.mistakesFound.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <strong style={{ fontSize: 13.5, color: '#B83B2E' }}>ملاحظات التصحيح:</strong>
                  <ul className="clean-list">
                    {quranEval.mistakesFound.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div style={{ fontSize: 13, background: '#EDF4F1', padding: 10, borderRadius: 10 }}>
                <strong>تمرين الـ 5 دقائق الآن:</strong> {quranEval.nextDrill}
              </div>
            </div>
          )}
        </>
      )}

      {/* ==================== SUBMODE 3: LIVE CONTINUOUS COMMITTEE CHAT ==================== */}
      {subMode === 'chat' && (
        <div className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <h3 className="section-heading" style={{ margin: 0, fontSize: 15 }}>
              <MessageSquare size={17} color="#0F4C3A" /> قاعة الحوار المتصل مع اللجنة
            </h3>
            <button
              className="btn btn-soft btn-sm"
              onClick={() =>
                setChatHistory([
                  {
                    role: 'committee',
                    text: 'السلام عليكم ورحمة الله وبركاته. أهلاً بك في جلسة مقابلة جديدة. تفضل بتقديم نفسك للجنة في دقيقة واحدة.',
                  },
                ])
              }
            >
              جلسة جديدة
            </button>
          </div>

          <div className="chat-stream">
            {chatHistory.map((turn, idx) => (
              <div key={idx} className={`chat-bubble ${turn.role}`}>
                <div style={{ fontSize: 11, fontWeight: 800, opacity: 0.78, marginBottom: 3 }}>
                  {turn.role === 'committee' ? 'لجنة وقف الديانة التركي' : 'أنت (المتقدم)'}
                  {turn.score !== undefined ? ` • التقييم: ${turn.score}%` : ''}
                </div>
                <div>{turn.text}</div>
                {turn.coachNote && (
                  <div className="coach-inline-note">
                    <strong>الكوتش:</strong> {turn.coachNote}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="divider" />

          {chatAudio && (
            <div style={{ marginBottom: 8 }}>
              <audio controls src={chatAudio.objectUrl} style={{ width: '100%', height: 34 }} />
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              className={`btn ${isRecording ? 'btn-danger' : 'btn-soft'}`}
              style={{ padding: '11px 12px', flexShrink: 0 }}
              onClick={() => toggleRecording('chat')}
              title="تسجيل صوتي للجنة"
            >
              {isRecording ? <Square size={18} /> : <Mic size={18} />}
            </button>
            <input
              className="input"
              placeholder={isRecording ? `جارٍ التسجيل (${recSeconds}ث)...` : 'اكتب ردك للجنة أو سجّله بالمايك...'}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendChatTurn();
                }
              }}
            />
            <button
              className="btn btn-primary"
              style={{ padding: '11px 14px', flexShrink: 0 }}
              onClick={handleSendChatTurn}
              disabled={isEvaluating || isRecording || (!chatInput.trim() && !chatAudio)}
            >
              {isEvaluating ? <Loader2 size={18} /> : <Send size={18} />}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
