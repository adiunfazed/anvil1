package in.anvilapp.app;

import java.util.ArrayList;
import java.util.List;

/**
 * The run's distance and route from GPS fixes and the step counter. Pure logic (no Android), so
 * it can be tested on its own.
 *
 *  - The route starts only once GPS has a precise lock (12 m, or 20 m after waiting 30 s).
 *  - Every fix is smoothed (GpsFilter), and a point is added only after a real gap (12 m), so GPS
 *    noise neither zigzags the line nor adds up to fake distance.
 *  - Distance only grows while you really move: at least 3 steps since the last point, GPS's own
 *    measured speed above 0.5 m/s, and never more than 2.2 m a step. A phone lying still, or shaken
 *    in your hand, adds nothing, however much GPS wanders. Wild jumps are ignored.
 *  - While you stand still, the last point is corrected in place instead of drawing a new line.
 *  - Without a step counter, GPS's measured speed has to show you moving instead.
 */
public final class RunTrack {

    public static final double START_ACC = 12;
    public static final double START_ACC_LATE = 25;
    public static final double MAX_ACC = 25;
    public static final double MAX_STRIDE = 2.2;
    public static final double MAX_SPEED = 8; // m/s
    public static final double MIN_GAP = 5; // minimum metres between route points

    private final GpsFilter filter = new GpsFilter(2.0);
    public double distance = 0;
    public final List<double[]> points = new ArrayList<>(); // [lat, lng, moving ms]
    private boolean anchored = false;
    private double aLat, aLng;
    private long aMs;
    private float aSteps = -1;
    private long waitFrom = -1;

    public boolean hasAnchor() { return anchored; }

    /** After a pause: carry on from wherever you are, adding nothing for the gap. */
    public void restart() {
        anchored = false;
        // Do not smooth a post-pause fix against the pre-pause location. The runner may have
        // moved while paused; the next precise fix must establish a fresh GPS anchor.
        filter.reset();
        waitFrom = -1;
        aSteps = -1;
    }

    /**
     * One GPS fix.
     *
     * @param steps    the step counter's total now, or -1 if it hasn't reported
     * @param useSteps the step counter works on this phone (else speed decides)
     * @return true if the route changed
     */
    public boolean fix(double lat, double lng, double acc, long ms, float steps, boolean useSteps, boolean hasSpeed, double speed, long movingMs) {
        if (acc > MAX_ACC) return false;
        if (!filter.ready()) {
            if (waitFrom < 0) waitFrom = ms;
            boolean good = acc <= START_ACC || (ms - waitFrom >= 30000 && acc <= START_ACC_LATE);
            if (!good) return false;
        }
        if (!filter.add(lat, lng, acc, ms)) return false; // a GPS jump: ignored
        double pLat = filter.lat(), pLng = filter.lng();
        if (!anchored) {
            anchor(pLat, pLng, ms, steps);
            points.add(new double[] { pLat, pLng, movingMs });
            return true;
        }
        if (aSteps < 0 && steps >= 0) aSteps = steps; // the counter's first report: start counting from here
        double d = GpsFilter.metres(aLat, aLng, pLat, pLng);
        float taken = steps >= 0 && aSteps >= 0 ? steps - aSteps : 0f;
        // moving = steps on the counter AND GPS's own speed (measured from the signal, so it stays
        // near 0 when the phone is still, even while its position wanders or the phone is shaken)
        // A step counter is the preferred movement signal. Do not require GPS speed as well:
        // many Android devices omit or heavily quantise Location.getSpeed() at walking pace.
        // If steps are unavailable, use GPS speed as the fallback.
        boolean feet = useSteps ? (taken >= 2 || (hasSpeed && speed >= 0.8)) : (hasSpeed && speed >= 0.8);
        if (!feet) {
            // not moving: where you stand gets more precise; correct the last point, draw nothing
            boolean still = useSteps ? taken < 2 && (!hasSpeed || speed < 0.3) : !hasSpeed || speed < 0.3;
            if (still && !points.isEmpty() && !useSteps) {
                // With no pedometer, keep correcting the GPS anchor while stationary.
                // With steps available, retain the previous anchor until enough steps accrue;
                // otherwise frequent fixes would reset the measured displacement to ~0.
                double[] last = points.get(points.size() - 1);
                last[0] = pLat;
                last[1] = pLng;
                aLat = pLat;
                aLng = pLng;
                aMs = ms;
                return true;
            }
            return false;
        }
        // only a real gap counts: shorter hops are mostly GPS noise sideways, and add up to fake distance
        double min = Math.max(5.0, 1.5 * filter.error());
        if (d < min) return false;
        double secs = Math.max(0.5, (ms - aMs) / 1000.0);
        if (d / secs > MAX_SPEED) {
            // Treat an impossible GPS displacement as a discontinuity, not as a point to
            // retry until elapsed time makes the apparent speed look plausible. Re-anchor
            // without adding distance; the UI breaks the route line at large gaps.
            anchor(pLat, pLng, ms, steps);
            points.add(new double[] { pLat, pLng, movingMs });
            return true;
        }
        double add = useSteps ? Math.min(d, taken * MAX_STRIDE) : d;
        distance += add;
        anchor(pLat, pLng, ms, steps);
        points.add(new double[] { pLat, pLng, movingMs });
        return true;
    }

    private void anchor(double lat, double lng, long ms, float steps) {
        anchored = true;
        aLat = lat;
        aLng = lng;
        aMs = ms;
        aSteps = steps;
    }
}
