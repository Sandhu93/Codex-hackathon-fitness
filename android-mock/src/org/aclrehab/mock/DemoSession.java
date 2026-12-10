package org.aclrehab.mock;

import android.os.SystemClock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class DemoSession {
    static final String PATIENT = "ACL-024";
    private static final String FORMAT = "acl-rehab-mock-session";
    private static final int HEART_SAMPLE_LIMIT = 1_200;
    private final JSONObject data;
    private final long startElapsed;
    private JSONObject activeSqueeze;

    DemoSession(String timing, int target, int rampUp, int hold, int rampDown, int rest) {
        this.startElapsed = SystemClock.elapsedRealtime();
        this.data = object("format", FORMAT, "version", 1, "simulated", true,
            "id", UUID.randomUUID().toString(), "patientCode", PATIENT, "appVersion", "1.0.4-demo",
            "startedAt", Instant.now().toString(), "timeZone", ZoneId.systemDefault().getId(),
            "plan", object("timing", timing, "target", target, "rampUpMs", rampUp, "holdMs", hold,
                "rampDownMs", rampDown, "restMs", rest),
            "squeezes", new JSONArray(), "heartSamples", new JSONArray(), "events", new JSONArray());
    }

    private DemoSession(JSONObject data, long startElapsed) {
        this.data = data;
        this.startElapsed = startElapsed;
    }

    static DemoSession restore(String saved, long startElapsed) {
        if (saved == null) return null;
        try {
            return new DemoSession(new JSONObject(saved), startElapsed);
        } catch (JSONException invalid) {
            return null;
        }
    }

    String state() { return data.toString(); }
    long startElapsed() { return startElapsed; }

    void startSqueeze(int level) {
        activeSqueeze = object("atMs", elapsed(), "endMs", elapsed(), "level", level, "completed", false);
        data.optJSONArray("squeezes").put(activeSqueeze);
    }

    void finishSqueeze(int level, boolean completed) {
        if (activeSqueeze == null) return;
        put(activeSqueeze, "endMs", elapsed());
        put(activeSqueeze, "level", level);
        put(activeSqueeze, "completed", completed);
        activeSqueeze = null;
    }

    void recordHeart(int bpm) {
        JSONArray samples = data.optJSONArray("heartSamples");
        if (samples.length() == HEART_SAMPLE_LIMIT) samples.remove(0);
        samples.put(object("atMs", elapsed(), "bpm", reading(bpm)));
    }

    void event(String kind, String channel) {
        data.optJSONArray("events").put(object("atMs", elapsed(), "kind", kind,
            "channel", channel == null ? JSONObject.NULL : channel));
    }

    String export(String status, int before, int after, int atStop, int swelling,
                  int tiltCycles, int restingBefore, int restingAfter) {
        long duration = elapsed();
        put(data, "endedAt", Instant.parse(data.optString("startedAt")).plusMillis(duration).toString());
        put(data, "durationMs", duration);
        put(data, "status", status);
        put(data, "pain", object("before", reading(before), "after", reading(after), "atStop", reading(atStop)));
        put(data, "swelling", swelling < 0 ? JSONObject.NULL : swelling == 1);
        put(data, "phoneTiltCycles", reading(tiltCycles));
        put(data, "resting", object("before", reading(restingBefore), "after", reading(restingAfter)));
        return data.toString();
    }

    private long elapsed() { return Math.max(0, SystemClock.elapsedRealtime() - startElapsed); }

    private static Object reading(int value) { return value < 0 ? JSONObject.NULL : value; }

    private static JSONObject object(Object... pairs) {
        JSONObject result = new JSONObject();
        for (int i = 0; i < pairs.length; i += 2) put(result, (String) pairs[i], pairs[i + 1]);
        return result;
    }

    private static void put(JSONObject target, String key, Object value) {
        try {
            target.put(key, value);
        } catch (JSONException invalid) {
            throw new IllegalStateException("Invalid demo report data: " + key, invalid);
        }
    }
}
