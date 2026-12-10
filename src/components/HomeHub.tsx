import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  Eye,
  Flame,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ContentBundle, OTAStatus, UserProgress } from '../types';
import { computeReadiness } from '../services/storage';

interface Props {
  bundle: ContentBundle;
  progress: UserProgress;
  ota: OTAStatus;
  hasGeminiKey: boolean;
  onNavigate: (tab: 'home' | 'committee' | 'visual' | 'curriculum' | 'parent', subMode?: string) => void;
  onCheckOta: () => void;
}

export const HomeHub: React.FC<Props> = ({
  bundle,
  progress,
  ota,
  hasGeminiKey,
  onNavigate,
  onCheckOta,
}) => {
  const [showRoadmap, setShowRoadmap] = useState(false);
  const { overall, axes } = computeReadiness(progress, bundle);
  const totalQuestions = bundle.modules.reduce((s, m) => s + m.questions.length, 0);

  const circumference = 2 * Math.PI * 36;
  const dashOffset = circumference - (overall / 100) * circumference;

  return (
    <>
      {/* OTA Update Banner if APK update or fresh content update arrived */}
      {(ota.apkUpdateAvailable || ota.contentUpdatedJustNow) && (
        <div className="ota-banner">
          <div>
            <strong>
              {ota.apkUpdateAvailable
                ? `يتوفر إصدار جديد للتطبيق (v${ota.remoteManifest?.appVersion})`
                : `تم تحديث المحتوى تلقائياً إلى الإصدار v${ota.currentContentVersion}!`}
            </strong>
            <div className="muted" style={{ fontSize: 12 }}>
              {ota.remoteManifest?.releaseNotes}
            </div>
          </div>
          {ota.apkUpdateAvailable && ota.remoteManifest?.apkDownloadUrl && (
            <a
              href={ota.remoteManifest.apkDownloadUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-gold btn-sm"
              style={{ textDecoration: 'none', flexShrink: 0 }}
            >
              <Download size={14} /> تثبيت
            </a>
          )}
        </div>
      )}

      {/* Hero Readiness Card */}
      <div className="card-hero">
        <div className="hero-grid">
          <div>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: '#F5D88F',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <ShieldCheck size={14} /> محاكي لجنة وقف الديانة التركي 2027
            </span>
            <h1 style={{ margin: '4px 0 6px', fontSize: 21, fontWeight: 800 }}>
              جاهزيتك للمقابلة الرسمية
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.84)' }}>
              {overall >= 80
                ? 'أداء بطولي! استمر في الامتحانات التجريبية والقرآن يومياً.'
                : overall >= 45
                ? 'تقدم ممتاز — ركّز على المحاور الأقل درجة لتتخطى 85%.'
                : 'ابدأ اليوم بـ 15 دقيقة: سؤالين أمام اللجنة + 5 ألغاز بصرية!'}
            </p>
          </div>
          <div className="readiness-ring">
            <svg width="88" height="88" viewBox="0 0 88 88">
              <circle cx="44" cy="44" r="36" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="8" />
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke="#F0C765"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="readiness-ring-val">{overall}%</span>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-tile">
            <strong>
              {progress.masteredQuestionIds.length}/{totalQuestions}
            </strong>
            <span>سؤال متقن</span>
          </div>
          <div className="stat-tile">
            <strong>{progress.evaluations.length + progress.quranEvaluations.length}</strong>
            <span>تقييم لجنة</span>
          </div>
          <div className="stat-tile">
            <strong>
              <Flame size={15} style={{ verticalAlign: 'middle' }} /> {progress.streakDays}
            </strong>
            <span>يوم متتالي</span>
          </div>
        </div>
      </div>

      {/* Quick Launch Action Tiles */}
      <div className="quick-grid">
        <button className="quick-tile" onClick={() => onNavigate('committee', 'interview')}>
          <div className="quick-icon">
            <Mic size={20} />
          </div>
          <h4>ادخل قاعة اللجنة الآن</h4>
          <p>إجابة بالصوت أو الكتابة مع تقييم فوري من 5 محاور وكوتش مصري.</p>
        </button>

        <button className="quick-tile" onClick={() => onNavigate('visual')}>
          <div className="quick-icon gold">
            <Eye size={20} />
          </div>
          <h4>الألعاب البصرية (Görsel)</h4>
          <p>6 أنماط ذكاء بصري غير لفظي + امتحان لجنة حقيقي بـ 15 سؤالاً.</p>
        </button>

        <button className="quick-tile" onClick={() => onNavigate('committee', 'quran')}>
          <div className="quick-icon">
            <BookOpen size={20} />
          </div>
          <h4>اختبار القرآن والتجويد</h4>
          <p>اقرأ بصوتك مباشرة وتلقَّ تقييماً للمخارج والأحكام والمدود.</p>
        </button>

        <button className="quick-tile" onClick={() => onNavigate('committee', 'chat')}>
          <div className="quick-icon gold">
            <Sparkles size={20} />
          </div>
          <h4>مقابلة حية متصلة</h4>
          <p>حوار تفاعلي مستمر مع لجنة الوقف بأسئلة متابعة مفاجئة.</p>
        </button>
      </div>

      {/* Prompt to activate Gemini AI if not yet entered */}
      {!hasGeminiKey && (
        <div className="card card-gold">
          <div className="row-between">
            <div>
              <strong style={{ fontSize: 14 }}>تفعيل «اللجنة الحية بالصوت» (مجاني عبر Gemini)</strong>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12.5 }}>
                التطبيق يعمل الآن 100% أوفلاين. أضف مفتاح Gemini API المجاني مرة واحدة ليسمع الذكاء الاصطناعي تلاوة ابنك وصوته ويقيّمه كلجنة حقيقية.
              </p>
            </div>
            <button
              className="btn btn-gold btn-sm"
              style={{ flexShrink: 0 }}
              onClick={() => onNavigate('parent')}
            >
              تفعيل الآن
            </button>
          </div>
        </div>
      )}

      {/* 8-Axis TDV Readiness Matrix */}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h3 className="section-heading" style={{ margin: 0 }}>
            <Compass size={18} color="#0F4C3A" /> خريطة الجاهزية لمحاور اللجنة
          </h3>
          <span className="muted" style={{ fontSize: 12 }}>
            الهدف الآمن: 85%+
          </span>
        </div>

        {axes.map((ax) => {
          const cls = ax.score >= 80 ? 'high' : ax.score >= 50 ? 'mid' : 'low';
          return (
            <div className="axis-bar-row" key={ax.axisId}>
              <div className="axis-bar-head">
                <span>{ax.label}</span>
                <span>{ax.score}%</span>
              </div>
              <div className="progress-track">
                <div className={`progress-fill ${cls}`} style={{ width: `${Math.max(3, ax.score)}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Expandable 2026/2027 Official Constitution & Roadmap */}
      <div className="card">
        <button
          className="row-between btn-block"
          style={{ padding: 0, textAlign: 'right' }}
          onClick={() => setShowRoadmap((v) => !v)}
        >
          <span className="section-heading" style={{ margin: 0, fontSize: 15 }}>
            دستور المنحة وخريطة الطريق (2026–2027)
          </span>
          {showRoadmap ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showRoadmap && (
          <div style={{ marginTop: 12 }}>
            <p className="muted" style={{ marginTop: 0 }}>
              {bundle.constitution.cycleNote}
            </p>
            <strong style={{ fontSize: 13.5 }}>حقائق رسمية حاسمة:</strong>
            <ul className="clean-list" style={{ marginBottom: 12 }}>
              {bundle.constitution.keyFacts.map((fact, i) => (
                <li key={i}>{fact}</li>
              ))}
            </ul>
            <strong style={{ fontSize: 13.5 }}>مراحل التقديم الخمس:</strong>
            {bundle.constitution.timeline.map((t, i) => (
              <div
                key={i}
                style={{
                  marginTop: 8,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#F6F4EE',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: '#0F4C3A' }}>{t.phase}</div>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{t.title}</div>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {t.detail}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Compact OTA Footer Status */}
      <div className="row-between" style={{ padding: '0 4px', fontSize: 12, color: '#556660' }}>
        <span>
          المحتوى v{ota.currentContentVersion} • التطبيق v{ota.currentAppVersion}
        </span>
        <button
          style={{ color: '#0F4C3A', fontWeight: 700, fontSize: 12 }}
          onClick={onCheckOta}
          disabled={ota.checking}
        >
          {ota.checking ? 'جارٍ فحص التحديثات...' : 'فحص تحديثات GitHub الآن'}
        </button>
      </div>
    </>
  );
};
