import type { CommitteeChatTurn, ContentBundle, UserProgress } from '../types';
import { APP_VERSION, computeReadiness } from './storage';

export function buildAntigravitySyncReport(
  progress: UserProgress,
  bundle: ContentBundle,
  chatHistory: CommitteeChatTurn[]
): { markdownSummary: string; jsonPayload: string } {
  const { overall, axes } = computeReadiness(progress, bundle);
  const weakest = [...axes].sort((a, b) => a.score - b.score).slice(0, 3);

  const payload = {
    schema: 'tdv_antigravity_sync_v1',
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    contentVersion: bundle.contentVersion,
    overallReadiness: overall,
    streakDays: progress.streakDays,
    totalPracticeMinutes: progress.totalPracticeMinutes,
    masteredCount: progress.masteredQuestionIds.length,
    axes,
    weakestAxes: weakest,
    recentEvaluations: progress.evaluations.slice(0, 12).map((e) => ({
      date: e.timestamp,
      axis: e.axisLabel,
      question: e.questionText,
      studentTranscript: e.studentTranscript,
      score: e.overallScore,
      verdict: e.verdict,
      improvements: e.improvements,
    })),
    recentQuran: progress.quranEvaluations.slice(0, 6).map((q) => ({
      date: q.timestamp,
      surah: q.surah,
      score: q.overallScore,
      mistakes: q.mistakesFound,
    })),
    recentVisual: progress.visualSessions.slice(0, 8),
    recentChatTurns: chatHistory.slice(-10).map((c) => ({
      role: c.role,
      persona: c.persona,
      text: c.text,
      score: c.score,
    })),
  };

  const lines = [
    `# حزمة مزامنة أداء ابني مع Antigravity (تطبيق لجنة الوقف v${APP_VERSION})`,
    `التاريخ: ${new Date().toLocaleDateString('ar-EG')} | الجاهزية الكلية: ${overall}% | أيام الاستمرارية: ${progress.streakDays}`,
    ``,
    `## تفصيل المحاور الثمانية:`,
    ...axes.map((a) => `- ${a.label}: ${a.score}% (${a.attempts} محاولات)`),
    ``,
    `## أضعف 3 محاور تحتاج تدريب وتحديث OTA:`,
    ...weakest.map((w) => `- ${w.label}: ${w.score}%`),
    ``,
    `## آخر إجابات الابن وتقييماتها:`,
    ...(progress.evaluations.slice(0, 6).length > 0
      ? progress.evaluations.slice(0, 6).map(
          (e) =>
            `- [${e.axisLabel} — ${e.overallScore}%] السؤال: ${e.questionText.slice(0, 90)} | إجابة الابن: ${e.studentTranscript.slice(0, 140)} | ملاحظات التحسين: ${e.improvements.join(' ؛ ')}`
        )
      : ['- لا توجد تقييمات مقابلة مسجلة بعد.']),
    ``,
    `## آخر جلسات القرآن والتجويد:`,
    ...(progress.quranEvaluations.slice(0, 4).length > 0
      ? progress.quranEvaluations
          .slice(0, 4)
          .map((q) => `- [${q.surah} — ${q.overallScore}%] الملاحظات: ${q.mistakesFound.join(' ؛ ')}`)
      : ['- لا توجد تلاوات مسجلة بعد.']),
    ``,
    `> أرسل هذا التقرير لـ Antigravity في الدردشة واطلب: «حلّل أداء ابني وحدّث التطبيق تلقائياً عبر OTA بأسئلة مخصصة لنقاط ضعفه».`,
  ];

  return {
    markdownSummary: lines.join('\n'),
    jsonPayload: JSON.stringify(payload, null, 2),
  };
}

export async function pushSyncToPrivateGitHub(params: {
  token: string;
  repo: string;
  jsonPayload: string;
}): Promise<string> {
  const { token, repo, jsonPayload } = params;
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  const path = 'student-sync/latest_progress.json';
  const apiUrl = `https://api.github.com/repos/${cleanRepo}/contents/${path}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let existingSha: string | undefined;
  const checkRes = await fetch(apiUrl, { headers });
  if (checkRes.ok) {
    const existing = await checkRes.json();
    existingSha = existing.sha;
  }

  // UTF-8 safe base64 encoding
  const utf8Bytes = new TextEncoder().encode(jsonPayload);
  let bin = '';
  utf8Bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  const contentB64 = btoa(bin);

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: `sync: update student progress report (${new Date().toISOString().slice(0, 16)})`,
      content: contentB64,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!putRes.ok) {
    let errText = `HTTP ${putRes.status}`;
    try {
      const j = await putRes.json();
      errText = j.message || errText;
    } catch {
      // ignore
    }
    throw new Error(`فشل رفع المزامنة إلى GitHub: ${errText}`);
  }
  return `تمت مزامنة سجل الأداء بنجاح إلى المستودع (${cleanRepo})! يمكنك الآن الطلب من Antigravity تحليله وتحديث التطبيق.`;
}
