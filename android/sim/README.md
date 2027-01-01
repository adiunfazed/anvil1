Simulation tests for run tracking (plain Java, no Android needed):

    javac -d /tmp/simout app/src/main/java/in/anvilapp/app/{GpsFilter,RunTrack}.java sim/Sim.java
    java -cp /tmp/simout Sim

Covers: a still phone, a shaken phone, walking, running, a route with corners, weak GPS, a bad
first fix, and a GPS jump.
