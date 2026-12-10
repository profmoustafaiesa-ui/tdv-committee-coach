import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Share2,
  Shield,
  Sliders,
  Volume2,
} from 'lucide-react';
import type { AppSettings, ContentBundle, OTAStatus, UserProgress } from '../types';
import { computeReadiness } from '../services/storage';
import { testGeminiConnection } from '../services/committeeBrain';
import { isNativeAndroidVoice, openNativeTtsSettings, speakText, stopSpeaking } from '../services/voiceEngine';

interface Props {
  bundle: ContentBundle;
  progress: UserProgress;
  settings: AppSettings;
  ota: OTAStatus;
  onUpdateSettings: (next: AppSettings) => void;
  onCheckOta: () => void;
}

export const ParentSettings: React.FC<Props> = ({
  bundle,
  progress,
  settings,
  ota,
  onUpdateSettings,
  onCheckOta,
}) => {
  const [apiKeyDraft, setApiKeyDraft] = useState(settings.geminiApiKey);
  const [modelDraft, setModelDraft] = useState(settings.geminiModel);
  const [otaUrlDraft, setOtaUrlDraft] = useState(settings.otaManifestUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const { overall, axes } = computeReadiness(progress, bundle);
  const weakest = [...axes].sort((a, b) => a.score - b.score).slice(0, 3);

  const handleSaveSettings = () => {
    onUpdateSettings({
      ...settings,
      geminiApiKey: apiKeyDraft.trim(),
      geminiModel: modelDraft,
      otaManifestUrl: otaUrlDraft.trim() || settings.otaManifestUrl,
    });
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2500);
  };

  const handleTestGemini = async () => {
    if (!apiKeyDraft.trim()) {
      setTestResult({ ok: false, msg: 'أدخل مفتاح Gemini API أولاً.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await testGeminiConnection(apiKeyDraft.trim(), modelDraft);
      onUpdateSettings({
        ...settings,
        geminiApiKey: apiKeyDraft.trim(),
        geminiModel: modelDraft,
      });
      setTestResult({ ok: true, msg });
    } catch (e) {
      setTestResult({
        ok: false,
        msg: e instanceof Error ? e.message : 'فشل الاتصال بـ Gemini',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleShareParentReport = async () => {
    const lines = [
      `تقرير جاهزية منحة وقف الديانة التركي 2027`,
      `الجاهزية الكلية: ${overall}%`,
      `أيام الاستمرارية: ${progress.streakDays} يوم | تقييمات اللجنة: ${progress.evaluations.length + progress.quranEvaluations.length} | جلسات الألعاب البصرية: ${progress.visualSessions.length}`,
      ``,
      `تفصيل المحاور:`,
      ...axes.map((a) => `- ${a.label}: ${a.score}%`),
      ``,
      `أولويات التركيز هذا الأسبوع:`,
      ...weakest.map((w) => `• ${w.label} (${w.score}%)`),
    ];
    const text = lines.join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'تقرير جاهزية منحة TDV 2027', text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopiedReport(true);
        setTimeout(() => setCopiedReport(false), 2500);
      }
    } catch {
      // user canceled share
    }
  };

  return (
    <>
      {/* Parent Monitoring Summary */}
      <div className="card card-emerald-soft">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h2 className="section-heading" style={{ margin: 0 }}>
            <Shield size={19} color="#0F4C3A" /> لوحة متابعة الأب والأم
          </h2>
          <span className="tag gold">الجاهزية: {overall}%</span>
        </div>
        <p className="muted" style={{ margin: '0 0 10px' }}>
          ملخص أسبوعي فوري لمستوى ابنك — استخدمه في جلسة الخميس الودّية لتشجيعه والتركيز على أضعف 3 محاور فقط.
        </p>

        <div style={{ background: '#FFFFFF', borderRadius: 12, padding: 12, marginBottom: 10 }}>
          <strong style={{ fontSize: 13.5, color: '#B83B2E' }}>
            أولويات التركيز الحالية (أضعف 3 محاور):
          </strong>
          <ul className="clean-list">
            {weakest.map((w) => (
              <li key={w.axisId}>
                <strong>{w.label}:</strong> {w.score}% ({w.attempts} محاولات)
              </li>
            ))}
          </ul>
        </div>

        <button className="btn btn-primary btn-block" onClick={handleShareParentReport}>
          <Share2 size={16} />{' '}
          {copiedReport ? 'تم نسخ التقرير لإرساله على واتساب ✓' : 'مشاركة تقرير الجاهزية للأب والأم (واتساب)'}
        </button>
      </div>

      {/* Gemini Live Multimodal Committee Setup */}
      <div className="card">
        <h3 className="section-heading">
          <KeyRound size={18} color="#0F4C3A" /> عقل اللجنة الذكي بالصوت الحي (Gemini API)
        </h3>
        <p className="muted" style={{ marginTop: 0 }}>
          لتمكين اللجنة من سماع <strong>تلاوة القرآن والتجويد</strong> وإجابات ابنك الشفهية مباشرة، احصل على مفتاح مجاني من{' '}
          <strong>Google AI Studio</strong> ثم الصقه هنا (يُحفظ على الهاتف فقط ولا يُرسل لأي طرف آخر).
        </p>

        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
          مفتاح Gemini API:
        </label>
        <input
          type="password"
          className="input"
          dir="ltr"
          placeholder="AIzaSy..."
          value={apiKeyDraft}
          onChange={(e) => setApiKeyDraft(e.target.value)}
        />

        <label style={{ display: 'block', fontSize: 13, fontWeight: 700, margin: '10px 0 5px' }}>
          النموذج المستخدم:
        </label>
        <select
          className="select"
          dir="ltr"
          value={modelDraft}
          onChange={(e) => setModelDraft(e.target.value)}
        >
          <option value="gemini-2.5-flash">gemini-2.5-flash (الأفضل للصوت والتجويد — مُوصى به)</option>
          <option value="gemini-2.0-flash">gemini-2.0-flash (سريع ومستقر)</option>
          <option value="gemini-2.5-pro">gemini-2.5-pro (تحليل أعمق)</option>
        </select>

        <div className="row-wrap" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSaveSettings}>
            <CheckCircle2 size={16} /> {savedFlash ? 'تم الحفظ ✓' : 'حفظ الإعدادات'}
          </button>
          <button
            className="btn btn-gold"
            style={{ flex: 1 }}
            onClick={handleTestGemini}
            disabled={testing}
          >
            {testing ? <Loader2 size={16} /> : <Sliders size={16} />} فحص الاتصال
          </button>
        </div>

        {testResult && (
          <div
            style={{
              marginTop: 10,
              padding: '10px 12px',
              borderRadius: 10,
              fontSize: 13,
              background: testResult.ok ? '#E6F5ED' : '#FCECE9',
              color: testResult.ok ? '#155D3B' : '#9E2A1F',
              fontWeight: 700,
            }}
          >
            {testResult.msg}
          </div>
        )}
      </div>

      {/* Native Audio & TTS Test Card */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h3 className="section-heading" style={{ margin: 0 }}>
            <Volume2 size={18} color="#0F4C3A" /> اختبار الصوت والنطق العربي
          </h3>
          <span className="tag">{isNativeAndroidVoice() ? 'محرك أندرويد أصلي ✓' : 'وضع المتصفح'}</span>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          تحكم في سرعة نطق اللجنة وتأكد من عمل صوت الأندرويد العربي قبل بدء التدريب.
        </p>
        <div className="row-between" style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>سرعة النطق: {settings.voiceRate.toFixed(1)}x</span>
          <input
            type="range"
            min="0.7"
            max="1.3"
            step="0.1"
            value={settings.voiceRate}
            onChange={(e) =>
              onUpdateSettings({ ...settings, voiceRate: parseFloat(e.target.value) })
            }
          />
        </div>
        <div className="row-wrap">
          <button
            className="btn btn-primary btn-sm"
            style={{ flex: 1 }}
            onClick={() =>
              speakText(
                'السلام عليكم ورحمة الله وبركاته. أهلاً بك في لجنة مقابلة منحة وقف الديانة التركي.',
                'ar',
                settings.voiceRate
              )
            }
          >
            <Volume2 size={15} /> اختبار الصوت الآن
          </button>
          <button className="btn btn-soft btn-sm" onClick={stopSpeaking}>
            إيقاف
          </button>
          {isNativeAndroidVoice() && (
            <button className="btn btn-outline btn-sm" onClick={openNativeTtsSettings}>
              إعدادات نطق الهاتف
            </button>
          )}
        </div>
      </div>

      {/* OTA Auto-Update Engine (GitHub) */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h3 className="section-heading" style={{ margin: 0 }}>
            <CloudDownload size={18} color="#0F4C3A" /> التحديث الذاتي التلقائي (GitHub OTA)
          </h3>
          <span className="tag">
            App v{ota.currentAppVersion} • Data v{ota.currentContentVersion}
          </span>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          يتحقق التطبيق تلقائياً عند التشغيل من مستودعك على GitHub لسحب أي أسئلة جديدة أو تحديثات دليل 2027 أو إصدارات APK جديدة دون الحاجة للبدء من الصفر.
        </p>

        <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>
          رابط قناة التحديث (Manifest URL):
        </label>
        <input
          className="input"
          dir="ltr"
          style={{ fontSize: 12 }}
          value={otaUrlDraft}
          onChange={(e) => setOtaUrlDraft(e.target.value)}
        />

        <div className="row-wrap" style={{ marginTop: 10 }}>
          <button
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={onCheckOta}
            disabled={ota.checking}
          >
            {ota.checking ? <Loader2 size={16} /> : <RefreshCw size={16} />} فحص وتحديث الآن
          </button>
          <a
            href="https://github.com/profmoustafaiesa-ui/tdv-committee-coach"
            target="_blank"
            rel="noreferrer"
            className="btn btn-soft"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} /> مستودع GitHub
          </a>
        </div>

        {ota.error && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: '#B83B2E', fontWeight: 700 }}>
            تنبيه التحديث: {ota.error}
          </div>
        )}

        {ota.remoteManifest && (
          <div
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 10,
              background: '#F6F4EE',
              fontSize: 12.5,
            }}
          >
            <div>
              <strong>آخر نسخة على السحابة:</strong> تطبيق v{ota.remoteManifest.appVersion} • محتوى v
              {ota.remoteManifest.contentVersion}
            </div>
            <div className="muted">{ota.remoteManifest.releaseNotes}</div>
            {ota.apkUpdateAvailable && (
              <a
                href={ota.remoteManifest.apkDownloadUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-gold btn-sm btn-block"
                style={{ marginTop: 8, textDecoration: 'none' }}
              >
                <Download size={14} /> تحميل وتثبيت التحديث الجديد للـ APK
              </a>
            )}
          </div>
        )}
      </div>

      {/* Recent Evaluations History */}
      {progress.evaluations.length > 0 && (
        <div className="card">
          <h3 className="section-heading" style={{ fontSize: 14.5 }}>
            آخر تقييمات اللجنة المسجلة
          </h3>
          {progress.evaluations.slice(0, 6).map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: '8px 0',
                borderBottom: '1px solid #EFECE3',
                fontSize: 13,
              }}
            >
              <div className="row-between">
                <strong>{ev.axisLabel}</strong>
                <span className={`tag ${ev.overallScore >= 80 ? 'success' : ev.overallScore >= 60 ? 'gold' : 'danger'}`}>
                  {ev.overallScore}%
                </span>
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {ev.verdict} • {ev.mode === 'gemini' ? 'لجنة ذكية' : 'أوفلاين'}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
