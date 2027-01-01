package in.anvilapp.app;

import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;

/**
 * Talking with Spotr on Android: the phone's speech recogniser (one utterance per start; the app
 * strings them together and decides when you've finished) and its text-to-speech voice.
 *
 * Events: "partial" {text}, "final" {texts, confidences}, "level" {value 0..1}, "speech"
 * {state: "start"|"end"}, "error" {code}, "end" {}, and for the voice "tts" {state:
 * "start"|"word"|"done", id, start, end}.
 */
@CapacitorPlugin(name = "AnvilVoice", permissions = { @Permission(alias = "mic", strings = { "android.permission.RECORD_AUDIO" }) })
public class AnvilVoicePlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer rec;
    private int session = 0;
    private long lastLevel = 0;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String voiceName = "";
    private float pitch = 1f;
    private float rate = 1.05f;

    @Override
    public void load() {
        try {
            tts = new TextToSpeech(getContext(), status -> {
                if (status != TextToSpeech.SUCCESS) return;
                ttsReady = true;
                setUpVoice();
            });
        } catch (RuntimeException ignored) {}
    }

    // ---------- permission ----------

    private String permission() {
        PermissionState s = getPermissionState("mic");
        if (s == PermissionState.GRANTED) return "granted";
        if (s == PermissionState.DENIED) return "denied";
        return "prompt";
    }

    private JSObject state() {
        JSObject r = new JSObject();
        boolean available = false;
        try {
            available = SpeechRecognizer.isRecognitionAvailable(getContext());
        } catch (RuntimeException ignored) {}
        r.put("available", available);
        r.put("permission", permission());
        r.put("voice", ttsReady);
        return r;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void requestMic(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) {
            call.resolve(state());
            return;
        }
        requestPermissionForAlias("mic", call, "micAnswered");
    }

    @PermissionCallback
    private void micAnswered(PluginCall call) {
        call.resolve(state());
    }

    /** ANVIL's page in the phone's settings, for a microphone that was turned down for good. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Couldn't open settings");
        }
    }

    // ---------- listening ----------

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            call.reject("denied", "denied");
            return;
        }
        final String lang = call.getString("lang", "en-IN");
        final String tag = call.getString("tag", "");
        final JSArray bias = call.getArray("bias", new JSArray());
        final int id = ++session;
        main.post(() -> {
            try {
                destroyRecognizer();
                if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                    call.reject("unavailable", "unavailable");
                    return;
                }
                rec = SpeechRecognizer.createSpeechRecognizer(getContext());
                rec.setRecognitionListener(new Listener(id, tag));
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                // let a thinking pause pass before the recogniser closes the utterance
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
                i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L);
                if (Build.VERSION.SDK_INT >= 33 && bias.length() > 0) {
                    ArrayList<String> words = new ArrayList<>();
                    for (int k = 0; k < bias.length() && k < 100; k++) words.add(bias.getString(k));
                    i.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, words);
                }
                rec.startListening(i);
                call.resolve();
            } catch (Exception e) {
                call.reject("error", e.getMessage());
            }
        });
    }

    /** Finish the utterance and deliver what was heard. */
    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            try {
                if (rec != null) rec.stopListening();
            } catch (RuntimeException ignored) {}
            call.resolve();
        });
    }

    /** Stop listening and throw it away. */
    @PluginMethod
    public void cancel(PluginCall call) {
        session++;
        main.post(() -> {
            destroyRecognizer();
            call.resolve();
        });
    }

    private void destroyRecognizer() {
        if (rec == null) return;
        try {
            rec.cancel();
        } catch (RuntimeException ignored) {}
        try {
            rec.destroy();
        } catch (RuntimeException ignored) {}
        rec = null;
    }

    private static String errorCode(int e) {
        switch (e) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "nothing";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "denied";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                return "network";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "busy";
            case SpeechRecognizer.ERROR_CLIENT:
                return "client";
            default:
                return "other";
        }
    }

    private class Listener implements RecognitionListener {

        private final int id;
        private final String tag;

        Listener(int id, String tag) {
            this.id = id;
            this.tag = tag;
        }

        /** Every event names the utterance it belongs to, so a late one from an old utterance is ignored. */
        private void send(String event, JSObject o) {
            o.put("tag", tag);
            notifyListeners(event, o);
        }

        private boolean live() {
            return id == session;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {
            if (!live()) return;
            JSObject o = new JSObject();
            o.put("state", "start");
            send("speech", o);
        }

        @Override
        public void onRmsChanged(float rmsdB) {
            if (!live()) return;
            long now = System.currentTimeMillis();
            if (now - lastLevel < 60) return;
            lastLevel = now;
            // roughly -2 dB (room) to 10 dB (clear speech)
            double v = Math.max(0, Math.min(1, (rmsdB + 2) / 12.0));
            JSObject o = new JSObject();
            o.put("value", v);
            send("level", o);
        }

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {
            if (!live()) return;
            JSObject o = new JSObject();
            o.put("state", "end");
            send("speech", o);
        }

        @Override
        public void onError(int error) {
            if (!live()) return;
            JSObject o = new JSObject();
            o.put("code", errorCode(error));
            send("error", o);
            send("end", new JSObject());
        }

        @Override
        public void onResults(Bundle results) {
            if (!live()) return;
            ArrayList<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            float[] conf = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
            JSArray t = new JSArray();
            JSArray c = new JSArray();
            if (texts != null) {
                for (int k = 0; k < texts.size(); k++) {
                    t.put(texts.get(k));
                    c.put(Double.valueOf(conf != null && k < conf.length ? conf[k] : -1.0));
                }
            }
            JSObject o = new JSObject();
            o.put("texts", t);
            o.put("confidences", c);
            send("final", o);
            send("end", new JSObject());
        }

        @Override
        public void onPartialResults(Bundle partial) {
            if (!live()) return;
            ArrayList<String> texts = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty()) return;
            JSObject o = new JSObject();
            o.put("text", texts.get(0));
            send("partial", o);
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }

    // ---------- speaking ----------

    /** The clearest English voice on the phone, Indian English first, installed ones before ones that need the internet. */
    private void setUpVoice() {
        try {
            Locale india = Locale.forLanguageTag("en-IN");
            tts.setLanguage(tts.isLanguageAvailable(india) >= TextToSpeech.LANG_AVAILABLE ? india : Locale.US);
            Set<Voice> voices = tts.getVoices();
            Voice best = null;
            int bestScore = Integer.MIN_VALUE;
            if (voices != null) {
                for (Voice v : voices) {
                    Locale l = v.getLocale();
                    if (l == null || !"en".equals(l.getLanguage())) continue;
                    Set<String> f = v.getFeatures();
                    if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    int score = v.getQuality();
                    if ("IN".equals(l.getCountry())) score += 1000;
                    if (!v.isNetworkConnectionRequired()) score += 50;
                    if (score > bestScore) {
                        bestScore = score;
                        best = v;
                    }
                }
            }
            if (best != null && tts.setVoice(best) == TextToSpeech.SUCCESS) voiceName = best.getName();
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                    ttsEvent("start", utteranceId, -1, -1);
                }

                @Override
                public void onDone(String utteranceId) {
                    ttsEvent("done", utteranceId, -1, -1);
                }

                @Override
                @Deprecated
                public void onError(String utteranceId) {
                    ttsEvent("done", utteranceId, -1, -1);
                }

                @Override
                public void onError(String utteranceId, int errorCode) {
                    ttsEvent("done", utteranceId, -1, -1);
                }

                @Override
                public void onStop(String utteranceId, boolean interrupted) {
                    ttsEvent("done", utteranceId, -1, -1);
                }

                @Override
                public void onRangeStart(String utteranceId, int start, int end, int frame) {
                    ttsEvent("word", utteranceId, start, end);
                }
            });
        } catch (RuntimeException ignored) {}
    }

    private void ttsEvent(String state, String id, int start, int end) {
        JSObject o = new JSObject();
        o.put("state", state);
        o.put("id", id);
        o.put("start", start);
        o.put("end", end);
        notifyListeners("tts", o);
    }

    /** The phone's English voices: name, language, whether it works offline, and its quality. */
    @PluginMethod
    public void voices(PluginCall call) {
        JSArray list = new JSArray();
        try {
            Set<Voice> all = ttsReady && tts != null ? tts.getVoices() : null;
            if (all != null) {
                for (Voice v : all) {
                    Locale l = v.getLocale();
                    if (l == null || !"en".equals(l.getLanguage())) continue;
                    Set<String> f = v.getFeatures();
                    boolean installed = f == null || !f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                    JSObject o = new JSObject();
                    o.put("name", v.getName());
                    o.put("lang", l.toLanguageTag());
                    o.put("local", installed && !v.isNetworkConnectionRequired());
                    o.put("quality", v.getQuality());
                    list.put(o);
                }
            }
        } catch (RuntimeException ignored) {}
        JSObject r = new JSObject();
        r.put("voices", list);
        r.put("ready", ttsReady);
        call.resolve(r);
    }

    /** The phone's text-to-speech settings, to download more voices. */
    @PluginMethod
    public void openVoiceSettings(PluginCall call) {
        try {
            Intent i = new Intent("com.android.settings.TTS_SETTINGS");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Couldn't open settings");
        }
    }

    /** Use this voice, pitch and speed from now on (only what changed is applied). */
    private void tune(String name, float p, float r) {
        if (name != null && !name.isEmpty() && !name.equals(voiceName)) {
            try {
                Set<Voice> all = tts.getVoices();
                if (all != null) {
                    for (Voice v : all) {
                        if (name.equals(v.getName())) {
                            if (tts.setVoice(v) == TextToSpeech.SUCCESS) voiceName = name;
                            break;
                        }
                    }
                }
            } catch (RuntimeException ignored) {}
        }
        if (p != pitch) {
            tts.setPitch(p);
            pitch = p;
        }
        if (r != rate) {
            tts.setSpeechRate(r);
            rate = r;
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String id = call.getString("id", "u" + System.currentTimeMillis());
        if (!ttsReady || tts == null || text == null || text.isEmpty()) {
            call.reject("voice", "voice");
            return;
        }
        Double wantPitch = call.getDouble("pitch", 1.0);
        Double wantRate = call.getDouble("rate", 1.05);
        tune(call.getString("voice", ""), clampF(wantPitch == null ? 1.0 : wantPitch, 0.5, 2.0), clampF(wantRate == null ? 1.05 : wantRate, 0.5, 2.0));
        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f);
        int r = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id);
        if (r == TextToSpeech.SUCCESS) call.resolve();
        else call.reject("voice", "voice");
    }

    private static float clampF(double v, double lo, double hi) {
        return (float) Math.max(lo, Math.min(hi, v));
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        try {
            if (tts != null) tts.stop();
        } catch (RuntimeException ignored) {}
        call.resolve();
    }

    // ---------- lifecycle: never hold the mic or keep talking in the background ----------

    @Override
    protected void handleOnPause() {
        session++;
        main.post(this::destroyRecognizer);
        try {
            if (tts != null) tts.stop();
        } catch (RuntimeException ignored) {}
    }

    @Override
    protected void handleOnDestroy() {
        session++;
        main.post(this::destroyRecognizer);
        try {
            if (tts != null) tts.shutdown();
        } catch (RuntimeException ignored) {}
        tts = null;
        ttsReady = false;
    }
}
