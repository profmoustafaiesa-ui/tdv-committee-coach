import type {
  CommitteeEvaluation,
  QuestionItem,
  QuranEvaluation,
  QuranPassage,
} from '../types';
import type { RecordedAudioResult } from './voiceEngine';

const TDV_COMMITTEE_SYSTEM_PROMPT = `أنت "لجنة المقابلة الرسمية لمنحة مدارس الأناضول إمام وخطيب الدولية التابعة لوقف الديانة التركي (TDV - Uluslararası Anadolu İmam Hatip Lisesi)".
تتكون اللجنة من 3 خبراء متكاملين:
1. شيخ القرآن والتجويد (يدقق في المخارج، الأحكام، المدود، الخشوع، وصدق العلاقة بالقرآن).
2. أستاذ العلوم الشرعية والثقافة الإسلامية (يدقق في الفهم العميق للعقيدة، الفقه، السيرة، التاريخ، وربطها بالواقع لا الحفظ الأعمى).
3. خبير التقييم التربوي والنفسي (يدقق في النضج، الاستقلالية في السكن الداخلي، الثقة بالنفس، الصدق، الوضوح، وتجنب الكليشيهات المحفوظة).

الملف التربوي للمتقدم:
- طالب مصري عمره 15 عاماً، يدرس في الصف الثالث الإعدادي بمدرسة حكومية تجريبية للغات (غير أزهرية).
- كونه من مدرسة لغات غير أزهرية يُعد ميزة قوية (تأسيس علمي ولغوي ممتاز) متى أثبت أنه يختار المسار الشرعي والقرآني بإرادة واعية وحب صادق لا إجباراً.
- المنحة تستهدف بناء شخصية مسلمة متوازنة (علوم حديثة + علوم شرعية) وسفير لبلده في تركيا.

قواعد التقييم الصارمة للجنة:
- كافئ الصدق، الأمثلة الواقعية، الربط المنطقي (لماذا؟)، وهدوء الأسلوب.
- اكشف فوراً أي "كليشيهات محفوظة" أو إجابات إنشائية جوفاء أو ادعاء مثالية مصطنعة، وخفّض درجة (authenticity) مع تنبيه الطالب بأسلوب تربوي دافئ.
- في خانة (committeeReaction): تحدث بلسان رئيس اللجنة بفصحى رصينة ومهذبة كما يحدث في القاعة الحقيقية.
- في خانة (egyptianCoachFeedback): تحدث بلسان "الكوتش المصري" بلهجة مصرية قاهرية دافئة ومحفزة ومباشرة (مثل مدرب شاب حكيم يوجه الطالب كيف يطوّر إجابته بالضبط ولماذا اللجنة سألت هذا السؤال).
- في خانة (upgradedAnswer): أعد صياغة إجابة الطالب نفسها بعد تطويرها وتعميقها لتصبح بمستوى القبول الممتاز مع الحفاظ على بصمته الشخصية.
- في خانة (followUpQuestion): اطرح سؤال متابعة ذكياً ومفاجئاً يختبر عمق ما قاله الطالب فعلاً (كما تفعل اللجنة الحقيقية للتأكد أنه ليس حافظاً).`;

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

async function callGeminiJson<T>(
  apiKey: string,
  model: string,
  systemInstruction: string,
  userParts: GeminiPart[]
): Promise<T> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: userParts }],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    let errDetail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      errDetail = errJson?.error?.message || errDetail;
    } catch {
      // ignore
    }
    throw new Error(`فشل الاتصال بنموذج Gemini: ${errDetail}`);
  }

  const data = await response.json();
  const rawText: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('') || '';
  if (!rawText) {
    throw new Error('لم يُرجع النموذج استجابة صالحة.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  return JSON.parse(cleaned) as T;
}

export async function testGeminiConnection(apiKey: string, model: string): Promise<string> {
  const res = await callGeminiJson<{ status: string; message: string }>(
    apiKey,
    model,
    'أنت مساعد فحص اتصال. أجب دائماً بصيغة JSON فقط: {"status":"ok","message":"رسالة قصيرة بالعربية"}',
    [{ text: 'اختبار اتصال لجنة الوقف 2027.' }]
  );
  return res.message || 'تم الاتصال بنجاح بعقل اللجنة الذكي!';
}

function scoreToVerdict(score: number): CommitteeEvaluation['verdict'] {
  if (score >= 85) return 'ممتاز — جاهز للجنة';
  if (score >= 70) return 'جيد جداً — يحتاج صقل بسيط';
  if (score >= 52) return 'مقبول — يحتاج تعميق';
  return 'يحتاج إعادة تدريب';
}

export async function evaluateAnswerWithGemini(params: {
  apiKey: string;
  model: string;
  question: QuestionItem;
  textAnswer: string;
  audio?: RecordedAudioResult | null;
}): Promise<CommitteeEvaluation> {
  const { apiKey, model, question, textAnswer, audio } = params;

  const promptText = `قيّم إجابة الطالب على سؤال المقابلة التالي بدقة واحترافية عالية:

[المحور]: ${question.axisLabel}
[سؤال اللجنة]: ${question.question}
[الهدف الخفي للجنة ومعيار التقييم]: ${question.coachInsight}
[الإجابة النموذجية المرجعية]: ${question.modelAnswer}
[إجابة الطالب المكتوبة/المنطوقة]: ${textAnswer ? textAnswer : '(أجاب الطالب بالتسجيل الصوتي المرفق — استمع لصوته ونبرته وثقته ومخارج حروفه بدقة، واكتب تفريغ ما قاله في studentTranscript)'}

أعد النتيجة حصراً بكائن JSON يطابق الهيكل التالي بدقة:
{
  "studentTranscript": "نص إجابة الطالب كما قالها (أو تفريغ الصوت بدقة إن كان صوتياً)",
  "overallScore": 84,
  "subScores": {
    "clarity": 8,
    "depth": 8,
    "language": 9,
    "authenticity": 9,
    "committeeFit": 8
  },
  "committeeReaction": "تعليق رئيس اللجنة بفصحى رصينة (2-3 جمل)",
  "egyptianCoachFeedback": "شرح عميق ومباشر بالعامية المصرية الدافئة: ماذا لاحظت اللجنة في إجابتك، وما الرسالة التي وصلت فعلاً، وكيف تقويها (4-6 جمل)",
  "strengths": ["نقطة قوة محددة 1", "نقطة قوة محددة 2"],
  "improvements": ["نقطة تحسين عملية 1", "نقطة تحسين عملية 2"],
  "upgradedAnswer": "نسخة مطوّرة ومصقولة من إجابة الطالب نفسها بمستوى القبول الممتاز",
  "followUpQuestion": "سؤال متابعة مفاجئ وذكي تطرحه اللجنة بناءً على إجابة الطالب تحديداً"
}`;

  const parts: GeminiPart[] = [{ text: promptText }];
  if (audio?.base64) {
    parts.push({
      inlineData: {
        mimeType: audio.mimeType || 'audio/webm',
        data: audio.base64,
      },
    });
  }

  const raw = await callGeminiJson<{
    studentTranscript: string;
    overallScore: number;
    subScores: CommitteeEvaluation['subScores'];
    committeeReaction: string;
    egyptianCoachFeedback: string;
    strengths: string[];
    improvements: string[];
    upgradedAnswer: string;
    followUpQuestion?: string;
  }>(apiKey, model, TDV_COMMITTEE_SYSTEM_PROMPT, parts);

  const clampedOverall = Math.max(0, Math.min(100, Math.round(raw.overallScore || 70)));
  return {
    id: `ev_${Date.now()}`,
    timestamp: new Date().toISOString(),
    questionId: question.id,
    axisId: question.axisId,
    axisLabel: question.axisLabel,
    questionText: question.question,
    studentTranscript: raw.studentTranscript || textAnswer || 'إجابة صوتية',
    usedAudio: Boolean(audio),
    mode: 'gemini',
    overallScore: clampedOverall,
    verdict: scoreToVerdict(clampedOverall),
    subScores: {
      clarity: clamp10(raw.subScores?.clarity),
      depth: clamp10(raw.subScores?.depth),
      language: clamp10(raw.subScores?.language),
      authenticity: clamp10(raw.subScores?.authenticity),
      committeeFit: clamp10(raw.subScores?.committeeFit),
    },
    committeeReaction: raw.committeeReaction || 'أحسنت في المحاولة، ونقدر ثقتك.',
    egyptianCoachFeedback: raw.egyptianCoachFeedback || '',
    strengths: Array.isArray(raw.strengths) ? raw.strengths.slice(0, 4) : [],
    improvements: Array.isArray(raw.improvements) ? raw.improvements.slice(0, 4) : [],
    upgradedAnswer: raw.upgradedAnswer || question.modelAnswer,
    followUpQuestion: raw.followUpQuestion,
  };
}

export async function evaluateQuranAudioWithGemini(params: {
  apiKey: string;
  model: string;
  passage: QuranPassage;
  audio: RecordedAudioResult;
}): Promise<QuranEvaluation> {
  const { apiKey, model, passage, audio } = params;

  const systemPrompt = `أنت شيخ مقرئ خبير في لجنة مقابلات منحة وقف الديانة التركي (TDV).
مهمتك: الاستماع بدقة متناهية للتسجيل الصوتي لتلاوة طالب مصري (15 سنة) للآيات المطلوبة برواية حفص عن عاصم، وتقييمه بموضوعية وتشجيع تربوي.
انتبه خاصة للأحكام المستهدفة في المقطع، ولأخطاء التشكيل (اللحن الجلي)، والمدود، والغنة، والقلقلة، ومخارج الحروف (مثل الضاد والصاد والذال والثاء والراء).
إن كان التسجيل صامتاً أو غير واضح أو لا يحتوي على تلاوة الآيات المطلوبة فنبّه الطالب بأدب واطلب إعادة التسجيل بوضوح.`;

  const promptText = `استمع للتسجيل الصوتي المرفق لتلاوة الطالب لهذا المقطع:
[السورة والمقطع]: ${passage.surah}
[النص القرآني المطلوب]: ${passage.text}
[أحكام التجويد المستهدفة في هذا الاختبار]:
- ${passage.tajweedTargets.join('\n- ')}

أعد التقييم حصراً بصيغة JSON مطابقة للهيكل التالي:
{
  "overallScore": 82,
  "makharij": 8,
  "ahkam": 8,
  "mudud": 8,
  "fluency": 9,
  "praisePoints": ["نقطة تميّز في التلاوة 1", "نقطة تميّز 2"],
  "mistakesFound": ["ملاحظة تجويدية محددة مع الكلمة القرآنية وكيفية تصحيحها"],
  "coachAdvice": "نصيحة عملية بالعامية المصرية القاهرية الدافئة تساعد الطالب يرفع مستواه قبل المقابلة",
  "nextDrill": "تمرين محدد لمدة 5 دقائق يطبقه الآن لتحسين أضعف نقطة في تلاوته"
}`;

  const raw = await callGeminiJson<{
    overallScore: number;
    makharij: number;
    ahkam: number;
    mudud: number;
    fluency: number;
    praisePoints: string[];
    mistakesFound: string[];
    coachAdvice: string;
    nextDrill: string;
  }>(apiKey, model, systemPrompt, [
    { text: promptText },
    {
      inlineData: {
        mimeType: audio.mimeType || 'audio/webm',
        data: audio.base64,
      },
    },
  ]);

  return {
    id: `qr_${Date.now()}`,
    timestamp: new Date().toISOString(),
    passageId: passage.id,
    surah: passage.surah,
    mode: 'gemini',
    overallScore: Math.max(0, Math.min(100, Math.round(raw.overallScore || 75))),
    makharij: clamp10(raw.makharij),
    ahkam: clamp10(raw.ahkam),
    mudud: clamp10(raw.mudud),
    fluency: clamp10(raw.fluency),
    praisePoints: Array.isArray(raw.praisePoints) ? raw.praisePoints : [],
    mistakesFound: Array.isArray(raw.mistakesFound) ? raw.mistakesFound : [],
    coachAdvice: raw.coachAdvice || '',
    nextDrill: raw.nextDrill || '',
  };
}

export interface CommitteeChatTurn {
  role: 'committee' | 'student';
  text: string;
  coachNote?: string;
  score?: number;
}

export async function runLiveCommitteeChatTurn(params: {
  apiKey: string;
  model: string;
  history: CommitteeChatTurn[];
  studentMessage: string;
  audio?: RecordedAudioResult | null;
}): Promise<{
  studentTranscript: string;
  committeeReply: string;
  coachTip: string;
  turnScore: number;
}> {
  const { apiKey, model, history, studentMessage, audio } = params;
  const transcriptSoFar = history
    .slice(-8)
    .map((h) => `${h.role === 'committee' ? 'اللجنة' : 'الطالب'}: ${h.text}`)
    .join('\n');

  const prompt = `هذه جلسة حوار مقابلة حيّة متصلة أمام لجنة وقف الديانة التركي (TDV 2027).
سجل الحوار حتى الآن:
${transcriptSoFar || '(بداية المقابلة للتو)'}

رد الطالب الآن: ${studentMessage || '(مرفق بالصوت — فرّغ صوته بدقة في studentTranscript)'}

تصرّف كلجنة حقيقية:
1. علّق باقتضاب ولباقة على كلام الطالب ثم اطرح سؤالاً تالياً طبيعياً (إما متابعة ذكية على ما قاله أو انتقال لمحور جديد من محاور الوقف: القرآن، العقيدة، الفقه، السيرة، النضج، الثقافة العامة، الإنجليزية).
2. أعطِه في coachTip ملاحظة قصيرة بالعامية المصرية عن قوة أو ثغرة رده الأخير.
3. قيّم هذا الرد من 0 إلى 100 في turnScore.

أعد JSON فقط:
{
  "studentTranscript": "نص ما قاله الطالب",
  "committeeReply": "رد اللجنة وسؤالها التالي بالفصحى المهذبة",
  "coachTip": "ملاحظة الكوتش السريعة بالعامية المصرية",
  "turnScore": 82
}`;

  const parts: GeminiPart[] = [{ text: prompt }];
  if (audio?.base64) {
    parts.push({
      inlineData: { mimeType: audio.mimeType || 'audio/webm', data: audio.base64 },
    });
  }

  return callGeminiJson(apiKey, model, TDV_COMMITTEE_SYSTEM_PROMPT, parts);
}

// ============================================================
// SMART OFFLINE EVALUATOR (100% LOCAL — ZERO API KEY NEEDED)
// ============================================================

function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const STOP_WORDS = new Set([
  'في', 'من', 'علي', 'الي', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي', 'ان', 'انا', 'هو',
  'هي', 'نحن', 'كان', 'يكون', 'كل', 'بين', 'او', 'ثم', 'لقد', 'قد', 'ما', 'لا', 'لم', 'لن',
  'بها', 'فيها', 'عليها', 'منها', 'اليها', 'التي', 'الذين', 'جدا', 'ايضا', 'حتى', 'قبل', 'بعد',
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'are', 'was',
]);

function extractKeywords(text: string): string[] {
  const norm = normalizeArabic(text);
  const tokens = norm.split(' ').filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(tokens));
}

export function evaluateAnswerOffline(params: {
  question: QuestionItem;
  textAnswer: string;
  audioDurationSeconds?: number;
}): CommitteeEvaluation {
  const { question, textAnswer, audioDurationSeconds = 0 } = params;
  const studentNorm = normalizeArabic(textAnswer);
  const words = studentNorm ? studentNorm.split(' ').filter(Boolean) : [];
  const wordCount = words.length;

  const modelKws = extractKeywords(question.modelAnswer);
  const studentSet = new Set(extractKeywords(textAnswer));

  let matchedCount = 0;
  for (const kw of modelKws) {
    if (studentSet.has(kw)) {
      matchedCount++;
    } else {
      // Partial stem match for Arabic prefixes/suffixes (4+ chars)
      const stem = kw.length >= 5 ? kw.slice(1, 5) : kw;
      for (const sw of studentSet) {
        if (sw.includes(stem)) {
          matchedCount += 0.65;
          break;
        }
      }
    }
  }

  const coverageRatio = modelKws.length > 0 ? Math.min(1, matchedCount / Math.max(6, modelKws.length * 0.42)) : 0.6;
  const hasReasoning = /(لان|لأن|بسبب|عشان|لكي|حيث|مثل|مثلا|اولا|ثانيا|because|for example|first)/i.test(studentNorm);
  const hasClicheOnly = wordCount > 0 && wordCount < 14 && /(احسن|جميله|بحب تركيا|اريد ان انجح|بحب الدين)/.test(studentNorm);

  let clarity = 5;
  let depth = 5;
  let language = 6;
  let authenticity = 7;
  let committeeFit = 5;

  if (wordCount === 0 && audioDurationSeconds > 0) {
    // Recorded audio without API key — give audio self-review baseline
    const durBonus = audioDurationSeconds >= 20 && audioDurationSeconds <= 90 ? 2 : audioDurationSeconds >= 10 ? 1 : 0;
    clarity = 6 + durBonus;
    depth = 6 + durBonus;
    language = 7;
    authenticity = 7;
    committeeFit = 6 + durBonus;
  } else {
    const lengthScore = wordCount >= 35 ? 3 : wordCount >= 18 ? 2 : wordCount >= 8 ? 1 : 0;
    clarity = clamp10(4 + lengthScore + (hasReasoning ? 2 : 0));
    depth = clamp10(Math.round(3 + coverageRatio * 5 + (hasReasoning ? 2 : 0)));
    language = clamp10(5 + lengthScore + (wordCount >= 20 ? 1 : 0));
    authenticity = clamp10(hasClicheOnly ? 4 : 6 + (hasReasoning ? 2 : 0) + (wordCount >= 22 ? 1 : 0));
    committeeFit = clamp10(Math.round(3 + coverageRatio * 6 + (hasReasoning ? 1 : 0)));
  }

  const overall = Math.round(((clarity + depth + language + authenticity + committeeFit) / 50) * 100);

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (audioDurationSeconds >= 15) {
    strengths.push(`سجّلت إجابتك بالصوت لمدة ${audioDurationSeconds} ثانية — التدريب الصوتي يبني ثقتك الحقيقية أمام اللجنة.`);
  }
  if (wordCount >= 25) {
    strengths.push('حجم الإجابة مناسب ومتوازن ويظهر قدرة جيدة على التعبير.');
  }
  if (hasReasoning) {
    strengths.push('استخدمت التعليل وذكر الأسباب (لأن/مثل/أولاً) وهذه أهم علامة نضج تبحث عنها اللجنة.');
  }
  if (coverageRatio >= 0.55) {
    strengths.push('غطّيت جزءاً جيداً من المحاور والمفاهيم الأساسية التي تبحث عنها لجنة الوقف.');
  }
  if (strengths.length === 0) {
    strengths.push('خطوة ممتازة أنك بدأت التجربة العملية — كل محاولة تقرّبك من الطلاقة.');
  }

  if (wordCount === 0 && audioDurationSeconds > 0) {
    improvements.push('أنت الآن في الوضع الأوفلاين: اسمع تسجيلك الصوتي وقارنه بالإجابة النموذجية بالأسفل، أو أضف مفتاح Gemini المجاني في الإعدادات ليسمع الذكاء الاصطناعي صوتك ويقيّمه بدقة.');
  } else {
    if (wordCount < 20) {
      improvements.push('إجابتك قصيرة نسبياً — حاول التوسع في 3 نقاط مترابطة (الفكرة + السبب/الدليل + مثال من حياتك).');
    }
    if (!hasReasoning) {
      improvements.push('أضف تعليلاً واضحاً (لماذا اخترت هذا؟ أو مثال عملي) حتى لا تبدو الإجابة سطحية.');
    }
    if (coverageRatio < 0.55) {
      improvements.push('راجع «الهدف الخفي للجنة» والإجابة النموذجية بالأسفل لإضافة النقاط المحورية التي لم تُذكر.');
    }
    if (hasClicheOnly) {
      improvements.push('احذر من العبارات الإنشائية العامة القصيرة — اللجنة تكشف الكليشيهات فوراً.');
    }
  }

  return {
    id: `ev_off_${Date.now()}`,
    timestamp: new Date().toISOString(),
    questionId: question.id,
    axisId: question.axisId,
    axisLabel: question.axisLabel,
    questionText: question.question,
    studentTranscript: textAnswer || `تسجيل صوتي (${audioDurationSeconds} ثانية — تقييم أوفلاين)`,
    usedAudio: audioDurationSeconds > 0,
    mode: 'offline',
    overallScore: overall,
    verdict: scoreToVerdict(overall),
    subScores: { clarity, depth, language, authenticity, committeeFit },
    committeeReaction:
      overall >= 75
        ? 'بداية طيبة وإجابة واضحة، والآن قارن تفاصيلها بمعيار اللجنة لتصل إلى مستوى التميّز الكامل.'
        : 'محاولة مشجعة، وننصحك بتعميق الأسباب وربط الإجابة بشخصيتك وأهدافك من المنحة.',
    egyptianCoachFeedback: `عاش يا بطل على المحاولة! في الوضع الأوفلاين حللنا بنية إجابتك ومفاهيمها الأساسية. أهم سر في السؤال ده هو: ${question.coachInsight}`,
    strengths,
    improvements,
    upgradedAnswer: question.modelAnswer,
  };
}

export function evaluateQuranOffline(passage: QuranPassage, durationSeconds: number): QuranEvaluation {
  const reasonableDur = durationSeconds >= 12 ? 78 : 62;
  return {
    id: `qr_off_${Date.now()}`,
    timestamp: new Date().toISOString(),
    passageId: passage.id,
    surah: passage.surah,
    mode: 'offline',
    overallScore: reasonableDur,
    makharij: 7,
    ahkam: 7,
    mudud: 7,
    fluency: durationSeconds >= 12 ? 8 : 6,
    praisePoints: [
      `تم تسجيل تلاوتك لمدة ${durationSeconds} ثانية بنجاح — استمع الآن لتسجيلك وقارن كل حكم بقائمة الأحكام المستهدفة.`,
    ],
    mistakesFound: [
      'أنت في الوضع الأوفلاين: التقييم الصوتي التلقائي للتجويد والمخارج يتطلب تفعيل مفتاح Gemini المجاني في تبويب «الأب والإعدادات».',
    ],
    coachAdvice: `اسمع تسجيلك دلوقتي بهدوء وراجع مع ماما أو الشيخ النقاط دي بالذات: ${passage.tajweedTargets.slice(0, 3).join('، ')}.`,
    nextDrill: passage.committeeTip,
  };
}

function clamp10(n: unknown): number {
  const v = Number(n);
  if (Number.isNaN(v)) return 6;
  return Math.max(1, Math.min(10, Math.round(v)));
}
