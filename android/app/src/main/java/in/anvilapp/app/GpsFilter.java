package in.anvilapp.app;

/**
 * Smooths GPS fixes for a run. Pure logic (no Android), so it can be tested.
 *
 * A raw fix is only good to its accuracy (often 5-20 m), so drawing raw fixes zigzags and a phone
 * lying still "moves". This is a Kalman filter: each fix pulls the estimate towards it in
 * proportion to how much it can be trusted, given how far a runner could have gone since.
 */
public final class GpsFilter {

    /** How fast the position can change, metres per second (a quick run). */
    private final double q;
    private double lat, lng, variance = -1; // variance in m², -1 before the first fix
    private long lastMs;

    public GpsFilter(double metresPerSecond) {
        this.q = metresPerSecond;
    }

    public boolean ready() {
        return variance >= 0;
    }

    public double lat() {
        return lat;
    }

    public double lng() {
        return lng;
    }

    /** Estimated error of the smoothed position, metres. */
    public double error() {
        return variance < 0 ? Double.MAX_VALUE : Math.sqrt(variance);
    }

    public void reset() {
        variance = -1;
    }

    private int outliers = 0;

    /**
     * Take in a fix: position, its accuracy in metres, and when it was taken (ms). A fix far outside
     * where you could be (a GPS jump) is ignored and returns false; after 5 in a row, they were
     * right after all and the filter starts again from there.
     */
    public boolean add(double fixLat, double fixLng, double accuracy, long ms) {
        double acc = Math.max(1, accuracy);
        if (variance < 0) {
            lat = fixLat;
            lng = fixLng;
            variance = acc * acc;
            lastMs = ms;
            outliers = 0;
            return true;
        }
        long dt = Math.max(0, ms - lastMs);
        double predicted = variance + dt / 1000.0 * q * q;
        double off = metres(lat, lng, fixLat, fixLng);
        if (off > 25 && off > 3 * Math.sqrt(predicted + acc * acc)) {
            if (++outliers < 5) return false;
            variance = -1;
            return add(fixLat, fixLng, accuracy, ms);
        }
        outliers = 0;
        variance = predicted;
        lastMs = ms;
        double k = variance / (variance + acc * acc);
        lat += k * (fixLat - lat);
        lng += k * (fixLng - lng);
        variance = (1 - k) * variance;
        return true;
    }

    /** Ground distance in metres (haversine). */
    public static double metres(double lat1, double lng1, double lat2, double lng2) {
        double r = 6371008.8;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
    }
}
