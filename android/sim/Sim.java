import in.anvilapp.app.*;
import java.util.Random;
public class Sim {
  static final double M = 1 / 111195.0; // degrees per metre (lat)
  static int fails = 0;
  static void check(String name, boolean ok, String detail) { System.out.println((ok ? "PASS " : "FAIL ") + name + "  " + detail); if (!ok) fails++; }
  // simulate: speed m/s, cadence steps/s, noise sigma m, secs, extra: shaking steps when still
  static RunTrack run(double speed, double cadence, double sigma, int secs, long seed, double firstOff, boolean glitch, boolean useSteps) {
    Random r = new Random(seed); RunTrack t = new RunTrack();
    double lat0 = 12.97, lng0 = 77.59, cos = Math.cos(Math.toRadians(lat0)); float steps = 1000;
    for (int s = 0; s < secs; s++) {
      double north = speed * s; steps += cadence;
      double nN = r.nextGaussian() * sigma, nE = r.nextGaussian() * sigma;
      if (s == 0) nN += firstOff;
      if (glitch && s == secs / 2) nE += 80;
      double acc = Math.max(4, Math.abs(sigma + r.nextGaussian() * 2));
      if (s < 3) acc = s == 0 ? 30 : acc; // first fix poor
      t.fix(lat0 + (north + nN) * M, lng0 + nE * M / cos, acc, s * 1000L, steps, useSteps, true, Math.max(0, speed + r.nextGaussian() * 0.3), s * 1000L);
    }
    return t;
  }
  static double wiggle(RunTrack t) { double sum = 0; for (int i = 1; i < t.points.size(); i++) { double[] a = t.points.get(i-1), b = t.points.get(i); sum += GpsFilter.metres(a[0], a[1], b[0], b[1]); } return sum; }
  public static void main(String[] a) {
    for (long seed = 1; seed <= 5; seed++) {
      RunTrack still = run(0, 0, 8, 600, seed, 0, false, true);
      check("still 10 min, no steps", still.distance == 0 && wiggle(still) < 1, "dist=" + still.distance + " lineLen=" + Math.round(wiggle(still)) + " pts=" + still.points.size());
      RunTrack shake = run(0, 3.0, 8, 300, seed, 0, false, true);
      check("still + shaking phone 5 min", shake.distance < 40, "dist=" + Math.round(shake.distance));
      RunTrack walk = run(1.4, 1.8, 6, 600, seed, 0, false, true);
      check("walk 840 m", walk.distance > 760 && walk.distance < 900, "dist=" + Math.round(walk.distance) + " line=" + Math.round(wiggle(walk)));
      RunTrack jog = run(3.0, 2.8, 8, 600, seed, 0, false, true);
      check("run 1800 m", jog.distance > 1650 && jog.distance < 1950, "dist=" + Math.round(jog.distance));
      RunTrack off = run(1.4, 1.8, 6, 120, seed, 40, false, true);
      check("bad first fix (40 m off) leaves no big line", maxSeg(off) < 25, "maxSeg=" + Math.round(maxSeg(off)));
      RunTrack gl = run(1.4, 1.8, 6, 600, seed, 0, true, true);
      check("one 80 m glitch", gl.distance < 900 && maxSeg(gl) < 30, "dist=" + Math.round(gl.distance) + " maxSeg=" + Math.round(maxSeg(gl)));
      RunTrack ns = run(0, 0, 8, 300, seed, 0, false, false);
      check("no step sensor, still", ns.distance < 30, "dist=" + Math.round(ns.distance));
      RunTrack nw = run(1.4, 0, 6, 600, seed, 0, false, false);
      check("no step sensor, walk 840 m", nw.distance > 700 && nw.distance < 950, "dist=" + Math.round(nw.distance));
    }
    // Pause/resume: the next GPS fix must re-anchor without counting the distance moved while paused.
    RunTrack paused = new RunTrack();
    paused.fix(12.97000, 77.59000, 5, 1000, 100f, true, true, 1.5, 1000);
    paused.fix(12.97015, 77.59000, 5, 11000, 118f, true, true, 1.5, 11000);
    double beforePause = paused.distance;
    paused.restart();
    paused.fix(12.98000, 77.59000, 5, 900000, 500f, true, true, 1.5, 12000);
    check("resume after moving while paused adds no gap distance", Math.abs(paused.distance - beforePause) < 0.1, "before=" + Math.round(beforePause) + " after=" + Math.round(paused.distance));
    // A one-fix teleport is a discontinuity; it must re-anchor rather than accrue distance later.
    RunTrack jump = new RunTrack();
    jump.fix(12.97000, 77.59000, 5, 1000, 100f, true, true, 1.5, 1000);
    jump.fix(12.97010, 77.59000, 5, 11000, 118f, true, true, 1.5, 11000);
    double jumpBase = jump.distance;
    jump.fix(12.97500, 77.59000, 5, 12000, 121f, true, true, 1.5, 12000);
    check("impossible GPS jump is discarded and re-anchored", Math.abs(jump.distance - jumpBase) < 0.1, "before=" + Math.round(jumpBase) + " after=" + Math.round(jump.distance));
    for (long seed = 1; seed <= 5; seed++) {
      // a 150 m square at walking pace (600 m), and a straight walk with weak GPS (12 m noise)
      Random r = new Random(seed); RunTrack t = new RunTrack(); double lat0 = 12.97, lng0 = 77.59, cos = Math.cos(Math.toRadians(lat0)); float steps = 0;
      for (int s = 0; s < 430; s++) { double p = Math.min(600, s * 1.4); double n, e; int side = (int) (p / 150); double q = p - side * 150;
        if (side == 0) { n = q; e = 0; } else if (side == 1) { n = 150; e = q; } else if (side == 2) { n = 150 - q; e = 150; } else if (side == 3) { n = 0; e = 150 - q; } else { n = 0; e = 0; }
        steps += s * 1.4 < 600 ? 1.8f : 0;
        t.fix(lat0 + (n + r.nextGaussian() * 6) * M, lng0 + (e + r.nextGaussian() * 6) * M / cos, 7, s * 1000L, steps, true, true, s * 1.4 < 600 ? 1.4 : 0.1, s * 1000L); }
      check("square 600 m with corners", t.distance > 530 && t.distance < 650, "dist=" + Math.round(t.distance));
      RunTrack weak = run(1.4, 1.8, 12, 600, seed, 0, false, true);
      check("walk 840 m, weak GPS", weak.distance > 720 && weak.distance < 950, "dist=" + Math.round(weak.distance));
      RunTrack weakStill = run(0, 2.5, 12, 600, seed, 0, false, true);
      check("still + shaking, weak GPS", weakStill.distance < 30, "dist=" + Math.round(weakStill.distance));
    }
    System.out.println(fails == 0 ? "ALL PASS" : fails + " FAILED");
  }
  static double maxSeg(RunTrack t) { double m = 0; for (int i = 1; i < t.points.size(); i++) { double[] a = t.points.get(i-1), b = t.points.get(i); m = Math.max(m, GpsFilter.metres(a[0], a[1], b[0], b[1])); } return m; }
}
