import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  RefreshCw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  VISUAL_GAME_META,
  generateCommitteeExamSet,
  generateVisualPuzzle,
  type VisualPuzzle,
} from '../engines/visualPuzzleEngine';
import type { DifficultyLevel, VisualGameType, VisualSessionRecord } from '../types';
import { VisualGlyphSvg } from './VisualGlyphSvg';

interface Props {
  onSessionComplete: (record: VisualSessionRecord) => void;
  recentSessions: VisualSessionRecord[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const EXAM_SECONDS = 10 * 60; // 10 minutes for 15 puzzles

export const VisualGamesArena: React.FC<Props> = ({ onSessionComplete, recentSessions }) => {
  const [arenaMode, setArenaMode] = useState<'practice' | 'exam'>('practice');
  const [gameType, setGameType] = useState<VisualGameType | 'mixed'>('mixed');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');

  // Practice state
  const [puzzle, setPuzzle] = useState<VisualPuzzle>(() => generateVisualPuzzle('mixed', 'medium'));
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [practiceCorrect, setPracticeCorrect] = useState(0);
  const [practiceTotal, setPracticeTotal] = useState(0);
  const [puzzleStartMs, setPuzzleStartMs] = useState(() => Date.now());
  const [totalTimeSec, setTotalTimeSec] = useState(0);

  // Exam state (15 timed committee puzzles)
  const [examPuzzles, setExamPuzzles] = useState<VisualPuzzle[]>([]);
  const [examIdx, setExamIdx] = useState(0);
  const [examAnswers, setExamAnswers] = useState<(number | null)[]>([]);
  const [examRemainingSec, setExamRemainingSec] = useState(EXAM_SECONDS);
  const [examFinished, setExamFinished] = useState(false);

  useEffect(() => {
    if (arenaMode !== 'exam' || examFinished || examPuzzles.length === 0) return;
    const id = window.setInterval(() => {
      setExamRemainingSec((prev) => {
        if (prev <= 1) {
          finishExam(examAnswers, examPuzzles, EXAM_SECONDS);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arenaMode, examFinished, examPuzzles, examAnswers]);

  const startNewPractice = (nextType = gameType, nextDiff = difficulty) => {
    setPuzzle(generateVisualPuzzle(nextType, nextDiff));
    setSelectedIdx(null);
    setPuzzleStartMs(Date.now());
  };

  const handlePracticeOption = (idx: number) => {
    if (selectedIdx !== null) return;
    setSelectedIdx(idx);
    const elapsed = Math.max(1, Math.round((Date.now() - puzzleStartMs) / 1000));
    const isRight = idx === puzzle.correctIndex;
    const nextCorrect = practiceCorrect + (isRight ? 1 : 0);
    const nextTotal = practiceTotal + 1;
    const nextTime = totalTimeSec + elapsed;
    setPracticeCorrect(nextCorrect);
    setPracticeTotal(nextTotal);
    setTotalTimeSec(nextTime);

    // Save progress every 5 practice puzzles automatically
    if (nextTotal % 5 === 0) {
      onSessionComplete({
        id: `vis_p_${Date.now()}`,
        timestamp: new Date().toISOString(),
        mode: 'practice',
        gameType,
        difficulty,
        correct: nextCorrect,
        total: nextTotal,
        accuracy: Math.round((nextCorrect / nextTotal) * 100),
        avgSeconds: Math.round(nextTime / nextTotal),
      });
    }
  };

  const startCommitteeExam = () => {
    const set = generateCommitteeExamSet();
    setExamPuzzles(set);
    setExamAnswers(Array(set.length).fill(null));
    setExamIdx(0);
    setExamRemainingSec(EXAM_SECONDS);
    setExamFinished(false);
    setArenaMode('exam');
  };

  const finishExam = (answers: (number | null)[], puzzles: VisualPuzzle[], elapsedSec: number) => {
    if (examFinished) return;
    setExamFinished(true);
    let right = 0;
    puzzles.forEach((p, i) => {
      if (answers[i] === p.correctIndex) right++;
    });
    const accuracy = puzzles.length > 0 ? Math.round((right / puzzles.length) * 100) : 0;
    onSessionComplete({
      id: `vis_e_${Date.now()}`,
      timestamp: new Date().toISOString(),
      mode: 'exam',
      gameType: 'mixed',
      difficulty: 'committee',
      correct: right,
      total: puzzles.length,
      accuracy,
      avgSeconds: Math.max(1, Math.round(elapsedSec / Math.max(1, puzzles.length))),
    });
  };

  const handleExamSelect = (optIdx: number) => {
    const next = [...examAnswers];
    next[examIdx] = optIdx;
    setExamAnswers(next);
    if (examIdx < examPuzzles.length - 1) {
      setTimeout(() => setExamIdx((i) => i + 1), 180);
    } else {
      finishExam(next, examPuzzles, EXAM_SECONDS - examRemainingSec);
    }
  };

  const renderPuzzleBody = (p: VisualPuzzle) => {
    if (p.type === 'matrix' && p.matrixCells) {
      return (
        <div className="matrix-grid">
          {p.matrixCells.map((cell, i) =>
            cell ? (
              <div className="matrix-cell" key={i}>
                <VisualGlyphSvg glyph={cell} size={74} />
              </div>
            ) : (
              <div className="matrix-cell mystery" key={i}>
                ?
              </div>
            )
          )}
        </div>
      );
    }

    if (p.type === 'rotation' && p.referenceGlyph) {
      return (
        <div className="mirror-row">
          <div className="matrix-cell" style={{ width: 108, height: 108 }}>
            <VisualGlyphSvg glyph={p.referenceGlyph} size={92} />
          </div>
          <div className="eq-symbol">{p.rotationLabel || '↻ 90°'}</div>
          <div className="matrix-cell mystery" style={{ width: 108, height: 108 }}>
            ?
          </div>
        </div>
      );
    }

    if (p.type === 'mirror' && p.referenceGlyph) {
      return p.mirrorAxis === 'vertical' ? (
        <div className="mirror-row">
          <div className="matrix-cell" style={{ width: 108, height: 108 }}>
            <VisualGlyphSvg glyph={p.referenceGlyph} size={92} />
          </div>
          <div className="mirror-line-v" aria-label="محور مرآة رأسي" />
          <div className="matrix-cell mystery" style={{ width: 108, height: 108 }}>
            ?
          </div>
        </div>
      ) : (
        <div className="mirror-col">
          <div className="matrix-cell" style={{ width: 104, height: 104 }}>
            <VisualGlyphSvg glyph={p.referenceGlyph} size={88} />
          </div>
          <div className="mirror-line-h" aria-label="محور مرآة أفقي" />
          <div className="matrix-cell mystery" style={{ width: 104, height: 104 }}>
            ?
          </div>
        </div>
      );
    }

    if (p.type === 'sequence' && p.sequenceGlyphs) {
      return (
        <div className="sequence-row">
          {p.sequenceGlyphs.map((g, i) => (
            <div
              className="matrix-cell"
              key={i}
              style={{ padding: '4px 2px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}
            >
              <span style={{ fontSize: 10, fontWeight: 800, color: '#556660', lineHeight: 1 }}>
                {i + 1}
              </span>
              <VisualGlyphSvg glyph={g} size={46} />
            </div>
          ))}
          <div
            className="matrix-cell mystery"
            style={{ fontSize: 18, padding: '4px 2px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, color: '#9A6E1C', lineHeight: 1 }}>5</span>
            <span>?</span>
          </div>
        </div>
      );
    }

    if (p.type === 'xor_grid' && p.gridOp) {
      return (
        <div className="eq-row">
          <div className="matrix-cell" style={{ width: 92, height: 92 }}>
            <VisualGlyphSvg glyph={p.gridOp.left} size={78} />
          </div>
          <div className="eq-symbol">{p.gridOp.operator === 'XOR' ? '⊕' : '∪'}</div>
          <div className="matrix-cell" style={{ width: 92, height: 92 }}>
            <VisualGlyphSvg glyph={p.gridOp.right} size={78} />
          </div>
          <div className="eq-symbol">=</div>
          <div className="matrix-cell mystery" style={{ width: 76, height: 76 }}>
            ?
          </div>
        </div>
      );
    }

    // Odd-one-out shows the 4 choices directly as the puzzle
    return (
      <div className="muted" style={{ textAlign: 'center', fontWeight: 700 }}>
        قارن الأشكال الأربعة بالأسفل واختر الشكل الوحيد المختلف عنها
      </div>
    );
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <>
      {/* Header Card */}
      <div className="card card-emerald-soft">
        <div className="row-between">
          <div>
            <h2 className="section-heading" style={{ marginBottom: 4 }}>
              <Eye size={19} color="#0F4C3A" /> اختبار القدرة البصرية (Görsel Yetenek)
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              اختبار غير لفظي مطابق لنظام لجنة الوقف التركي — يقيس التحليل البصري وسرعة البديهة.
            </p>
          </div>
        </div>
        <div className="row-wrap" style={{ marginTop: 12 }}>
          <button
            className={`btn btn-sm ${arenaMode === 'practice' ? 'btn-primary' : 'btn-soft'}`}
            onClick={() => setArenaMode('practice')}
          >
            <Sparkles size={15} /> تدريب حر بشرح فوري
          </button>
          <button
            className={`btn btn-sm ${arenaMode === 'exam' ? 'btn-gold' : 'btn-outline'}`}
            onClick={startCommitteeExam}
          >
            <Clock size={15} /> امتحان اللجنة (15 سؤال / 10 د)
          </button>
        </div>
      </div>

      {arenaMode === 'practice' ? (
        <>
          {/* Game Type Filter */}
          <div className="pill-tabs">
            <button
              className={`pill-tab ${gameType === 'mixed' ? 'active' : ''}`}
              onClick={() => {
                setGameType('mixed');
                startNewPractice('mixed', difficulty);
              }}
            >
              متنوع (الكل)
            </button>
            {(Object.keys(VISUAL_GAME_META) as VisualGameType[]).map((key) => (
              <button
                key={key}
                className={`pill-tab ${gameType === key ? 'active' : ''}`}
                onClick={() => {
                  setGameType(key);
                  startNewPractice(key, difficulty);
                }}
              >
                {VISUAL_GAME_META[key].shortLabel}
              </button>
            ))}
          </div>

          {/* Difficulty + Live Score */}
          <div className="card" style={{ padding: '10px 14px' }}>
            <div className="row-between">
              <div className="row-wrap" style={{ gap: 6 }}>
                {(
                  [
                    ['easy', 'سهل'],
                    ['medium', 'متوسط'],
                    ['committee', 'مستوى اللجنة'],
                  ] as [DifficultyLevel, string][]
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    className={`btn btn-sm ${difficulty === lvl ? 'btn-primary' : 'btn-soft'}`}
                    style={{ padding: '5px 10px' }}
                    onClick={() => {
                      setDifficulty(lvl);
                      startNewPractice(gameType, lvl);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="tag gold">
                <Flame size={13} /> {practiceCorrect}/{practiceTotal}
              </span>
            </div>
          </div>

          {/* Active Puzzle Card */}
          <div className="card">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <span className="tag">{puzzle.typeLabel}</span>
              <span className="muted" style={{ fontSize: 12 }}>
                {puzzle.promptHint}
              </span>
            </div>

            <div className="visual-stage">
              {renderPuzzleBody(puzzle)}

              <div className="options-grid" style={{ marginTop: 6 }}>
                {puzzle.options.map((opt, idx) => {
                  let cls = 'option-card';
                  if (selectedIdx !== null) {
                    if (idx === puzzle.correctIndex) cls += ' correct';
                    else if (idx === selectedIdx) cls += ' wrong';
                  }
                  return (
                    <button
                      key={idx}
                      className={cls}
                      onClick={() => handlePracticeOption(idx)}
                    >
                      <VisualGlyphSvg glyph={opt} size={82} />
                      <span className="option-label">خيار {OPTION_LETTERS[idx]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedIdx !== null && (
              <div
                className="card"
                style={{
                  marginTop: 12,
                  background: selectedIdx === puzzle.correctIndex ? '#E6F5ED' : '#FCECE9',
                  borderColor: selectedIdx === puzzle.correctIndex ? '#B6DFC9' : '#F0C0B8',
                }}
              >
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {selectedIdx === puzzle.correctIndex ? (
                      <>
                        <CheckCircle2 size={18} color="#1D7A4F" /> إجابة عبقرية وصحيحة!
                      </>
                    ) : (
                      <>
                        <XCircle size={18} color="#B83B2E" /> الإجابة الصحيحة هي خيار{' '}
                        {OPTION_LETTERS[puzzle.correctIndex]}
                      </>
                    )}
                  </strong>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>{puzzle.explanation}</p>
                <button className="btn btn-primary btn-block" onClick={() => startNewPractice()}>
                  <RefreshCw size={16} /> السؤال البصري التالي
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        /* EXAM MODE */
        <div className="card">
          {!examFinished && examPuzzles[examIdx] ? (
            <>
              <div className="row-between" style={{ marginBottom: 10 }}>
                <span className="tag">
                  سؤال {examIdx + 1} من {examPuzzles.length}
                </span>
                <span className={`tag ${examRemainingSec < 90 ? 'danger' : 'gold'}`}>
                  <Clock size={13} /> {formatTimer(examRemainingSec)}
                </span>
              </div>
              <div className="progress-track" style={{ marginBottom: 12 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${((examIdx + 1) / examPuzzles.length) * 100}%` }}
                />
              </div>

              <div className="visual-stage">
                <div className="muted" style={{ fontWeight: 700 }}>
                  {examPuzzles[examIdx].typeLabel} — {examPuzzles[examIdx].promptHint}
                </div>
                {renderPuzzleBody(examPuzzles[examIdx])}
                <div className="options-grid" style={{ marginTop: 6 }}>
                  {examPuzzles[examIdx].options.map((opt, idx) => (
                    <button
                      key={idx}
                      className="option-card"
                      onClick={() => handleExamSelect(idx)}
                    >
                      <VisualGlyphSvg glyph={opt} size={82} />
                      <span className="option-label">خيار {OPTION_LETTERS[idx]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div>
              {(() => {
                const right = examPuzzles.filter((p, i) => examAnswers[i] === p.correctIndex).length;
                const pct = Math.round((right / Math.max(1, examPuzzles.length)) * 100);
                return (
                  <>
                    <div className="score-banner">
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 16 }}>
                          <Trophy size={18} style={{ verticalAlign: 'middle' }} /> نتيجة امتحان القدرة البصرية
                        </div>
                        <div className="muted">
                          أجبت {right} إجابات صحيحة من {examPuzzles.length} سؤالاً
                        </div>
                      </div>
                      <div className="score-big">{pct}%</div>
                    </div>
                    <p style={{ fontSize: 13.5 }}>
                      {pct >= 80
                        ? 'مستوى ممتاز جداً ومطابق لطلاب القبول الأوائل في مدارس الأناضول! حافظ على السرعة والهدوء.'
                        : pct >= 60
                        ? 'مستوى جيد جداً، راجع الأخطاء بالأسفل وتدرّب 10 دقائق يومياً على المصفوفات والتدوير.'
                        : 'بداية جيدة! سر التفوق في الاختبار البصري هو التدريب اليومي على قواعد التدوير والـ XOR.'}
                    </p>
                    <div className="divider" />
                    <strong style={{ fontSize: 14 }}>مراجعة سريعة للأسئلة التي أخطأت فيها:</strong>
                    {examPuzzles.map((p, i) =>
                      examAnswers[i] !== p.correctIndex ? (
                        <div
                          key={p.id}
                          style={{
                            marginTop: 8,
                            padding: 10,
                            borderRadius: 10,
                            background: '#FCECE9',
                            fontSize: 13,
                          }}
                        >
                          <strong>
                            سؤال {i + 1} ({p.typeLabel}):
                          </strong>{' '}
                          اخترت {examAnswers[i] !== null ? OPTION_LETTERS[examAnswers[i]!] : 'بدون إجابة'}،
                          والصحيح {OPTION_LETTERS[p.correctIndex]}. {p.explanation}
                        </div>
                      ) : null
                    )}
                    <button
                      className="btn btn-primary btn-block"
                      style={{ marginTop: 14 }}
                      onClick={startCommitteeExam}
                    >
                      <RefreshCw size={16} /> بدء امتحان لجنة جديد (أسئلة جديدة تماماً)
                    </button>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Recent Visual Records */}
      {recentSessions.length > 0 && (
        <div className="card">
          <h3 className="section-heading" style={{ fontSize: 14.5 }}>
            سجل جلساتك البصرية الأخيرة
          </h3>
          {recentSessions.slice(0, 4).map((s) => (
            <div key={s.id} className="row-between" style={{ padding: '6px 0', borderBottom: '1px solid #EFECE3', fontSize: 13 }}>
              <span>
                {s.mode === 'exam' ? 'امتحان اللجنة الكامل' : 'تدريب بصري'} ({s.correct}/{s.total})
              </span>
              <span className={`tag ${s.accuracy >= 80 ? 'success' : s.accuracy >= 60 ? 'gold' : 'danger'}`}>
                {s.accuracy}% • {s.avgSeconds}ث/سؤال
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
