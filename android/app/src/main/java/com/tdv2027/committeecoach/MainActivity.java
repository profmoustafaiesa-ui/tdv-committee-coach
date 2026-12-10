package com.tdv2027.committeecoach;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private static final int AUDIO_PERMISSION_REQUEST_CODE = 1001;

    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private String pendingSpeakText = null;
    private String pendingSpeakLang = "ar";
    private float pendingSpeakRate = 1.0f;

    private MediaRecorder mediaRecorder;
    private File recordingFile;
    private long recordingStartMs = 0L;
    private volatile boolean isRecording = false;

    private SpeechRecognizer speechRecognizer;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestMicPermissionIfNeeded();
        initNativeTts();

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings ws = webView.getSettings();
            ws.setMediaPlaybackRequiresUserGesture(false);
            ws.setJavaScriptEnabled(true);
            webView.addJavascriptInterface(new AndroidVoiceBridge(), "AndroidVoice");
        }
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void requestMicPermissionIfNeeded() {
        if (!hasMicPermission()) {
            ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.RECORD_AUDIO},
                AUDIO_PERMISSION_REQUEST_CODE
            );
        }
    }

    private void initNativeTts() {
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                tts.setAudioAttributes(attrs);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                        sendJsEvent("__onAndroidTtsEvent", "start", "");
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        sendJsEvent("__onAndroidTtsEvent", "done", "");
                    }

                    @Override
                    public void onError(String utteranceId) {
                        sendJsEvent("__onAndroidTtsEvent", "error", "تعذر تشغيل النطق الصوتي على الهاتف.");
                    }
                });

                if (pendingSpeakText != null) {
                    String txt = pendingSpeakText;
                    String lng = pendingSpeakLang;
                    float rt = pendingSpeakRate;
                    pendingSpeakText = null;
                    speakInternal(txt, lng, rt);
                }
            } else {
                ttsReady = false;
                sendJsEvent("__onAndroidTtsEvent", "error", "محرك النطق (Google TTS) غير مفعّل على الهاتف.");
            }
        });
    }

    private boolean selectBestLocale(String lang) {
        if (tts == null) return false;
        Locale[] candidates = "en".equalsIgnoreCase(lang)
                ? new Locale[]{Locale.US, Locale.UK, Locale.ENGLISH}
                : new Locale[]{
                    new Locale("ar", "EG"),
                    new Locale("ar", "SA"),
                    new Locale("ar"),
                };
        for (Locale loc : candidates) {
            int res = tts.isLanguageAvailable(loc);
            if (res >= TextToSpeech.LANG_AVAILABLE) {
                tts.setLanguage(loc);
                return true;
            }
        }
        // Fallback: try setting Arabic directly anyway (some OEM engines still speak)
        tts.setLanguage("en".equalsIgnoreCase(lang) ? Locale.US : new Locale("ar"));
        return true;
    }

    private void speakInternal(String text, String lang, float rate) {
        if (tts == null) {
            initNativeTts();
            pendingSpeakText = text;
            pendingSpeakLang = lang;
            pendingSpeakRate = rate;
            return;
        }
        if (!ttsReady) {
            pendingSpeakText = text;
            pendingSpeakLang = lang;
            pendingSpeakRate = rate;
            return;
        }
        selectBestLocale(lang);
        float safeRate = Math.max(0.65f, Math.min(1.45f, rate));
        tts.setSpeechRate(safeRate);
        tts.setPitch(1.0f);

        // Split long texts cleanly so Android TTS 4000-char limit is never hit
        String clean = text == null ? "" : text.trim();
        if (clean.isEmpty()) return;

        int maxLen = 1800;
        if (clean.length() <= maxLen) {
            tts.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "tdv_" + System.currentTimeMillis());
        } else {
            int start = 0;
            int idx = 0;
            while (start < clean.length()) {
                int end = Math.min(clean.length(), start + maxLen);
                String chunk = clean.substring(start, end);
                int mode = idx == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                tts.speak(chunk, mode, null, "tdv_" + System.currentTimeMillis() + "_" + idx);
                start = end;
                idx++;
            }
        }
    }

    private void sendJsEvent(String fnName, String arg1, String arg2) {
        mainHandler.post(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView == null) return;
            String js = "if(window." + fnName + "){window." + fnName + "("
                    + JSONObject.quote(arg1 == null ? "" : arg1) + ","
                    + JSONObject.quote(arg2 == null ? "" : arg2) + ");}";
            webView.evaluateJavascript(js, null);
        });
    }

    private void sendJsRecDone(String base64, int durationSec, String mimeType) {
        mainHandler.post(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView == null) return;
            String js = "if(window.__onAndroidRecDone){window.__onAndroidRecDone("
                    + JSONObject.quote(base64) + ","
                    + durationSec + ","
                    + JSONObject.quote(mimeType) + ");}";
            webView.evaluateJavascript(js, null);
        });
    }

    private class AndroidVoiceBridge {

        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public void speak(String text, String lang, float rate) {
            mainHandler.post(() -> speakInternal(text, lang, rate));
        }

        @JavascriptInterface
        public void stopSpeak() {
            mainHandler.post(() -> {
                if (tts != null) {
                    tts.stop();
                }
                sendJsEvent("__onAndroidTtsEvent", "stopped", "");
            });
        }

        @JavascriptInterface
        public void openTtsSettings() {
            mainHandler.post(() -> {
                try {
                    Intent intent = new Intent("com.android.settings.TTS_SETTINGS");
                    intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public boolean startRecording() {
            if (!hasMicPermission()) {
                requestMicPermissionIfNeeded();
                sendJsEvent("__onAndroidRecError", "يرجى السماح بإذن الميكروفون ثم اضغط زر التسجيل مرة أخرى.", "");
                return false;
            }
            try {
                stopRecordingInternal(true);
                recordingFile = new File(getCacheDir(), "tdv_rec_" + System.currentTimeMillis() + ".m4a");
                mediaRecorder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                        ? new MediaRecorder(MainActivity.this)
                        : new MediaRecorder();
                mediaRecorder.setAudioSource(MediaRecorder.AudioSource.MIC);
                mediaRecorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                mediaRecorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                mediaRecorder.setAudioSamplingRate(44100);
                mediaRecorder.setAudioEncodingBitRate(64000);
                mediaRecorder.setOutputFile(recordingFile.getAbsolutePath());
                mediaRecorder.prepare();
                mediaRecorder.start();
                recordingStartMs = System.currentTimeMillis();
                isRecording = true;
                return true;
            } catch (Exception e) {
                isRecording = false;
                sendJsEvent("__onAndroidRecError", "تعذر بدء التسجيل الصوتي: " + e.getMessage(), "");
                return false;
            }
        }

        @JavascriptInterface
        public float getRecordingAmplitude() {
            if (!isRecording || mediaRecorder == null) return 0f;
            try {
                int amp = mediaRecorder.getMaxAmplitude();
                return Math.min(1.0f, amp / 14000.0f);
            } catch (Exception e) {
                return 0f;
            }
        }

        @JavascriptInterface
        public void stopRecording() {
            new Thread(() -> {
                if (!isRecording) return;
                int elapsedSec = Math.max(1, (int) Math.round((System.currentTimeMillis() - recordingStartMs) / 1000.0));
                File target = recordingFile;
                stopRecordingInternal(false);
                if (target == null || !target.exists() || target.length() < 128) {
                    sendJsEvent("__onAndroidRecError", "لم يتم التقاط صوت واضح — حاول التحدث بصوت أعلى قليلاً.", "");
                    return;
                }
                try (FileInputStream fis = new FileInputStream(target);
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                    String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                    sendJsRecDone(b64, elapsedSec, "audio/mp4");
                } catch (Exception e) {
                    sendJsEvent("__onAndroidRecError", "تعذر قراءة الملف الصوتي المسجل.", "");
                } finally {
                    //noinspection ResultOfMethodCallIgnored
                    target.delete();
                }
            }).start();
        }

        @JavascriptInterface
        public void cancelRecording() {
            stopRecordingInternal(true);
        }

        @JavascriptInterface
        public void startStt(String lang) {
            if (!hasMicPermission()) {
                requestMicPermissionIfNeeded();
                sendJsEvent("__onAndroidSttError", "يرجى السماح بإذن الميكروفون ثم حاول مرة أخرى.", "");
                return;
            }
            mainHandler.post(() -> {
                try {
                    if (!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                        sendJsEvent("__onAndroidSttError", "التعرف الصوتي غير متوفر على الهاتف؛ استخدم زر التسجيل الصوتي المباشر.", "");
                        return;
                    }
                    stopSttInternal();
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                    speechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {}
                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {}

                        @Override
                        public void onError(int error) {
                            String msg = error == SpeechRecognizer.ERROR_NO_MATCH
                                    ? "لم يتم التعرف على كلام واضح — تحدث بوضوح قريباً من الميكروفون."
                                    : error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT
                                    ? "الإملاء الصوتي يحتاج اتصالاً بالإنترنت (أو استخدم زر التسجيل الصوتي المباشر)."
                                    : "توقف الإملاء الصوتي (رمز " + error + ").";
                            sendJsEvent("__onAndroidSttError", msg, "");
                        }

                        @Override
                        public void onResults(Bundle results) {
                            ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (list != null && !list.isEmpty()) {
                                sendJsEvent("__onAndroidSttResult", list.get(0), "final");
                            }
                        }

                        @Override
                        public void onPartialResults(Bundle partialResults) {
                            ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (list != null && !list.isEmpty()) {
                                sendJsEvent("__onAndroidSttResult", list.get(0), "partial");
                            }
                        }

                        @Override public void onEvent(int eventType, Bundle params) {}
                    });

                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang != null && !lang.isEmpty() ? lang : "ar-EG");
                    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    speechRecognizer.startListening(intent);
                } catch (Exception e) {
                    sendJsEvent("__onAndroidSttError", "تعذر تشغيل الإملاء الصوتي: " + e.getMessage(), "");
                }
            });
        }

        @JavascriptInterface
        public void stopStt() {
            mainHandler.post(MainActivity.this::stopSttInternal);
        }
    }

    private synchronized void stopRecordingInternal(boolean deleteFile) {
        isRecording = false;
        if (mediaRecorder != null) {
            try {
                mediaRecorder.stop();
            } catch (Exception ignored) {
            }
            try {
                mediaRecorder.reset();
                mediaRecorder.release();
            } catch (Exception ignored) {
            }
            mediaRecorder = null;
        }
        if (deleteFile && recordingFile != null && recordingFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            recordingFile.delete();
        }
    }

    private void stopSttInternal() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
                speechRecognizer.destroy();
            } catch (Exception ignored) {
            }
            speechRecognizer = null;
        }
    }

    @Override
    public void onDestroy() {
        stopRecordingInternal(true);
        stopSttInternal();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }
}
