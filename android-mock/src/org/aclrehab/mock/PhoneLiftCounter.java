package org.aclrehab.mock;

final class PhoneLiftCounter {
    private static final double LOWERED_DEGREES = 10;
    private static final double RAISED_DEGREES = 25;
    private static final long MAX_GAP_NANOS = 1_000_000_000L;

    private enum Position { WAITING_FOR_FLAT, FLAT, RAISED }

    private Position position = Position.WAITING_FOR_FLAT;
    private long lastSample;

    static double tiltDegrees(float x, float y, float z) {
        // The phone's positive Y axis runs toward its top edge.
        return Math.toDegrees(Math.atan2(y, Math.hypot(x, z)));
    }

    void reset() {
        position = Position.WAITING_FOR_FLAT;
        lastSample = 0;
    }

    boolean update(double tiltDegrees, long timestampNanos) {
        if (lastSample != 0 && timestampNanos - lastSample > MAX_GAP_NANOS) reset();
        lastSample = timestampNanos;
        if (Math.abs(tiltDegrees) <= LOWERED_DEGREES) {
            boolean completed = position == Position.RAISED;
            position = Position.FLAT;
            return completed;
        }
        if (tiltDegrees >= RAISED_DEGREES && position == Position.FLAT) {
            position = Position.RAISED;
        }
        return false;
    }
}
