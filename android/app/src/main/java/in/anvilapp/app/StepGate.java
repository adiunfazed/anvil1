package in.anvilapp.app;

/**
 * Which of the steps the chip counted are real. Pure logic (no Android), so it can be tested.
 *
 * The step chip counts any rhythmic movement: shaking the phone while you sit, or a bus over a
 * bumpy road. Android's activity detection knows better (walking, running, still, in a vehicle).
 * Steps count only while you're walking or running; while you're still or riding they're dropped.
 * When the activity changes between two readings, the steps are shared by time: the part after you
 * started walking counts, the part after you stopped doesn't.
 */
public final class StepGate {

    private StepGate() {}

    public static final int UNKNOWN = 0; // no activity detection on this phone: count everything
    public static final int MOVING = 1;
    public static final int STILL = 2;
    public static final int RIDING = 3;

    /** The fastest anyone takes steps for long (sprinting is about 3.5 a second). */
    public static final float MAX_CADENCE = 3.6f;

    private static boolean counts(int state) {
        return state == MOVING || state == UNKNOWN;
    }

    /**
     * How many of `delta` steps between two readings are real.
     *
     * @param state   the activity before this reading
     * @param next    the activity from now on (the same as state when nothing changed)
     * @param lastEl  when the last reading was (elapsed ms since the phone started)
     * @param nowEl   now (elapsed ms)
     * @param eventEl when the activity changed (elapsed ms), if it did
     */
    public static int real(float delta, int state, int next, long lastEl, long nowEl, long eventEl) {
        if (delta <= 0) return 0;
        long span = nowEl - lastEl;
        float share;
        if (state == next || span <= 0) share = counts(state) ? 1f : 0f;
        else {
            long at = Math.max(lastEl, Math.min(nowEl, eventEl));
            float before = (at - lastEl) / (float) span;
            share = (counts(state) ? before : 0f) + (counts(next) ? 1f - before : 0f);
        }
        float steps = delta * share;
        // nobody keeps up more than MAX_CADENCE steps a second; a fast shake can
        if (span > 0) steps = Math.min(steps, MAX_CADENCE * span / 1000f);
        return Math.max(0, Math.round(steps));
    }
}
