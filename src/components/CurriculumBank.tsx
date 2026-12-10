import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mic,
  Search,
  Volume2,
} from 'lucide-react';
import type { ContentBundle, QuestionItem } from '../types';
import { speakText } from '../services/voiceEngine';

interface Props {
  bundle: ContentBundle;
  masteredIds: string[];
  voiceRate: number;
  onToggleMastered: (questionId: string) => void;
  onPracticeQuestion: (q: QuestionItem) => void;
}

export const CurriculumBank: React.FC<Props> = ({
  bundle,
  masteredIds,
  voiceRate,
  onToggleMastered,
  onPracticeQuestion,
}) => {
  const [selectedEp, setSelectedEp] = useState<string>(bundle.modules[0]?.id || 'EP01');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return bundle.modules
        .flatMap((m) => m.questions)
        .filter(
          (item) =>
            item.question.toLowerCase().includes(q) ||
            item.modelAnswer.toLowerCase().includes(q) ||
            item.axisLabel.toLowerCase().includes(q)
        );
    }
    return bundle.modules.find((m) => m.id === selectedEp)?.questions || [];
  }, [bundle, selectedEp, search]);

  const currentModule = bundle.modules.find((m) => m.id === selectedEp);

  return (
    <>
      <div className="card card-emerald-soft">
        <h2 className="section-heading" style={{ marginBottom: 6 }}>
          <BookOpen size={19} color="#0F4C3A" /> المنهج الشامل وبنك الأسئلة (60 سؤالاً)
        </h2>
        <div style={{ position: 'relative' }}>
          <input
            className="input"
            style={{ paddingRight: 38 }}
            placeholder="ابحث في أي سؤال أو موضوع (مثل: التجويد، السيرة، تركيا، القلعة)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Search
            size={16}
            color="#556660"
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)' }}
          />
        </div>
      </div>

      {!search.trim() && (
        <div className="pill-tabs">
          {bundle.modules.map((m) => {
            const done = m.questions.filter((q) => masteredIds.includes(q.id)).length;
            return (
              <button
                key={m.id}
                className={`pill-tab ${selectedEp === m.id ? 'active' : ''}`}
                onClick={() => setSelectedEp(m.id)}
              >
                {m.id}: {m.shortTitle} ({done}/{m.questions.length})
              </button>
            );
          })}
        </div>
      )}

      {!search.trim() && currentModule && (
        <div className="card" style={{ padding: '12px 14px' }}>
          <strong style={{ fontSize: 14, color: '#0F4C3A' }}>{currentModule.title}</strong>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>
            اضغط على أي سؤال لكشف «رؤية اللجنة» والإجابة النموذجية، أو اختبر نفسك مباشرة بالصوت.
          </p>
        </div>
      )}

      {visibleQuestions.map((item) => {
        const isOpen = expandedId === item.id;
        const isDone = masteredIds.includes(item.id);
        return (
          <div className="card" key={item.id}>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span className="tag">{item.qNum}</span>
              <button
                className={`tag ${isDone ? 'success' : ''}`}
                onClick={() => onToggleMastered(item.id)}
              >
                <CheckCircle2 size={13} /> {isDone ? 'متقن ✓' : 'تحديد كمتقن'}
              </button>
            </div>

            <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800, lineHeight: 1.7 }}>
              {item.question}
            </p>

            <div className="row-wrap">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => onPracticeQuestion(item)}
              >
                <Mic size={14} /> اختبرني فيه الآن
              </button>
              <button
                className="btn btn-soft btn-sm"
                onClick={() => setExpandedId(isOpen ? null : item.id)}
              >
                {isOpen ? (
                  <>
                    <ChevronUp size={14} /> إخفاء التحليل والإجابة
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} /> رؤية اللجنة والإجابة النموذجية
                  </>
                )}
              </button>
            </div>

            {isOpen && (
              <div style={{ marginTop: 12 }}>
                <div className="card card-gold" style={{ padding: 12, marginBottom: 10 }}>
                  <strong style={{ fontSize: 13, color: '#7A540E' }}>
                    لماذا تسأل اللجنة هذا السؤال؟ (الرسالة المطلوبة):
                  </strong>
                  <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>{item.coachInsight}</p>
                </div>

                <div
                  style={{
                    background: '#F6F4EE',
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <strong style={{ fontSize: 13, color: '#0F4C3A' }}>الإجابة النموذجية:</strong>
                    <button
                      className="btn btn-soft btn-sm"
                      onClick={() => speakText(item.modelAnswer, item.isEnglish ? 'en' : 'ar', voiceRate)}
                    >
                      <Volume2 size={13} /> استمع
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.8 }}>{item.modelAnswer}</p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
