Simulation tests for the run and step filters (plain Java, no Android needed):

    javac -d /tmp/simout app/src/main/java/in/anvilapp/app/{StepGate,GpsFilter,RunTrack}.java sim/Sim.java
    java -cp /tmp/simout Sim

Covers: a still phone, a shaken phone, walking, running, a route with corners, weak GPS, a bad
first fix, a GPS jump, phones without a step counter, and the step gate's activity rules.
