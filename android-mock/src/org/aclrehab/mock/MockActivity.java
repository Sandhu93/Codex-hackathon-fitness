package org.aclrehab.mock;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.text.InputType;
import android.util.LruCache;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

public final class MockActivity extends Activity {
    private static final int INK = Color.rgb(20, 22, 58);
    private static final int PULSE = Color.rgb(75, 59, 255);
    private static final int MIST = Color.rgb(243, 244, 249);
    private static final int DIM = Color.rgb(94, 97, 128);
    private static final int WHITE = Color.WHITE;
    private static final int SQUEEZE_CUE_MS = 350;
    private static final int LIFT_GUIDE_MS = 3_800;
    private static final int TOTAL = 10;
    private static final int HEART_SAMPLE_LIMIT = 1_200;
    private static final String CLIP_CONTROL = "Toggle simulated finger clip";
    private static final int SAVE_REPORT = 201;
    private static final int[] PAIN_COLUMNS = { 49, 107, 165, 223, 281, 339 };

    private enum Timing {
        DEMO(1_000, 2_000, 1_000, 3_000, 5_000),
        PLAN(2_000, 12_000, 2_000, 50_000, 60_000);

        final int rampUpMs;
        final int holdMs;
        final int rampDownMs;
        final int restMs;
        final int restingHeartMs;

        Timing(int rampUpMs, int holdMs, int rampDownMs, int restMs, int restingHeartMs) {
            this.rampUpMs = rampUpMs;
            this.holdMs = holdMs;
            this.rampDownMs = rampDownMs;
            this.restMs = restMs;
            this.restingHeartMs = restingHeartMs;
        }

        int squeezeMs() {
            return rampUpMs + holdMs + rampDownMs;
        }
    }

    private final Handler clock = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Integer> history = new ArrayDeque<>();
    private final LruCache<Integer, Bitmap> art = new LruCache<Integer, Bitmap>(14 * 1024 * 1024) {
        @Override protected int sizeOf(Integer key, Bitmap bitmap) {
            return bitmap.getAllocationByteCount();
        }
    };

    private int page = 1;
    private int level = 4;
    private int restartCeiling = 8;
    private int completed = 0;
    private int painBefore = -1;
    private int painAfter = -1;
    private int painStop = -1;
    private int swelling = -1;
    private DemoSession session;
    private String reportSnapshot;
    private boolean stopped;
    private boolean padRefitted = false;
    private long due = 0;
    private long nextSqueezeAt;
    private Timing selectedTiming = Timing.DEMO;
    private Timing sessionTiming = Timing.DEMO;
    private boolean clipOn = true;
    private long restingSince = -1;
    private long lastHeartSecond = -1;
    private int heartBefore = -1;
    private int heartAfter = -1;
    private final ArrayList<Integer> heartSamples = new ArrayList<>();
    private final ArrayList<Integer> squeezeLevels = new ArrayList<>();
    private MockCanvas panel;
    private SensorManager sensors;
    private Sensor gravity;
    private Vibrator vibrator;
    private boolean foreground;
    private boolean readingMotion;
    private boolean phoneMotionSeen;
    private boolean liftPreview;
    private long liftGuideStarted;
    private double phoneTilt = Double.NaN;
    private int phoneLifts;
    private final PhoneLiftCounter liftCounter = new PhoneLiftCounter();

    private final SensorEventListener motionListener = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent event) {
            if (!readingMotion) return;
            phoneMotionSeen = true;
            phoneTilt = PhoneLiftCounter.tiltDegrees(event.values[0], event.values[1], event.values[2]);
            if (liftCounter.update(phoneTilt, event.timestamp)) phoneLifts++;
            panel.postInvalidateOnAnimation();
        }

        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!foreground || !isHeartScreen()) return;
            long now = SystemClock.elapsedRealtime();
            if ((page == 11 || page == 12) && now >= due) {
                if (page == 11) {
                    if (session != null) session.finishSqueeze(level, true);
                    completed++;
                    squeezeLevels.add(level);
                    if (completed >= TOTAL) show(13, false);
                    else show(12, false);
                } else show(11, false);
                return;
            }
            if (now / 1000 != lastHeartSecond) {
                lastHeartSecond = now / 1000;
                addHeartSample(simulatedBpm(now));
            }
            if (restingSince >= 0 && now - restingSince >= sessionTiming.restingHeartMs) {
                if (page == 8) heartBefore = simulatedBpm(now);
                else if (page == 14) heartAfter = simulatedBpm(now);
                restingSince = -1;
            }
            panel.refreshClipDescription();
            panel.invalidate();
            boolean animatingGuide = page == 13 && liftPreview && now - liftGuideStarted < LIFT_GUIDE_MS;
            clock.postDelayed(this, animatingGuide ? 32 : page == 11 || page == 12 ? 80 : 250);
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        sensors = getSystemService(SensorManager.class);
        gravity = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_GRAVITY);
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager manager = getSystemService(VibratorManager.class);
            vibrator = manager == null ? null : manager.getDefaultVibrator();
        } else {
            vibrator = getSystemService(Vibrator.class);
        }
        immersive();
        if (state != null) {
            page = state.getInt("page", 1);
            if (page == 11 || page == 12) page = 18;
            level = state.getInt("level", 4);
            completed = state.getInt("completed", 0);
            painBefore = state.getInt("painBefore", -1);
            painAfter = state.getInt("painAfter", -1);
            painStop = state.getInt("painStop", -1);
            swelling = state.getInt("swelling", -1);
            stopped = state.getBoolean("sessionStopped");
            session = DemoSession.restore(state.getString("demoSession"), state.getLong("demoStartElapsed"));
            reportSnapshot = state.getString("demoReportSnapshot");
            phoneLifts = state.getInt("phoneLifts", 0);
            phoneMotionSeen = state.getBoolean("phoneMotionSeen");
            liftPreview = state.getBoolean("liftPreview", true);
            clipOn = state.getBoolean("clipOn", true);
            nextSqueezeAt = state.getLong("nextSqueezeAt", 0);
            selectedTiming = state.getBoolean("selectedPlanTiming") ? Timing.PLAN : Timing.DEMO;
            sessionTiming = state.getBoolean("sessionPlanTiming") ? Timing.PLAN : Timing.DEMO;
            heartBefore = state.getInt("heartBefore", -1);
            heartAfter = state.getInt("heartAfter", -1);
            ArrayList<Integer> savedHeart = state.getIntegerArrayList("heartSamples");
            if (savedHeart != null) heartSamples.addAll(savedHeart);
            ArrayList<Integer> savedLevels = state.getIntegerArrayList("squeezeLevels");
            if (savedLevels != null) squeezeLevels.addAll(savedLevels);
        }
        show(page, false);
    }

    @Override public void onSaveInstanceState(Bundle state) {
        state.putInt("page", page);
        state.putInt("level", level);
        state.putInt("completed", completed);
        state.putInt("painBefore", painBefore);
        state.putInt("painAfter", painAfter);
        state.putInt("painStop", painStop);
        state.putInt("swelling", swelling);
        state.putBoolean("sessionStopped", stopped);
        if (session != null) {
            state.putString("demoSession", session.state());
            state.putLong("demoStartElapsed", session.startElapsed());
        }
        state.putString("demoReportSnapshot", reportSnapshot);
        state.putInt("phoneLifts", phoneLifts);
        state.putBoolean("phoneMotionSeen", phoneMotionSeen);
        state.putBoolean("liftPreview", liftPreview);
        state.putBoolean("clipOn", clipOn);
        state.putLong("nextSqueezeAt", nextSqueezeAt);
        state.putBoolean("selectedPlanTiming", selectedTiming == Timing.PLAN);
        state.putBoolean("sessionPlanTiming", sessionTiming == Timing.PLAN);
        state.putInt("heartBefore", heartBefore);
        state.putInt("heartAfter", heartAfter);
        state.putIntegerArrayList("heartSamples", new ArrayList<>(heartSamples));
        state.putIntegerArrayList("squeezeLevels", new ArrayList<>(squeezeLevels));
        super.onSaveInstanceState(state);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
        else if (page == 11 && vibrator != null) vibrator.cancel();
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        updateMotionTracking();
        beginRestingRead();
        if (isHeartScreen()) clock.post(tick);
    }

    @Override protected void onPause() {
        foreground = false;
        restingSince = -1;
        updateMotionTracking();
        clock.removeCallbacks(tick);
        if (page == 11 || page == 12) pauseSession("app_background");
        super.onPause();
    }

    @Override public void onBackPressed() {
        if (page == 11 || page == 12) { pauseSession("back_navigation"); return; }
        if (!history.isEmpty()) {
            int next = history.pop();
            if (next == 11 || next == 12) next = 18;
            show(next, false);
        } else if (page != 1) show(1, false);
        else super.onBackPressed();
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );
    }

    private Bitmap asset(int number) {
        Bitmap bitmap = art.get(number);
        if (bitmap != null) return bitmap;
        try (InputStream stream = getAssets().open(String.format(java.util.Locale.ROOT, "screens/%02d.png", number))) {
            bitmap = BitmapFactory.decodeStream(stream);
            if (bitmap == null) throw new IOException("Image could not be decoded");
            art.put(number, bitmap);
            return bitmap;
        } catch (IOException failure) {
            throw new IllegalStateException("Missing bundled mock screen " + number, failure);
        }
    }

    private void show(int next, boolean remember) {
        clock.removeCallbacks(tick);
        long now = SystemClock.elapsedRealtime();
        if (page == 11 && session != null) session.finishSqueeze(level, false);
        if (next == 20 && page != 20) {
            stopped = true;
            recordEvent("knee_pain", null);
        }
        if (next == 13 && page == 12) recordEvent("skipped_to_lifts", null);
        if (page == 11 && next != 12) nextSqueezeAt = Math.min(now, due) + sessionTiming.restMs;
        if (page == 11 && vibrator != null) vibrator.cancel();
        if (remember && page != next && page != 11 && page != 12) history.push(page);
        if (next == 13 && page != 13) {
            liftPreview = !phoneMotionSeen;
            liftGuideStarted = now;
        }
        page = next;
        if (page == 11) {
            due = now + sessionTiming.squeezeMs();
            nextSqueezeAt = due + sessionTiming.restMs;
            if (session != null) session.startSqueeze(level);
        } else if (page == 12) due = nextSqueezeAt;
        else due = 0;
        if ((page == 15 || page == 17) && session != null && reportSnapshot == null) {
            String status = completed == TOTAL ? "completed" : stopped ? "stopped" : "ended_early";
            reportSnapshot = session.export(status, painBefore, painAfter, painStop, swelling,
                phoneMotionSeen ? phoneLifts : -1, heartBefore, heartAfter);
        }
        beginRestingRead();
        panel = new MockCanvas(asset(next), actions(next));
        panel.setKeepScreenOn(isHeartScreen());
        setContentView(panel);
        updateMotionTracking();
        if (page == 11 && foreground && vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(VibrationEffect.createOneShot(SQUEEZE_CUE_MS, VibrationEffect.DEFAULT_AMPLITUDE));
        }
        if (foreground && isHeartScreen()) clock.post(tick);
    }

    private boolean isHeartScreen() {
        return page == 8 || (page >= 11 && page <= 14);
    }

    private void beginRestingRead() {
        boolean needsReading = (page == 8 && heartBefore < 0) || (page == 14 && heartAfter < 0);
        restingSince = foreground && clipOn && needsReading ? SystemClock.elapsedRealtime() : -1;
    }

    private int simulatedBpm(long now) {
        if (!clipOn) return -1;
        if (page == 8) return 72;
        if (page == 14) return 76;
        int base = page == 11 ? 84 : page == 12 ? 78 : 92;
        return base + (int) ((now / 1000) % 5) - 2;
    }

    private void addHeartSample(int bpm) {
        if (heartSamples.size() == HEART_SAMPLE_LIMIT) heartSamples.remove(0);
        heartSamples.add(bpm);
        if (session != null && reportSnapshot == null) session.recordHeart(bpm);
    }

    private void toggleClip() {
        clipOn = !clipOn;
        recordEvent(clipOn ? "clip_on" : "clip_off", null);
        beginRestingRead();
        if (!clipOn && isHeartScreen()) addHeartSample(-1);
        panel.refreshClipDescription();
        panel.invalidate();
    }

    private static int secondsLeft(long remainingMs) {
        return (int) ((Math.max(0, remainingMs) + 999) / 1000);
    }

    private void updateMotionTracking() {
        if (foreground && page == 13 && !liftPreview && gravity != null) {
            if (!readingMotion) {
                readingMotion = sensors.registerListener(motionListener, gravity, SensorManager.SENSOR_DELAY_UI);
            }
        } else if (readingMotion) {
            readingMotion = false;
            sensors.unregisterListener(motionListener);
            liftCounter.reset();
            phoneTilt = Double.NaN;
        }
    }

    private void recordEvent(String kind, String channel) {
        if (session != null && reportSnapshot == null) session.event(kind, channel);
    }

    private void pauseSession(String kind) {
        stopped = true;
        recordEvent(kind, null);
        restartCeiling = level;
        show(18, false);
    }

    private void restart() {
        requestSqueeze(true);
    }

    private void requestSqueeze(boolean restartAtOne) {
        int waitSeconds = secondsLeft(nextSqueezeAt - SystemClock.elapsedRealtime());
        if (waitSeconds > 0) {
            message("Rest for " + waitSeconds + " more seconds before restarting");
            return;
        }
        if (restartAtOne) {
            level = 1;
            recordEvent("resumed", null);
        }
        show(11, false);
    }

    private void startSession() {
        sessionTiming = selectedTiming;
        session = new DemoSession(sessionTiming == Timing.DEMO ? "demo" : "plan", TOTAL, sessionTiming.rampUpMs,
            sessionTiming.holdMs, sessionTiming.rampDownMs, sessionTiming.restMs);
        reportSnapshot = null;
        stopped = false;
        level = 4;
        restartCeiling = 8;
        completed = 0;
        painBefore = -1;
        painAfter = -1;
        painStop = -1;
        phoneLifts = 0;
        phoneMotionSeen = false;
        lastHeartSecond = -1;
        heartBefore = -1;
        heartAfter = -1;
        heartSamples.clear();
        squeezeLevels.clear();
        swelling = -1;
        show(7, true);
    }

    private void message(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private void physio() {
        EditText field = new EditText(this);
        field.setHint("Demo PIN: 1234");
        field.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Physio setup")
            .setView(field)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Open", null)
            .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(button -> {
            if ("1234".equals(field.getText().toString())) {
                dialog.dismiss();
                show(24, true);
            } else field.setError("Use the demo PIN 1234");
        }));
        dialog.show();
    }

    private void saveReport() {
        if (reportSnapshot == null) {
            message("Run a new demo session to create a report file");
            return;
        }
        Intent chooser = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        chooser.addCategory(Intent.CATEGORY_OPENABLE);
        chooser.setType("application/json");
        chooser.putExtra(Intent.EXTRA_TITLE, "acl-" + DemoSession.PATIENT + "-demo.json");
        startActivityForResult(chooser, SAVE_REPORT);
    }

    @Override protected void onActivityResult(int request, int result, Intent selection) {
        super.onActivityResult(request, result, selection);
        if (request != SAVE_REPORT || result != RESULT_OK || selection == null || selection.getData() == null) return;
        String snapshot = reportSnapshot;
        if (snapshot == null) {
            message("The demo session is unavailable. Run it again to export.");
            return;
        }
        new Thread(() -> {
            try (OutputStream stream = getContentResolver().openOutputStream(selection.getData())) {
                if (stream == null) throw new IOException("No output stream");
                stream.write(snapshot.getBytes(StandardCharsets.UTF_8));
                runOnUiThread(() -> message("Report saved. Open it in the local dashboard."));
            } catch (IOException | SecurityException failure) {
                runOnUiThread(() -> message("Report could not be saved. Try a different folder."));
            }
        }, "demo-report-export").start();
    }

    private List<Target> actions(int screen) {
        List<Target> all = new ArrayList<>();
        switch (screen) {
            case 1: go(all, "Connect simulated unit", 24, 690, 342, 72, 2); break;
            case 2: go(all, "See my plan", 24, 708, 342, 72, 3); break;
            case 3: go(all, "Continue to safety check", 24, 708, 342, 72, 4); break;
            case 4:
                go(all, "None of these apply", 24, 647, 342, 69, 6);
                go(all, "Yes, or I am not sure", 24, 724, 342, 67, 5);
                break;
            case 5: go(all, "Close", 24, 706, 342, 72, 4); break;
            case 6:
                hit(all, "Start session", 24, 682, 342, 72, this::startSession);
                hit(all, selectedTiming == Timing.DEMO ? "Fast demo timing. Switch to full plan timing"
                    : "Full plan timing. Switch to fast demo timing", 43, 318, 304, 64, () -> {
                    selectedTiming = selectedTiming == Timing.DEMO ? Timing.PLAN : Timing.DEMO;
                    show(6, false);
                });
                go(all, "Unit status", 288, 36, 94, 50, 23);
                go(all, "Progress", 129, 762, 133, 73, 21);
                hit(all, "Physio setup", 252, 762, 131, 73, this::physio);
                break;
            case 7:
                go(all, "Exit", 310, 40, 76, 52, 6);
                clipTarget(all, 24, 595, 342, 66);
                go(all, "Next", 24, 705, 342, 76, 8);
                break;
            case 8:
                clipTarget(all, 24, 164, 342, 104);
                painTargets(all, 360, 60, false);
                hit(all, "No swelling", 24, 574, 166, 62, () -> { swelling = 0; panel.invalidate(); });
                hit(all, "Yes, new swelling", 195, 574, 171, 62, () -> { swelling = 1; panel.invalidate(); });
                hit(all, "Next", 24, 705, 342, 70, () -> {
                    if (swelling == 1) show(5, true);
                    else if (painBefore < 0) message("Choose your pain level first");
                    else if (swelling < 0) message("Answer the swelling question first");
                    else show(9, true);
                });
                go(all, "Exit", 328, 28, 62, 55, 6);
                break;
            case 9:
                go(all, "Set my strength", 24, 705, 342, 72, 10);
                go(all, "Exit", 328, 25, 62, 55, 6);
                break;
            case 10:
                hit(all, "Lower strength level", 24, 616, 70, 79, () -> changeLevel(-1));
                hit(all, "Raise strength level", 299, 616, 67, 79, () -> changeLevel(1));
                hit(all, "Start squeezing", 24, 706, 342, 73, () -> requestSqueeze(false));
                go(all, "Exit", 328, 35, 62, 55, 6);
                break;
            case 11:
                clipTarget(all, 203, 42, 171, 39);
                hit(all, "Lower strength level", 23, 607, 72, 69, () -> changeLevel(-1));
                hit(all, "Raise strength level", 299, 607, 67, 69, () -> changeLevel(1));
                hit(all, "Stop both channels", 24, 687, 342, 83, () -> pauseSession("patient_stop"));
                go(all, "My knee hurts", 24, 774, 342, 60, 20);
                break;
            case 12:
                clipTarget(all, 203, 42, 171, 39);
                hit(all, "Pause", 24, 692, 342, 76, () -> pauseSession("patient_stop"));
                go(all, "My knee hurts", 20, 770, 177, 61, 20);
                go(all, "Go to leg lifts", 198, 770, 168, 61, 13);
                break;
            case 13:
                clipTarget(all, 24, 609, 342, 62);
                if (liftPreview) {
                    hit(all, "Replay leg raise guide", 84, 537, 222, 53, this::replayLiftGuide);
                    hit(all, "Start tilt demo", 24, 681, 342, 72, () -> {
                        liftPreview = false;
                        recordEvent("tilt_demo_started", null);
                        show(13, false);
                    });
                } else {
                    hit(all, "Watch leg raise guide again", 273, 151, 95, 46, () -> {
                        liftPreview = true;
                        liftGuideStarted = SystemClock.elapsedRealtime();
                        show(13, false);
                    });
                    go(all, "Finish lifts", 24, 681, 342, 72, 14);
                }
                go(all, "My knee hurts", 24, 752, 342, 63, 20);
                go(all, "Exit", 328, 24, 62, 55, 6);
                break;
            case 14:
                clipTarget(all, 24, 114, 342, 104);
                painTargets(all, 310, 60, true);
                hit(all, "Finish session", 24, 705, 342, 72, () -> {
                    if (painAfter < 0) message("Choose your pain level first");
                    else show(15, true);
                });
                break;
            case 15:
                go(all, "See heart and pain details", 24, 632, 342, 64, 16);
                go(all, "Send to my physio", 24, 687, 342, 76, 17);
                go(all, "Done", 24, 761, 342, 62, 6);
                break;
            case 16:
                go(all, "Back", 20, 35, 73, 55, 15);
                go(all, "Send to my physio", 24, 707, 342, 78, 17);
                break;
            case 17:
                hit(all, "Save demo report file", 24, 684, 342, 77, this::saveReport);
                go(all, "Back to Today", 24, 761, 342, 66, 6);
                break;
            case 18:
                hit(all, "I need a short break, resume at level 1", 24, 205, 342, 100, this::restart);
                hit(all, "The pads feel wrong", 24, 315, 342, 101, () -> {
                    padRefitted = false;
                    recordEvent("pad_check", null);
                    show(19, true);
                });
                go(all, "My knee hurts", 24, 425, 342, 101, 20);
                go(all, "End squeezes here", 24, 706, 342, 78, 14);
                break;
            case 19:
                hit(all, "Simulate refitting channel B", 24, 504, 342, 75, this::refitPad);
                hit(all, "Refit or resume at level 1", 24, 695, 342, 73, () -> {
                    if (padRefitted) restart(); else refitPad();
                });
                go(all, "End session", 24, 769, 342, 58, 14);
                break;
            case 20:
                painTargets(all, 192, 60, true);
                go(all, "Send to my physio", 24, 683, 342, 78, 17);
                go(all, "Close", 24, 761, 342, 68, 6);
                break;
            case 21:
                go(all, "Weekly pull test", 24, 553, 342, 114, 22);
                go(all, "Today", 4, 762, 126, 68, 6);
                hit(all, "Physio setup", 251, 762, 132, 68, this::physio);
                break;
            case 22:
                go(all, "Progress", 18, 35, 88, 55, 21);
                hit(all, "Save mock pull test", 24, 706, 342, 78, () -> {
                    message("Sample pull-test screen saved");
                    show(21, false);
                });
                break;
            case 23:
                go(all, "Back", 15, 30, 88, 55, 6);
                clipTarget(all, 24, 426, 342, 66);
                go(all, "Show first-time setup", 24, 728, 342, 73, 1);
                break;
            case 24:
                go(all, "Scan plan", 268, 40, 112, 62, 26);
                go(all, "Move with it preview", 190, 141, 175, 64, 25);
                hit(all, "Save for this patient", 24, 704, 342, 76, () -> {
                    message("Sample physio settings saved");
                    show(6, false);
                });
                go(all, "Cancel", 24, 781, 342, 48, 6);
                break;
            case 25:
                hit(all, "Lower strength level", 24, 607, 74, 82, () -> changeLevel(-1));
                hit(all, "Raise strength level", 292, 607, 74, 82, () -> changeLevel(1));
                go(all, "Finish lifts", 24, 683, 342, 76, 14);
                hit(all, "Stop simulated pulse", 24, 761, 168, 67, () -> pauseSession("patient_stop"));
                go(all, "My knee hurts", 194, 761, 172, 67, 20);
                break;
            case 26:
                go(all, "Back", 16, 35, 88, 55, 24);
                go(all, "Use sample plan without scanning", 24, 706, 342, 78, 3);
                break;
            default: break;
        }
        return all;
    }

    private void painTargets(List<Target> all, int firstY, int deltaY, boolean after) {
        for (int value = 0; value <= 10; value++) {
            final int selected = value;
            int x = PAIN_COLUMNS[value % 6];
            int y = firstY + (value / 6) * deltaY;
            hit(all, "Pain " + value + " of 10", x - 25, y - 24, 50, 49, () -> {
                if (page == 20) painStop = selected;
                else if (after) painAfter = selected;
                else painBefore = selected;
                panel.invalidate();
            });
        }
    }

    private void changeLevel(int delta) {
        level = Math.max(1, Math.min(restartCeiling, level + delta));
        panel.invalidate();
    }

    private void replayLiftGuide() {
        liftGuideStarted = SystemClock.elapsedRealtime();
        clock.removeCallbacks(tick);
        clock.post(tick);
    }

    private static String bpmLabel(int bpm) {
        return bpm < 0 ? "Not available" : bpm + " bpm";
    }

    private void clipTarget(List<Target> all, int x, int y, int width, int height) {
        hit(all, CLIP_CONTROL, x, y, width, height, this::toggleClip);
    }

    private void refitPad() {
        padRefitted = true;
        recordEvent("pad_refitted", "B");
        panel.invalidate();
        message("Simulated contact restored. Both channels are still off.");
    }

    private void go(List<Target> all, String label, int x, int y, int width, int height, int destination) {
        hit(all, label, x, y, width, height, () -> show(destination, true));
    }

    private void hit(List<Target> all, String label, int x, int y, int width, int height, Runnable action) {
        all.add(new Target(label, x, y, width, height, action));
    }

    private static final class Target {
        final String label;
        final int x, y, width, height;
        final Runnable action;

        Target(String label, int x, int y, int width, int height, Runnable action) {
            this.label = label;
            this.x = x;
            this.y = y;
            this.width = width;
            this.height = height;
            this.action = action;
        }
    }

    private final class MockCanvas extends ViewGroup {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final LegIllustration leg = new LegIllustration();
        private final Bitmap bitmap;
        private final List<Target> targets;
        private final RectF viewport = new RectF();
        private final int background;
        private Button clipButton;
        private float scale;

        MockCanvas(Bitmap bitmap, List<Target> targets) {
            super(MockActivity.this);
            this.bitmap = bitmap;
            this.targets = targets;
            background = page == 11 ? PULSE : page == 26 ? INK : WHITE;
            setWillNotDraw(false);
            for (Target target : targets) {
                Button button = new Button(MockActivity.this);
                button.setBackgroundColor(Color.TRANSPARENT);
                button.setContentDescription(target.label);
                button.setOnClickListener(ignored -> target.action.run());
                addView(button);
                if (CLIP_CONTROL.equals(target.label)) clipButton = button;
            }
            refreshClipDescription();
        }

        void refreshClipDescription() {
            if (clipButton == null) return;
            String reading = isHeartScreen() && clipOn ? ", " + bpmLabel(simulatedBpm(SystemClock.elapsedRealtime())) : "";
            String description = "Simulated finger clip " + (clipOn ? "on" : "off, heart rate not available")
                + reading + ". Tap to " + (clipOn ? "remove" : "fit") + " the clip.";
            if (!description.equals(clipButton.getContentDescription())) {
                clipButton.setContentDescription(description);
            }
        }

        @Override protected void onMeasure(int widthSpec, int heightSpec) {
            int width = MeasureSpec.getSize(widthSpec);
            int height = MeasureSpec.getSize(heightSpec);
            int footer = artHasNotice() ? 0 : Math.round(22 * getResources().getDisplayMetrics().density);
            scale = Math.min(width / 390f, Math.max(1, height - footer) / 844f);
            float x = (width - scale * 390f) * .5f;
            float y = (height - footer - scale * 844f) * .5f;
            viewport.set(x, y, x + 390 * scale, y + 844 * scale);
            for (int i = 0; i < targets.size(); i++) {
                Target t = targets.get(i);
                getChildAt(i).measure(MeasureSpec.makeMeasureSpec(Math.round(t.width * scale), MeasureSpec.EXACTLY),
                    MeasureSpec.makeMeasureSpec(Math.round(t.height * scale), MeasureSpec.EXACTLY));
            }
            setMeasuredDimension(width, height);
        }

        @Override protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
            for (int i = 0; i < targets.size(); i++) {
                Target t = targets.get(i);
                View v = getChildAt(i);
                int x = Math.round(viewport.left + t.x * scale);
                int y = Math.round(viewport.top + t.y * scale);
                v.layout(x, y, x + v.getMeasuredWidth(), y + v.getMeasuredHeight());
            }
        }

        @Override protected void onDraw(Canvas canvas) {
            canvas.drawColor(background);
            canvas.drawBitmap(bitmap, null, viewport, paint);
            canvas.save();
            canvas.translate(viewport.left, viewport.top);
            canvas.scale(scale, scale);

            if (page == 3) {
                paint.setColor(INK);
                canvas.drawRect(220, 294, 350, 337, paint);
                write(canvas, Timing.PLAN.squeezeMs() / 1000 + " s with ramps", 285, 323, 20, WHITE);
            } else if (page == 6) {
                paint.setColor(INK);
                canvas.drawRect(39, 235, 355, 273, paint);
                write(canvas, "Then 10 leg lifts at your own pace", 195, 254, 15, WHITE);
                paint.setColor(Color.rgb(55, 53, 101));
                canvas.drawRoundRect(43, 318, 347, 382, 13, 13, paint);
                boolean fast = selectedTiming == Timing.DEMO;
                write(canvas, fast ? "Fast demo timing" : "Full plan timing", 195, 343, 17, WHITE);
                int squeeze = selectedTiming.squeezeMs() / 1000;
                int rest = selectedTiming.restMs / 1000;
                write(canvas, squeeze + " s squeeze · " + rest + " s rest · tap to switch", 195, 366, 14, WHITE);
            } else if (page == 7) {
                paint.setColor(WHITE);
                canvas.drawRect(23, 212, 368, 685, paint);
                paint.setColor(MIST);
                canvas.drawRoundRect(24, 211, 366, 474, 20, 20, paint);
                leg.drawFitting(canvas);
                paint.setColor(MIST);
                canvas.drawRoundRect(24, 484, 190, 535, 14, 14, paint);
                canvas.drawRoundRect(200, 484, 366, 535, 14, 14, paint);
                canvas.drawRoundRect(24, 543, 366, 587, 14, 14, paint);
                write(canvas, "Channel A pads", 107, 506, 15, INK);
                write(canvas, "Contact good", 107, 525, 13, DIM);
                write(canvas, "Channel B pads", 283, 506, 15, INK);
                write(canvas, "Contact good", 283, 525, 13, DIM);
                write(canvas, "Shin sensor · cable connected", 195, 570, 16, INK);
                drawClipCard(canvas, 595);
            } else if (page == 9) {
                paint.setColor(MIST);
                canvas.drawRoundRect(24, 258, 366, 548, 26, 26, paint);
                leg.drawSeatedKnee(canvas);
                paint.setColor(Color.rgb(224, 243, 237));
                canvas.drawRoundRect(24, 568, 366, 664, 20, 20, paint);
                write(canvas, "Illustrated knee position", 195, 605, 20, INK);
                write(canvas, "Sample angle for this demo", 195, 634, 15, DIM);
            } else if (page == 10) {
                paint.setColor(WHITE);
                canvas.drawRect(20, 95, 370, 166, paint);
                write(canvas, "Use + or − to choose a strength level.", 195, 123, 17, INK);
                write(canvas, "This screen previews the simulated levels.", 195, 147, 15, DIM);
                paint.setColor(WHITE);
                canvas.drawRect(126, 628, 266, 690, paint);
                write(canvas, "Level " + level, 196, 664, 31, INK);
                write(canvas, "Last level " + level, 196, 686, 13, DIM);
                paint.setColor(PULSE);
                canvas.drawRoundRect(24, 712, 365, 774, 19, 19, paint);
                write(canvas, "Start squeezing at level " + level, 194, 752, 18, WHITE);
            } else if (page == 11 || page == 12) {
                long now = SystemClock.elapsedRealtime();
                long remaining = Math.max(0, due - now);
                int color = page == 11 ? WHITE : INK;
                paint.setColor(background);
                canvas.drawRect(54, 219, 336, 424, paint);
                write(canvas, Integer.toString(secondsLeft(remaining)), 195, 398, 180, color);
                paint.setColor(background);
                canvas.drawRect(21, 44, 375, 80, paint);
                write(canvas, page == 11 ? "Squeeze " + (completed + 1) + " of " + TOTAL
                    : completed + " of " + TOTAL + " done", 99, 67, 15, color);
                write(canvas, clipOn ? bpmLabel(simulatedBpm(now)) + " · demo" : "Heart rate not available", 287, 67, 14, color);
                drawSqueezeProgress(canvas);
                drawPhaseTimeline(canvas, remaining, color);
                if (page == 11) {
                    paint.setColor(background);
                    canvas.drawRect(20, 422, 370, 459, paint);
                    long rampDown = sessionTiming.rampDownMs;
                    String stage = remaining > sessionTiming.holdMs + rampDown ? "Ramp up"
                        : remaining > rampDown ? "Hold" : "Ramp down";
                    write(canvas, stage + " · demo vibration cue", 195, 446, 18, WHITE);
                    paint.setColor(Color.rgb(101, 87, 255));
                    canvas.drawRect(95, 614, 295, 670, paint);
                    write(canvas, "Level " + level + " of " + restartCeiling, 195, 647, 19, WHITE);
                } else {
                    paint.setColor(MIST);
                    canvas.drawRoundRect(24, 610, 366, 678, 20, 20, paint);
                    write(canvas, "Next squeeze starts at level " + level, 195, 650, 17, INK);
                }
            } else if (page == 8) {
                drawRestingCard(canvas, 164, heartBefore);
                drawPain(canvas, 360, 60, painBefore);
                int off = Color.rgb(243, 244, 249);
                paint.setColor(swelling == 0 ? INK : off);
                canvas.drawRoundRect(24, 575, 190, 635, 13, 13, paint);
                write(canvas, "No", 107, 612, 17, swelling == 0 ? WHITE : INK);
                paint.setColor(swelling == 1 ? INK : off);
                canvas.drawRoundRect(200, 575, 366, 635, 13, 13, paint);
                write(canvas, "Yes", 283, 612, 17, swelling == 1 ? WHITE : INK);
            } else if (page == 13) {
                if (liftPreview) drawLiftGuide(canvas);
                else drawPhoneLifts(canvas);
                drawLiftHeartCard(canvas);
            } else if (page == 14) {
                drawRestingCard(canvas, 114, heartAfter);
                drawPain(canvas, 310, 60, painAfter);
                paint.setColor(WHITE);
                canvas.drawRect(22, 465, 368, 606, paint);
                write(canvas, "Squeezes completed: " + completed + " of " + TOTAL, 195, 498, 20, INK);
                write(canvas, phoneMotionSeen ? "Phone tilt cycles: " + phoneLifts : "Phone tilt cycles unavailable",
                    195, 579, 18, DIM);
            } else if (page == 15) {
                paint.setColor(WHITE);
                canvas.drawRect(22, 47, 375, 271, paint);
                write(canvas, completed + " of " + TOTAL + " squeezes done", 195, 92, 29, INK);
                write(canvas, "Strength level at the end of each squeeze", 195, 145, 16, DIM);
                drawSqueezeLevels(canvas);
                paint.setColor(WHITE);
                canvas.drawRect(22, 378, 369, 527, paint);
                String summary = phoneMotionSeen ? phoneLifts + " phone tilt cycles" : "Phone tilt cycles unavailable";
                write(canvas, summary, 195, 406, 21, INK);
                write(canvas, "Bench demo measurement", 195, 430, 15, DIM);
                write(canvas, "Simulated resting heart rate", 195, 475, 19, INK);
                write(canvas, "Before: " + bpmLabel(heartBefore) + " · After: " + bpmLabel(heartAfter), 195, 501, 15, DIM);
            } else if (page == 16) {
                drawHeartDetail(canvas);
            } else if (page == 17) {
                paint.setColor(PULSE);
                canvas.drawRoundRect(24, 686, 366, 757, 19, 19, paint);
                write(canvas, "Save demo report file", 195, 730, 20, WHITE);
            } else if (page == 23) {
                drawClipCard(canvas, 426);
            }
            else if (page == 20) drawPain(canvas, 192, 60, painStop);
            else if (page == 19 && padRefitted) {
                paint.setColor(PULSE);
                canvas.drawRoundRect(24, 696, 366, 760, 18, 18, paint);
                write(canvas, "Resume at level 1", 195, 736, 19, WHITE);
            }

            canvas.restore();
            if (!artHasNotice()) {
                write(canvas, "Prototype, not for use on patients", getWidth() * .5f, getHeight() - 7 * getResources().getDisplayMetrics().density,
                    10 * getResources().getDisplayMetrics().density, page == 11 || page == 26 ? WHITE : DIM);
            }
        }

        private boolean artHasNotice() {
            return page == 7 || page == 19 || page == 23 || page == 24;
        }

        private void drawClipCard(Canvas canvas, int top) {
            paint.setColor(MIST);
            canvas.drawRoundRect(24, top, 366, top + 66, 16, 16, paint);
            write(canvas, "Heart-rate finger clip", 116, top + 25, 16, INK);
            write(canvas, "Simulated · tap to " + (clipOn ? "remove" : "fit"), 119, top + 49, 14, DIM);
            paint.setColor(clipOn ? Color.rgb(224, 243, 237) : Color.rgb(255, 243, 210));
            canvas.drawRoundRect(245, top + 10, 351, top + 37, 13, 13, paint);
            write(canvas, clipOn ? "Clip on" : "Clip off", 298, top + 29, 14, INK);
        }

        private void drawRestingCard(Canvas canvas, int top, int capturedBpm) {
            long now = SystemClock.elapsedRealtime();
            paint.setColor(clipOn ? Color.rgb(224, 243, 237) : MIST);
            canvas.drawRoundRect(24, top, 366, top + 104, 20, 20, paint);
            write(canvas, "Resting heart rate · demo", 195, top + 29, 17, INK);
            write(canvas, bpmLabel(simulatedBpm(now)), 195, top + 62, 27, INK);
            String status = !clipOn ? "Clip off · tap to fit"
                : capturedBpm >= 0 ? "Resting reading saved · tap to remove clip"
                : secondsLeft(sessionTiming.restingHeartMs - (restingSince < 0 ? 0 : now - restingSince)) + " s left · tap to remove clip";
            write(canvas, status, 195, top + 85, 14, DIM);
        }

        private void drawPhaseTimeline(Canvas canvas, long remaining, int color) {
            paint.setColor(background);
            canvas.drawRect(20, 472, 375, 606, paint);
            float start = 24, rampTop = 35, holdEnd = 96, squeezeEnd = 107, restEnd = 367;
            float bottom = 575, top = 490;
            Path path = new Path();
            path.moveTo(start, bottom);
            path.lineTo(rampTop, top);
            path.lineTo(holdEnd, top);
            path.lineTo(squeezeEnd, bottom);
            path.lineTo(restEnd, bottom);
            paint.setColor(color);
            paint.setStrokeWidth(3);
            paint.setStyle(Paint.Style.STROKE);
            canvas.drawPath(path, paint);
            paint.setStyle(Paint.Style.FILL);
            float x;
            float y = bottom;
            if (page == 11) {
                long elapsed = sessionTiming.squeezeMs() - remaining;
                if (elapsed <= sessionTiming.rampUpMs) {
                    float fraction = elapsed / (float) sessionTiming.rampUpMs;
                    x = start + (rampTop - start) * fraction;
                    y = bottom - (bottom - top) * fraction;
                } else if (remaining >= sessionTiming.rampDownMs) {
                    float fraction = (elapsed - sessionTiming.rampUpMs) / (float) sessionTiming.holdMs;
                    x = rampTop + (holdEnd - rampTop) * fraction;
                    y = top;
                } else {
                    float fraction = remaining / (float) sessionTiming.rampDownMs;
                    x = squeezeEnd - (squeezeEnd - holdEnd) * fraction;
                    y = bottom - (bottom - top) * fraction;
                }
            } else x = restEnd - (restEnd - squeezeEnd) * remaining / sessionTiming.restMs;
            paint.setColor(Color.rgb(255, 197, 61));
            canvas.drawCircle(x, y, 8, paint);
            write(canvas, "Squeeze " + sessionTiming.squeezeMs() / 1000 + " s", 67, 598, 13, color);
            write(canvas, "Rest " + sessionTiming.restMs / 1000 + " s", 332, 598, 13, color);
        }

        private void drawSqueezeLevels(Canvas canvas) {
            for (int i = 0; i < squeezeLevels.size(); i++) {
                int strength = squeezeLevels.get(i);
                float x = 24 + i * 35;
                float top = 241 - strength * 7f;
                Path squeeze = new Path();
                squeeze.moveTo(x, 241);
                squeeze.lineTo(x + 5, top);
                squeeze.lineTo(x + 25, top);
                squeeze.lineTo(x + 30, 241);
                squeeze.close();
                paint.setColor(PULSE);
                canvas.drawPath(squeeze, paint);
                write(canvas, Integer.toString(strength), x + 15, 263, 14, INK);
            }
        }

        private void drawSqueezeProgress(Canvas canvas) {
            paint.setColor(background);
            canvas.drawRect(28, 82, 359, 107, paint);
            for (int i = 0; i < TOTAL; i++) {
                float x = 39 + i * 31.5f;
                Path marker = new Path();
                marker.moveTo(x, 102);
                marker.lineTo(x + 6, 86);
                marker.lineTo(x + 19, 86);
                marker.lineTo(x + 25, 102);
                marker.close();
                boolean filled = i < completed + (page == 11 ? 1 : 0);
                paint.setColor(page == 11 ? (filled ? WHITE : Color.rgb(133, 120, 255))
                    : (filled ? PULSE : Color.rgb(218, 220, 234)));
                canvas.drawPath(marker, paint);
            }
        }

        private void drawHeartDetail(Canvas canvas) {
            paint.setColor(WHITE);
            canvas.drawRect(22, 145, 370, 639, paint);
            write(canvas, "Simulated heart rate through the session", 195, 165, 18, INK);
            if (heartSamples.stream().anyMatch(bpm -> bpm >= 0)) {
                float previousX = 0, previousY = 0;
                boolean hasPrevious = false;
                paint.setColor(PULSE);
                paint.setStrokeWidth(2.5f);
                for (int i = 0; i < heartSamples.size(); i++) {
                    int bpm = heartSamples.get(i);
                    if (bpm < 0) {
                        hasPrevious = false;
                        continue;
                    }
                    float x = 27 + 336f * i / Math.max(1, heartSamples.size() - 1);
                    float y = 331 - 145f * (bpm - 60) / 45;
                    if (hasPrevious) canvas.drawLine(previousX, previousY, x, y, paint);
                    else canvas.drawCircle(x, y, 2, paint);
                    previousX = x;
                    previousY = y;
                    hasPrevious = true;
                }
                write(canvas, "Gaps indicate unavailable readings", 195, 354, 15, DIM);
            } else write(canvas, "Heart rate not available", 195, 268, 19, DIM);
            write(canvas, "Resting heart rate", 195, 407, 19, INK);
            write(canvas, "Before: " + bpmLabel(heartBefore) + " · After: " + bpmLabel(heartAfter), 195, 434, 15, DIM);
            write(canvas, "Resting HRV: Not available", 195, 483, 18, INK);
            write(canvas, "Knee pain before: " + painLabel(painBefore) + " · After: " + painLabel(painAfter), 195, 540, 17, INK);
            write(canvas, "Pain stop: " + painLabel(painStop), 195, 598, 17, INK);
        }

        private String painLabel(int score) {
            return score < 0 ? "Not recorded" : score + " of 10";
        }

        private void drawPhoneLifts(Canvas canvas) {
            paint.setColor(MIST);
            canvas.drawRect(14, 197, 376, 675, paint);
            write(canvas, "Start with the phone flat, screen up.", 195, 222, 17, INK);
            write(canvas, "Tilt the top edge up, then lower it.", 195, 246, 17, DIM);
            String count = phoneMotionSeen ? Integer.toString(phoneLifts) : "—";
            write(canvas, count, 195, 404, 132, INK);
            write(canvas, "Phone tilt cycles · demo", 195, 447, 19, DIM);
            for (int i = 0; i < TOTAL; i++) {
                paint.setColor(i < phoneLifts ? PULSE : Color.rgb(218, 220, 234));
                canvas.drawCircle(40 + 34 * i, 482, 12, paint);
            }
            paint.setColor(WHITE);
            canvas.drawRoundRect(24, 520, 366, 596, 20, 20, paint);
            String tilt = Double.isNaN(phoneTilt) ? (readingMotion ? "Waiting for phone motion" : "Phone motion unavailable")
                : "Phone tilt: " + Math.round(phoneTilt) + "°";
            write(canvas, tilt, 195, 553, 21, INK);
            write(canvas, "Knee bend and sag need a shin sensor", 195, 578, 15, DIM);
            paint.setColor(WHITE);
            canvas.drawRoundRect(273, 151, 366, 193, 14, 14, paint);
            write(canvas, "Watch guide", 319, 177, 14, PULSE);
        }

        private void drawLiftGuide(Canvas canvas) {
            paint.setColor(MIST);
            canvas.drawRect(14, 196, 376, 765, paint);
            paint.setColor(WHITE);
            canvas.drawRoundRect(24, 211, 366, 526, 20, 20, paint);
            write(canvas, "Watch one straight leg raise", 195, 247, 23, INK);
            write(canvas, "Keep the lifting knee straight.", 195, 274, 16, DIM);

            long elapsed = SystemClock.elapsedRealtime() - liftGuideStarted;
            double progress = Math.min(1, Math.max(0, elapsed / (double) LIFT_GUIDE_MS));
            float lift = (float) Math.sin(Math.PI * progress);
            leg.drawStraightLegRaise(canvas, lift * lift);
            write(canvas, "Movement preview · follow your physio’s pace", 195, 501, 14, DIM);
            paint.setColor(WHITE);
            canvas.drawRoundRect(84, 537, 306, 590, 18, 18, paint);
            write(canvas, "Replay movement", 195, 569, 18, PULSE);
            paint.setColor(PULSE);
            canvas.drawRoundRect(24, 690, 366, 754, 20, 20, paint);
            write(canvas, "Start tilt demo", 195, 728, 18, WHITE);
        }

        private void drawLiftHeartCard(Canvas canvas) {
            paint.setColor(WHITE);
            canvas.drawRoundRect(24, 609, 366, 671, 20, 20, paint);
            write(canvas, "Heart rate: " + bpmLabel(simulatedBpm(SystemClock.elapsedRealtime())), 195, 638, 20, INK);
            write(canvas, "Simulated clip · tap to " + (clipOn ? "remove" : "fit"), 195, 659, 14, DIM);
        }

        private void drawPain(Canvas canvas, int firstY, int gap, int selected) {
            for (int value = 0; value <= 10; value++) {
                int x = PAIN_COLUMNS[value % 6];
                int y = firstY + (value / 6) * gap;
                paint.setColor(value == selected ? INK : MIST);
                canvas.drawRoundRect(x - 25, y - 24, x + 25, y + 24, 12, 12, paint);
                write(canvas, Integer.toString(value), x, y + 7, 17, value == selected ? WHITE : INK);
            }
        }

        private void write(Canvas canvas, String text, float x, float baseline, float size, int color) {
            paint.setColor(color);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
            paint.setTextSize(size);
            canvas.drawText(text, x, baseline, paint);
        }
    }
}
