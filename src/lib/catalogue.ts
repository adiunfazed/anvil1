import type { Equipment, Exercise, Mode, Section } from './types';
import { HOW_MORE } from './howto';

/** Stable id from a name. "Bench Press", "bench press" and " Bench-press " are the same exercise. */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const EQ: Record<string, Equipment> = { B: 'barbell', D: 'dumbbell', M: 'machine', C: 'cable', W: 'bodyweight', K: 'kettlebell' };

// [name, section, muscles (· separated, primary first), equipment code, rest s, aliases (comma), cue, mode]
type Row = [string, Section, string, string, number, string, string, Mode?];

const ROWS: Row[] = [
  // ---------- Chest ----------
  ['Bench Press', 'Chest', 'Chest·Triceps·Front delts', 'B', 150, 'bench,bp,flat bench,barbell bench', 'Shoulder blades pinned, bar to lower chest, drive feet.'],
  ['Incline Bench Press', 'Chest', 'Upper chest·Front delts·Triceps', 'B', 150, 'incline bench,incline bp', 'Bench at 30°. Touch high on the chest.'],
  ['Decline Bench Press', 'Chest', 'Lower chest·Triceps·Front delts', 'B', 120, 'decline bench', 'Lock legs in, bar to the bottom of the chest.'],
  ['Close-Grip Bench Press', 'Triceps', 'Triceps·Chest·Front delts', 'B', 120, 'cgbp,close grip bench', 'Hands shoulder-width, elbows tucked to the ribs.'],
  ['Paused Bench Press', 'Chest', 'Chest·Triceps·Front delts', 'B', 180, 'pause bench', 'Full stop on the chest for one second, then press.'],
  ['Floor Press', 'Chest', 'Chest·Triceps', 'B', 120, 'barbell floor press', 'Upper arms touch the floor, pause, press.'],
  ['Dumbbell Bench Press', 'Chest', 'Chest·Triceps·Front delts', 'D', 120, 'db bench,db press,dumbbell press,flat db press', 'Dumbbells over the lower chest, slight elbow tuck.'],
  ['Incline Dumbbell Press', 'Chest', 'Upper chest·Front delts·Triceps', 'D', 120, 'incline db press,incline dumbbell bench', 'Bench at 30°, press up and slightly in.'],
  ['Decline Dumbbell Press', 'Chest', 'Lower chest·Triceps', 'D', 90, 'decline db press', 'Control the dumbbells down to chest level.'],
  ['Dumbbell Fly', 'Chest', 'Chest·Front delts', 'D', 90, 'db fly,flyes,flat fly', 'Soft elbows, open wide, hug the weights up.'],
  ['Incline Dumbbell Fly', 'Chest', 'Upper chest·Front delts', 'D', 90, 'incline fly', 'Stretch at the bottom, stop before the bells touch.'],
  ['Machine Chest Press', 'Chest', 'Chest·Triceps·Front delts', 'M', 90, 'chest press machine,seated chest press', 'Handles at mid-chest, press without shrugging.'],
  ['Incline Machine Press', 'Chest', 'Upper chest·Front delts·Triceps', 'M', 90, 'incline chest press machine', 'Keep the chest up as you press.'],
  ['Pec Deck', 'Chest', 'Chest·Front delts', 'M', 75, 'pec fly machine,machine fly,butterfly', 'Squeeze the handles together, slow on the way back.'],
  ['Cable Fly', 'Chest', 'Chest·Front delts', 'C', 75, 'cable crossover,crossover,cable flye', 'Step forward, arc the hands together at chest height.'],
  ['Low-to-High Cable Fly', 'Chest', 'Upper chest·Front delts', 'C', 75, 'low cable fly,upward fly', 'Pulleys low, sweep up to eye level.'],
  ['High-to-Low Cable Fly', 'Chest', 'Lower chest·Front delts', 'C', 75, 'high cable fly,downward fly', 'Pulleys high, sweep down to the hips.'],
  ['Smith Machine Bench Press', 'Chest', 'Chest·Triceps·Front delts', 'M', 120, 'smith bench', 'Set the bench so the bar lands on the lower chest.'],
  ['Smith Machine Incline Press', 'Chest', 'Upper chest·Front delts·Triceps', 'M', 120, 'smith incline', 'Bar path straight down to the upper chest.'],
  ['Push-Up', 'Chest', 'Chest·Triceps·Front delts·Core', 'W', 60, 'pushup,press up,push ups', 'Body in one line, chest to a fist from the floor.'],
  ['Incline Push-Up', 'Chest', 'Chest·Triceps·Front delts', 'W', 60, 'incline pushup', 'Hands on a bench, same straight line as a push-up.'],
  ['Decline Push-Up', 'Chest', 'Upper chest·Front delts·Triceps', 'W', 60, 'decline pushup,feet elevated push up', 'Feet on a bench, keep the hips from sagging.'],
  ['Diamond Push-Up', 'Triceps', 'Triceps·Chest', 'W', 60, 'diamond pushup,close push up', 'Hands together under the chest, elbows back.'],
  ['Chest Dip', 'Chest', 'Lower chest·Triceps·Front delts', 'W', 90, 'dip,dips,parallel bar dip', 'Lean forward, go down until shoulders are below elbows.'],
  ['Weighted Dip', 'Chest', 'Lower chest·Triceps·Front delts', 'W', 120, 'weighted dips', 'Same depth as bodyweight dips. Log the added weight.'],
  ['Svend Press', 'Chest', 'Chest·Front delts', 'D', 60, 'plate press', 'Squeeze the plate hard, press straight out.'],
  ['Landmine Press', 'Shoulders', 'Front delts·Upper chest·Triceps', 'B', 90, 'landmine shoulder press', 'Press up and forward along the bar’s arc.'],

  // ---------- Back (mid/upper back, traps, lower back) ----------
  ['Deadlift', 'Back', 'Lower back·Glutes·Hamstrings·Traps', 'B', 180, 'dl,conventional deadlift,deads', 'Bar over midfoot, push the floor away, hips and chest rise together.'],
  ['Sumo Deadlift', 'Back', 'Glutes·Adductors·Lower back·Quads', 'B', 180, 'sumo dl', 'Wide stance, knees out, chest tall.'],
  ['Rack Pull', 'Back', 'Lower back·Traps·Glutes', 'B', 180, 'block pull', 'Bar just below the knee, lock out with the hips.'],
  ['Barbell Row', 'Back', 'Upper back·Lats·Rear delts·Biceps', 'B', 120, 'bent over row,bb row,bent row', 'Torso near 45°, pull the bar to the belly button.'],
  ['Pendlay Row', 'Back', 'Upper back·Lats·Rear delts', 'B', 120, 'pendlay', 'Bar dead-stops on the floor every rep.'],
  ['T-Bar Row', 'Back', 'Upper back·Lats·Rear delts·Biceps', 'B', 120, 'tbar row,landmine row', 'Chest up, pull the handle to the sternum.'],
  ['Chest-Supported Row', 'Back', 'Upper back·Rear delts·Lats', 'D', 90, 'incline db row,seal row,chest supported db row', 'Chest stays on the pad, squeeze shoulder blades.'],
  ['Seated Cable Row', 'Back', 'Upper back·Lats·Biceps', 'C', 90, 'cable row,seated row,low row', 'Sit tall, pull to the stomach, no rocking.'],
  ['Wide-Grip Cable Row', 'Back', 'Upper back·Rear delts', 'C', 90, 'wide cable row', 'Elbows flare out, pull to the lower chest.'],
  ['Machine Row', 'Back', 'Upper back·Lats·Biceps', 'M', 90, 'seated row machine,hammer row', 'Chest on the pad, drive elbows back.'],
  ['Face Pull', 'Back', 'Rear delts·Upper back·Rotator cuff', 'C', 60, 'facepull,face pulls', 'Rope to the eyes, thumbs back, elbows high.'],
  ['Barbell Shrug', 'Back', 'Traps', 'B', 75, 'shrug,shrugs,bb shrug', 'Straight up toward the ears, pause, lower slowly.'],
  ['Dumbbell Shrug', 'Back', 'Traps', 'D', 75, 'db shrug', 'Arms long, lift the shoulders, no rolling.'],
  ['Back Extension', 'Back', 'Lower back·Glutes·Hamstrings', 'W', 75, 'hyperextension,hyper,45 degree back extension', 'Hinge at the hips, stop when the body is straight.'],
  ['Good Morning', 'Back', 'Hamstrings·Lower back·Glutes', 'B', 120, 'goodmorning', 'Soft knees, push hips back, flat back.'],
  ['Inverted Row', 'Back', 'Upper back·Lats·Biceps', 'W', 75, 'body row,australian pull up', 'Body straight, chest to the bar.'],
  ['Reverse Fly', 'Back', 'Rear delts·Upper back', 'D', 60, 'rear delt fly,bent over fly,reverse flye', 'Hinge over, lift out to the sides with soft elbows.'],
  ['Reverse Pec Deck', 'Back', 'Rear delts·Upper back', 'M', 60, 'rear delt machine,reverse fly machine', 'Arms wide, push the handles back, no shrug.'],
  ['Meadows Row', 'Back', 'Lats·Upper back·Rear delts', 'B', 90, 'landmine one arm row', 'Staggered stance, pull the bar end to the hip.'],
  ['Kroc Row', 'Back', 'Lats·Upper back·Grip', 'D', 90, 'heavy db row', 'Heavy one-arm row, controlled body English only.'],
  ['Superman Hold', 'Back', 'Lower back·Glutes', 'W', 45, 'superman', 'Lift arms and legs, hold without straining the neck.', 'time'],

  // ---------- Lats ----------
  ['Pull-Up', 'Lats', 'Lats·Biceps·Upper back', 'W', 120, 'pullup,pull ups,chin', 'Dead hang, pull the chest to the bar.'],
  ['Chin-Up', 'Lats', 'Lats·Biceps', 'W', 120, 'chinup,chin ups,underhand pull up', 'Palms toward you, chin clears the bar.'],
  ['Weighted Pull-Up', 'Lats', 'Lats·Biceps·Upper back', 'W', 150, 'weighted pullup', 'Full hang every rep. Log the added weight.'],
  ['Neutral-Grip Pull-Up', 'Lats', 'Lats·Biceps·Brachialis', 'W', 120, 'hammer grip pull up,parallel grip pull up', 'Palms facing, drive elbows to the ribs.'],
  ['Assisted Pull-Up', 'Lats', 'Lats·Biceps', 'M', 90, 'assisted pullup machine', 'Use the least assistance you can control.'],
  ['Lat Pulldown', 'Lats', 'Lats·Biceps·Upper back', 'C', 90, 'pulldown,lat pull down,wide pulldown', 'Lean back slightly, bar to the upper chest.'],
  ['Close-Grip Lat Pulldown', 'Lats', 'Lats·Biceps', 'C', 90, 'close grip pulldown,v bar pulldown', 'Elbows drive down to the hips.'],
  ['Reverse-Grip Lat Pulldown', 'Lats', 'Lats·Biceps', 'C', 90, 'underhand pulldown', 'Palms toward you, pull to the collarbone.'],
  ['Single-Arm Lat Pulldown', 'Lats', 'Lats', 'C', 75, 'one arm pulldown', 'Pull the elbow to the hip, stretch fully at the top.'],
  ['Straight-Arm Pulldown', 'Lats', 'Lats·Long head triceps', 'C', 75, 'straight arm pushdown,lat pushdown', 'Arms nearly straight, sweep the bar to the thighs.'],
  ['Dumbbell Row', 'Lats', 'Lats·Upper back·Biceps', 'D', 90, 'one arm row,db row,single arm row', 'Pull the dumbbell to the hip, not the chest.'],
  ['Dumbbell Pullover', 'Lats', 'Lats·Chest', 'D', 75, 'pullover,db pullover', 'Slight elbow bend, stretch behind the head.'],
  ['Machine Pulldown', 'Lats', 'Lats·Biceps', 'M', 90, 'pulldown machine', 'Pull through the elbows, chest up.'],
  ['Cable Pullover', 'Lats', 'Lats', 'C', 75, 'rope pullover', 'Hinge slightly, pull the rope to the hips.'],
  ['Single-Arm Cable Row', 'Lats', 'Lats·Upper back', 'C', 75, 'one arm cable row', 'Rotate slightly into the stretch, pull to the hip.'],

  // ---------- Shoulders ----------
  ['Overhead Press', 'Shoulders', 'Front delts·Side delts·Triceps', 'B', 150, 'ohp,military press,standing press,shoulder press', 'Glutes tight, press and move the head through.'],
  ['Seated Barbell Press', 'Shoulders', 'Front delts·Triceps', 'B', 120, 'seated ohp', 'Back on the pad, bar from chin to lockout.'],
  ['Push Press', 'Shoulders', 'Front delts·Triceps·Quads', 'B', 150, 'push press', 'Short dip with the legs, drive the bar up.'],
  ['Dumbbell Shoulder Press', 'Shoulders', 'Front delts·Side delts·Triceps', 'D', 120, 'db shoulder press,db ohp,seated db press', 'Dumbbells at ear level, press up and slightly in.'],
  ['Arnold Press', 'Shoulders', 'Front delts·Side delts·Triceps', 'D', 90, 'arnold', 'Rotate palms from facing you to forward as you press.'],
  ['Machine Shoulder Press', 'Shoulders', 'Front delts·Triceps', 'M', 90, 'shoulder press machine', 'Handles at shoulder height, press without arching.'],
  ['Smith Machine Shoulder Press', 'Shoulders', 'Front delts·Triceps', 'M', 120, 'smith ohp', 'Bar lands just in front of the chin.'],
  ['Lateral Raise', 'Shoulders', 'Side delts', 'D', 60, 'side raise,lat raise,db lateral raise,laterals', 'Lead with the elbows, stop at shoulder height.'],
  ['Cable Lateral Raise', 'Shoulders', 'Side delts', 'C', 60, 'cable side raise', 'Cable behind the body, raise out to the side.'],
  ['Machine Lateral Raise', 'Shoulders', 'Side delts', 'M', 60, 'lateral raise machine', 'Pads on the elbows, lift to shoulder height.'],
  ['Lean-Away Lateral Raise', 'Shoulders', 'Side delts', 'D', 60, 'leaning lateral raise', 'Hold a post, lean out, raise the free arm.'],
  ['Front Raise', 'Shoulders', 'Front delts', 'D', 60, 'db front raise', 'Raise to eye level, no swinging.'],
  ['Plate Front Raise', 'Shoulders', 'Front delts', 'D', 60, 'plate raise', 'Grip the plate at 3 and 9, lift to eye level.'],
  ['Cable Front Raise', 'Shoulders', 'Front delts', 'C', 60, 'cable front raise', 'Face away from the stack, lift to eye level.'],
  ['Upright Row', 'Shoulders', 'Side delts·Traps', 'B', 75, 'bb upright row', 'Elbows lead, stop at lower-chest height.'],
  ['Cable Upright Row', 'Shoulders', 'Side delts·Traps', 'C', 75, 'cable upright', 'Elbows above the hands, stop below the chin.'],
  ['Rear Delt Cable Fly', 'Shoulders', 'Rear delts', 'C', 60, 'cable rear delt fly,cable reverse fly', 'Cross the cables, pull wide and back.'],
  ['Rear Delt Row', 'Shoulders', 'Rear delts·Upper back', 'D', 60, 'rear delt db row', 'Elbows wide, row toward the chest.'],
  ['Pike Push-Up', 'Shoulders', 'Front delts·Triceps', 'W', 75, 'pike pushup', 'Hips high, lower the head between the hands.'],
  ['Handstand Push-Up', 'Shoulders', 'Front delts·Triceps', 'W', 120, 'hspu', 'Against a wall, head to the floor, press out.'],
  ['Z Press', 'Shoulders', 'Front delts·Triceps·Core', 'B', 120, 'zpress', 'Sit on the floor, legs straight, press strict.'],
  ['Bradford Press', 'Shoulders', 'Front delts·Side delts', 'B', 90, 'rotation press', 'Bar passes just over the head, front to back.'],
  ['Push-Up Plus', 'Shoulders', 'Serratus anterior·Chest', 'W', 45, 'pushup plus,serratus push up,scapular push up', 'Arms straight; at the top push the floor away so the shoulder blades spread.'],
  ['Y-Raise', 'Shoulders', 'Lower traps·Side delts', 'D', 60, 'y raise,incline y raise', 'Chest on an incline bench, raise in a Y shape.'],
  ['External Rotation', 'Shoulders', 'Rotator cuff', 'C', 45, 'cable external rotation,rotator cuff', 'Elbow pinned to the side, rotate the hand out.'],

  // ---------- Biceps ----------
  ['Barbell Curl', 'Biceps', 'Biceps·Forearms', 'B', 75, 'bb curl,curl,standing curl', 'Elbows pinned, curl without leaning back.'],
  ['EZ-Bar Curl', 'Biceps', 'Biceps·Brachialis', 'B', 75, 'ez curl,ez bar curl', 'Grip the angled part, full stretch at the bottom.'],
  ['Dumbbell Curl', 'Biceps', 'Biceps', 'D', 60, 'db curl,bicep curl', 'Rotate the pinky up as you curl.'],
  ['Alternating Dumbbell Curl', 'Biceps', 'Biceps', 'D', 60, 'alt db curl,alternating curl', 'One arm at a time, no body swing.'],
  ['Hammer Curl', 'Biceps', 'Brachialis·Brachioradialis·Biceps', 'D', 60, 'hammer curls,neutral curl', 'Thumbs up the whole rep.'],
  ['Incline Dumbbell Curl', 'Biceps', 'Biceps (long head)', 'D', 60, 'incline curl', 'Arms hang behind the body, curl without moving the elbow.'],
  ['Preacher Curl', 'Biceps', 'Biceps (short head)·Brachialis', 'B', 75, 'preacher,ez preacher curl', 'Armpits on the pad, lower until almost straight.'],
  ['Machine Preacher Curl', 'Biceps', 'Biceps', 'M', 60, 'preacher machine,bicep curl machine', 'Slow negative, no bouncing at the bottom.'],
  ['Concentration Curl', 'Biceps', 'Biceps', 'D', 60, 'concentration', 'Elbow braced on the thigh, squeeze at the top.'],
  ['Cable Curl', 'Biceps', 'Biceps', 'C', 60, 'cable bicep curl,straight bar cable curl', 'Constant tension, elbows still.'],
  ['Bayesian Cable Curl', 'Biceps', 'Biceps (long head)', 'C', 60, 'bayesian curl,behind the back cable curl', 'Face away, arm behind the body, curl forward.'],
  ['Rope Hammer Curl', 'Biceps', 'Brachialis·Brachioradialis', 'C', 60, 'cable hammer curl', 'Pull the rope apart slightly at the top.'],
  ['Spider Curl', 'Biceps', 'Biceps (short head)', 'D', 60, 'spider curls', 'Chest on an incline bench, arms hang straight down.'],
  ['Drag Curl', 'Biceps', 'Biceps (long head)', 'B', 60, 'barbell drag curl', 'Elbows go back, bar drags up the torso.'],
  ['Reverse Curl', 'Forearms', 'Brachioradialis·Brachialis', 'B', 60, 'reverse grip curl,overhand curl', 'Palms down, wrists straight.'],
  ['Zottman Curl', 'Biceps', 'Biceps·Brachioradialis', 'D', 60, 'zottman', 'Curl palms up, turn over, lower palms down.'],
  ['21s Curl', 'Biceps', 'Biceps', 'B', 75, '21s,twenty ones', '7 bottom halves, 7 top halves, 7 full reps. Log 21.'],

  // ---------- Triceps ----------
  ['Triceps Pushdown', 'Triceps', 'Triceps', 'C', 60, 'pushdown,tricep pushdown,cable pushdown,bar pushdown', 'Elbows at the sides, lock out fully.'],
  ['Rope Pushdown', 'Triceps', 'Triceps (lateral head)', 'C', 60, 'rope pushdown,rope tricep', 'Spread the rope at the bottom.'],
  ['Reverse-Grip Pushdown', 'Triceps', 'Triceps (medial head)', 'C', 60, 'underhand pushdown', 'Palms up, elbows still.'],
  ['Overhead Cable Extension', 'Triceps', 'Triceps (long head)', 'C', 60, 'overhead tricep extension cable,rope overhead extension', 'Face away, elbows by the ears, extend forward.'],
  ['Overhead Dumbbell Extension', 'Triceps', 'Triceps (long head)', 'D', 60, 'db overhead extension,french press,overhead tricep extension', 'Elbows point up, lower behind the head.'],
  ['Skull Crusher', 'Triceps', 'Triceps', 'B', 75, 'skullcrusher,lying tricep extension,ez skull crusher', 'Lower the bar behind the head, elbows fixed.'],
  ['Dumbbell Skull Crusher', 'Triceps', 'Triceps', 'D', 60, 'db skull crusher', 'Palms facing, lower to the sides of the head.'],
  ['JM Press', 'Triceps', 'Triceps·Chest', 'B', 90, 'jm', 'Half skull crusher, half close-grip press.'],
  ['Bench Dip', 'Triceps', 'Triceps·Front delts', 'W', 60, 'bench dips,tricep dip', 'Hands behind on a bench, elbows point back.'],
  ['Triceps Dip', 'Triceps', 'Triceps·Chest', 'W', 90, 'upright dip,tricep dips', 'Stay upright to keep it on the triceps.'],
  ['Machine Triceps Extension', 'Triceps', 'Triceps', 'M', 60, 'tricep machine,triceps press machine', 'Elbows on the pad, press to lockout.'],
  ['Triceps Kickback', 'Triceps', 'Triceps', 'D', 60, 'kickback,db kickback', 'Upper arm parallel to the floor, straighten fully.'],
  ['Cable Kickback', 'Triceps', 'Triceps', 'C', 60, 'cable tricep kickback', 'Hinge over, extend the arm straight back.'],
  ['Tate Press', 'Triceps', 'Triceps', 'D', 60, 'tate', 'Elbows flare out, dumbbells come to the chest.'],

  // ---------- Neck ----------
  ['Neck Isometric Hold', 'Neck', 'Neck flexors·Neck extensors', 'W', 45, 'neck isometrics,manual neck resistance,neck hold', 'Push your head into your hand, front, back and each side. Don’t let it move.', 'time'],
  ['Neck Flexion', 'Neck', 'Neck flexors', 'W', 45, 'neck curl,lying neck flexion,plate neck curl', 'Face up, head off the bench end. Chin to chest, slowly.'],
  ['Neck Extension', 'Neck', 'Neck extensors·Upper traps', 'W', 45, 'lying neck extension,neck harness extension,harness neck extension', 'Face down, head off the bench end. Lift back to level, no further.'],
  ['Lateral Neck Flexion', 'Neck', 'Neck side flexors', 'W', 45, 'side neck raise,neck side bend,lateral neck raise', 'Lie on your side, head off the bench. Ear toward the shoulder, slowly.'],

  // ---------- Forearms ----------
  ['Wrist Curl', 'Forearms', 'Forearm flexors', 'D', 45, 'wrist curls', 'Forearms on the bench, curl with the wrist only.'],
  ['Reverse Wrist Curl', 'Forearms', 'Forearm extensors', 'D', 45, 'wrist extension', 'Palms down, lift the knuckles.'],
  ['Barbell Wrist Curl', 'Forearms', 'Forearm flexors', 'B', 45, 'bb wrist curl', 'Let the bar roll to the fingers, curl back up.'],
  ['Farmer’s Carry', 'Forearms', 'Grip·Traps·Core', 'D', 90, 'farmers walk,farmer carry,farmers carry', 'Tall posture, short quick steps.', 'time'],
  ['Dead Hang', 'Forearms', 'Grip·Lats', 'W', 60, 'bar hang,hang', 'Full grip, shoulders slightly engaged.', 'time'],
  ['Plate Pinch', 'Forearms', 'Grip', 'D', 60, 'pinch grip', 'Pinch two plates smooth-side out.', 'time'],
  ['Wrist Roller', 'Forearms', 'Forearm flexors·Forearm extensors', 'D', 60, 'roller', 'Arms out front, roll up and down under control.'],

  // ---------- Legs (quads, hamstrings, adductors) ----------
  ['Squat', 'Legs', 'Quads·Glutes·Adductors·Lower back', 'B', 180, 'back squat,barbell squat,high bar squat', 'Brace, sit between the hips, knees track the toes.'],
  ['Low-Bar Squat', 'Legs', 'Glutes·Quads·Hamstrings', 'B', 180, 'low bar', 'Bar on the rear delts, more forward lean.'],
  ['Front Squat', 'Legs', 'Quads·Glutes·Upper back', 'B', 180, 'front squats', 'Elbows high, stay upright.'],
  ['Pause Squat', 'Legs', 'Quads·Glutes', 'B', 180, 'paused squat', 'Hold the bottom for two seconds, stay tight.'],
  ['Box Squat', 'Legs', 'Glutes·Quads·Hamstrings', 'B', 150, 'box squats', 'Sit back to the box, pause, drive up.'],
  ['Safety Bar Squat', 'Legs', 'Quads·Glutes·Upper back', 'B', 180, 'ssb squat,safety squat bar', 'Hands on the handles, push the yoke up.'],
  ['Smith Machine Squat', 'Legs', 'Quads·Glutes', 'M', 150, 'smith squat', 'Feet slightly forward of the bar.'],
  ['Hack Squat', 'Legs', 'Quads·Glutes', 'M', 150, 'hack squat machine', 'Back flat on the pad, go deep under control.'],
  ['Leg Press', 'Legs', 'Quads·Glutes·Adductors', 'M', 150, 'leg press machine,45 leg press,leg press standard', 'Lower until the hips start to curl, don’t lock the knees.'],
  ['Single-Leg Press', 'Legs', 'Quads·Glutes', 'M', 90, 'one leg press', 'Same depth as two legs, hips stay down.'],
  ['Goblet Squat', 'Legs', 'Quads·Glutes·Core', 'D', 90, 'goblet', 'Hold the dumbbell at the chest, elbows inside the knees.'],
  ['Bulgarian Split Squat', 'Legs', 'Quads·Glutes', 'D', 90, 'bss,bulgarian,rear foot elevated split squat', 'Back foot on a bench, drop the back knee straight down.'],
  ['Split Squat', 'Legs', 'Quads·Glutes', 'D', 90, 'static lunge', 'Long stance, both feet planted, straight down.'],
  ['Walking Lunge', 'Legs', 'Quads·Glutes·Hamstrings', 'D', 90, 'walking lunges', 'Long step, back knee kisses the floor.'],
  ['Reverse Lunge', 'Legs', 'Glutes·Quads', 'D', 90, 'reverse lunges,step back lunge', 'Step back, front shin stays vertical.'],
  ['Lunge', 'Legs', 'Quads·Glutes', 'W', 75, 'lunges,forward lunge,bodyweight lunge', 'Step forward, both knees at 90°.'],
  ['Step-Up', 'Legs', 'Quads·Glutes', 'D', 75, 'step ups,box step up', 'Drive through the top foot, don’t push off the back.'],
  ['Bodyweight Squat', 'Legs', 'Quads·Glutes', 'W', 60, 'air squat,squat bodyweight', 'Hips below the knees, heels down.'],
  ['Jump Squat', 'Legs', 'Quads·Glutes·Calves', 'W', 75, 'squat jump', 'Land soft and go straight into the next rep.'],
  ['Sissy Squat', 'Legs', 'Quads', 'W', 75, 'sissy', 'Knees forward, hips stay extended.'],
  ['Pistol Squat', 'Legs', 'Quads·Glutes·Core', 'W', 90, 'single leg squat,pistol', 'Free leg out front, sit all the way down.'],
  ['Wall Sit', 'Legs', 'Quads', 'W', 60, 'wall squat', 'Thighs parallel, back flat on the wall.', 'time'],
  ['Leg Extension', 'Legs', 'Quads', 'M', 60, 'quad extension,leg extensions', 'Pause at full extension, slow down.'],
  ['Single-Leg Extension', 'Legs', 'Quads', 'M', 60, 'one leg extension', 'Lock out and hold one second.'],
  ['Lying Leg Curl', 'Legs', 'Hamstrings', 'M', 60, 'leg curl,hamstring curl,prone leg curl', 'Hips pressed into the pad, curl to the glutes.'],
  ['Seated Leg Curl', 'Legs', 'Hamstrings', 'M', 60, 'seated hamstring curl', 'Lean forward slightly for a deeper stretch.'],
  ['Standing Leg Curl', 'Legs', 'Hamstrings', 'M', 60, 'single leg curl', 'Hips still, curl the heel up.'],
  ['Nordic Curl', 'Legs', 'Hamstrings', 'W', 90, 'nordic hamstring curl,nordics', 'Lower as slowly as possible, push back up.'],
  ['Romanian Deadlift', 'Legs', 'Hamstrings·Glutes·Lower back', 'B', 120, 'rdl,romanian,romanian dl', 'Soft knees, push hips back until the hamstrings stop you.'],
  ['Dumbbell Romanian Deadlift', 'Legs', 'Hamstrings·Glutes', 'D', 90, 'db rdl', 'Dumbbells slide down the thighs, flat back.'],
  ['Stiff-Leg Deadlift', 'Legs', 'Hamstrings·Lower back·Glutes', 'B', 120, 'sldl,stiff leg deadlift', 'Knees nearly locked, hinge from the floor.'],
  ['Single-Leg Romanian Deadlift', 'Legs', 'Hamstrings·Glutes', 'D', 75, 'single leg rdl,sl rdl', 'Hips square, back leg in line with the torso.'],
  ['Trap Bar Deadlift', 'Legs', 'Quads·Glutes·Back', 'B', 180, 'hex bar deadlift,trap bar', 'Stand in the centre, push through the floor.'],
  ['Adductor Machine', 'Legs', 'Adductors', 'M', 60, 'hip adduction,inner thigh machine,adduction', 'Squeeze in, control the return.'],
  ['Copenhagen Plank', 'Legs', 'Adductors·Core', 'W', 60, 'copenhagen', 'Top leg on the bench, lift the hips.', 'time'],
  ['Cossack Squat', 'Legs', 'Adductors·Quads·Glutes', 'W', 60, 'cossack', 'Shift side to side, straight leg toes up.'],
  ['Pendulum Squat', 'Legs', 'Quads·Glutes', 'M', 150, 'pendulum', 'Deep, controlled, back flat on the pad.'],
  ['Belt Squat', 'Legs', 'Quads·Glutes', 'M', 150, 'belt squat machine', 'Upright torso, load on the hips.'],

  // ---------- Glutes ----------
  ['Hip Thrust', 'Glutes', 'Glutes·Hamstrings', 'B', 120, 'barbell hip thrust,hip thrusts', 'Chin tucked, ribs down, lock out with the glutes.'],
  ['Machine Hip Thrust', 'Glutes', 'Glutes·Hamstrings', 'M', 90, 'hip thrust machine', 'Pause at the top every rep.'],
  ['Single-Leg Hip Thrust', 'Glutes', 'Glutes', 'W', 60, 'one leg hip thrust', 'Drive through the planted heel.'],
  ['Glute Bridge', 'Glutes', 'Glutes·Hamstrings', 'W', 60, 'bridge,glute bridges', 'Feet close, squeeze the glutes at the top.'],
  ['Barbell Glute Bridge', 'Glutes', 'Glutes·Hamstrings', 'B', 90, 'bb glute bridge', 'Short range, hard squeeze.'],
  ['Cable Pull-Through', 'Glutes', 'Glutes·Hamstrings', 'C', 75, 'pull through', 'Face away from the stack, hinge and snap the hips.'],
  ['Cable Kickback (Glute)', 'Glutes', 'Glutes', 'C', 60, 'glute kickback,cable glute kickback', 'Kick back and slightly out, no lower-back arch.'],
  ['Hip Abduction Machine', 'Glutes', 'Glute medius', 'M', 60, 'abductor machine,hip abduction,outer thigh machine', 'Lean forward slightly, push the pads out.'],
  ['Banded Lateral Walk', 'Glutes', 'Glute medius', 'W', 45, 'monster walk,band walk', 'Stay low, small steps, knees out.'],
  ['Frog Pump', 'Glutes', 'Glutes', 'W', 45, 'frog pumps', 'Soles together, short fast bridges.'],
  ['Sumo Squat', 'Glutes', 'Glutes·Adductors·Quads', 'D', 75, 'sumo goblet squat,plie squat', 'Wide stance, toes out, dumbbell hangs between the legs.'],
  ['Kettlebell Swing', 'Glutes', 'Glutes·Hamstrings·Core', 'K', 75, 'kb swing,swing,russian swing', 'Hinge, snap the hips, the bell floats to chest height.'],
  ['Donkey Kick', 'Glutes', 'Glutes', 'W', 45, 'donkey kicks', 'On all fours, press the heel to the ceiling.'],
  ['45° Hip Extension', 'Glutes', 'Glutes·Hamstrings', 'W', 60, 'glute focused back extension', 'Round the upper back slightly, squeeze the glutes up.'],

  // ---------- Calves ----------
  ['Standing Calf Raise', 'Calves', 'Calves (gastrocnemius)', 'M', 60, 'calf raise,calf raises,standing calf machine', 'Full stretch at the bottom, pause at the top.'],
  ['Seated Calf Raise', 'Calves', 'Calves (soleus)', 'M', 60, 'seated calf', 'Knees bent, slow full range.'],
  ['Leg Press Calf Raise', 'Calves', 'Calves', 'M', 60, 'calf press', 'Balls of the feet on the edge, knees soft.'],
  ['Smith Machine Calf Raise', 'Calves', 'Calves', 'M', 60, 'smith calf raise', 'Stand on a plate for more range.'],
  ['Single-Leg Calf Raise', 'Calves', 'Calves', 'D', 45, 'one leg calf raise', 'Hold a dumbbell, slow down, pause up.'],
  ['Bodyweight Calf Raise', 'Calves', 'Calves', 'W', 45, 'calf raise bodyweight', 'Rise as high as possible, lower slowly.'],
  ['Donkey Calf Raise', 'Calves', 'Calves (gastrocnemius)', 'M', 60, 'donkey calf', 'Hinged forward, deep stretch.'],
  ['Tibialis Raise', 'Calves', 'Tibialis', 'W', 45, 'tib raise,tibia raise', 'Back against a wall, lift the toes.'],

  // ---------- Core ----------
  ['Plank', 'Core', 'Abs·Obliques', 'W', 45, 'front plank,planks', 'Squeeze glutes and abs, straight line.', 'time'],
  ['Side Plank', 'Core', 'Obliques', 'W', 45, 'side planks', 'Hips high, shoulder over the elbow.', 'time'],
  ['Hollow Hold', 'Core', 'Abs', 'W', 45, 'hollow body hold', 'Lower back pressed flat, arms and legs low.', 'time'],
  ['L-Sit', 'Core', 'Abs·Hip flexors', 'W', 60, 'lsit', 'Legs straight out, shoulders pushed down.', 'time'],
  ['Crunch', 'Core', 'Abs', 'W', 45, 'crunches,sit up crunch', 'Curl the ribs to the hips, small range.'],
  ['Sit-Up', 'Core', 'Abs·Hip flexors', 'W', 45, 'situp,sit ups', 'Arms crossed, come all the way up.'],
  ['Decline Sit-Up', 'Core', 'Abs·Hip flexors', 'W', 60, 'decline situp', 'Feet hooked, lower under control.'],
  ['Cable Crunch', 'Core', 'Abs', 'C', 60, 'kneeling cable crunch,rope crunch', 'Kneel, crunch the elbows to the knees, hips still.'],
  ['Machine Crunch', 'Core', 'Abs', 'M', 60, 'ab crunch machine', 'Exhale and curl, don’t pull with the arms.'],
  ['Hanging Leg Raise', 'Core', 'Abs·Hip flexors', 'W', 60, 'hanging leg raises,leg raise', 'No swinging, curl the pelvis up at the top.'],
  ['Hanging Knee Raise', 'Core', 'Abs·Hip flexors', 'W', 60, 'knee raise,hanging knee raises', 'Knees to chest, lower slowly.'],
  ['Captain’s Chair Leg Raise', 'Core', 'Abs·Hip flexors', 'M', 60, 'captains chair,vkr', 'Back on the pad, knees up to the chest.'],
  ['Lying Leg Raise', 'Core', 'Lower abs·Hip flexors', 'W', 45, 'leg raises lying', 'Lower back flat, legs down slowly.'],
  ['Ab Wheel Rollout', 'Core', 'Abs·Lats', 'W', 60, 'ab wheel,rollout,ab roller', 'Ribs down, roll out only as far as you can hold.'],
  ['Russian Twist', 'Core', 'Obliques·Abs', 'W', 45, 'russian twists', 'Lean back, rotate the shoulders, not just the arms.'],
  ['Bicycle Crunch', 'Core', 'Obliques·Abs', 'W', 45, 'bicycle crunches', 'Slow, elbow toward the opposite knee.'],
  ['Dead Bug', 'Core', 'Abs', 'W', 45, 'deadbug', 'Lower back glued to the floor, opposite arm and leg.'],
  ['Pallof Press', 'Core', 'Obliques·Abs', 'C', 45, 'pallof', 'Press out and resist the cable’s pull.'],
  ['Cable Woodchopper', 'Core', 'Obliques·Abs', 'C', 45, 'woodchop,woodchopper', 'Rotate through the trunk, arms stay long.'],
  ['Mountain Climber', 'Core', 'Abs·Hip flexors·Shoulders', 'W', 45, 'mountain climbers', 'Hips level, drive the knees fast.', 'time'],
  ['V-Up', 'Core', 'Abs', 'W', 45, 'v ups,vup', 'Touch hands to feet at the top.'],
  ['Toes-to-Bar', 'Core', 'Abs·Lats', 'W', 75, 'ttb,toes to bar', 'Kip-free, toes touch the bar.'],
  ['Dragon Flag', 'Core', 'Abs·Lats', 'W', 90, 'dragonflag', 'Body rigid from shoulders to toes, lower slowly.'],
  ['Weighted Plank', 'Core', 'Abs·Obliques', 'W', 60, 'plate plank', 'Plate on the upper back, same straight line.', 'time'],
  ['Suitcase Carry', 'Core', 'Obliques·Grip', 'D', 60, 'single arm carry', 'One heavy weight, don’t lean.', 'time'],
  ['Bird Dog', 'Core', 'Lower back·Abs·Glutes', 'W', 45, 'birddog', 'Reach long, hips stay level.'],

  // ---------- Cardio ----------
  ['Treadmill Run', 'Cardio', 'Cardio·Legs', 'M', 0, 'running,run,treadmill', 'Log minutes as seconds held.', 'time'],
  ['Incline Walk', 'Cardio', 'Cardio·Glutes·Calves', 'M', 0, 'incline treadmill walk,12-3-30', 'Don’t hold the rails.', 'time'],
  ['Stationary Bike', 'Cardio', 'Cardio·Quads', 'M', 0, 'bike,cycling,exercise bike', 'Steady cadence.', 'time'],
  ['Rowing Machine', 'Cardio', 'Cardio·Back·Legs', 'M', 0, 'rower,erg,rowing', 'Legs, then hips, then arms.', 'time'],
  ['Elliptical', 'Cardio', 'Cardio', 'M', 0, 'cross trainer', 'Upright posture.', 'time'],
  ['Stair Climber', 'Cardio', 'Cardio·Glutes·Quads', 'M', 0, 'stairmaster,stair master', 'Light hands on the rail only.', 'time'],
  ['Jump Rope', 'Cardio', 'Cardio·Calves', 'W', 60, 'skipping,skip rope', 'Small jumps, wrists turn the rope.', 'time'],
  ['Assault Bike', 'Cardio', 'Cardio·Full body', 'M', 90, 'air bike,airdyne', 'Push and pull the arms with the legs.', 'time'],
  ['Battle Ropes', 'Cardio', 'Cardio·Shoulders', 'W', 60, 'battle rope', 'Athletic stance, fast waves.', 'time'],
  ['Sled Push', 'Cardio', 'Quads·Glutes·Cardio', 'M', 120, 'prowler push,sled', 'Low angle, drive through the balls of the feet.', 'time'],
  ['Jumping Jack', 'Cardio', 'Cardio', 'W', 30, 'jumping jacks,star jumps', 'Land soft.', 'time'],
  ['Box Jump', 'Cardio', 'Quads·Glutes·Calves', 'W', 90, 'box jumps', 'Step down, don’t jump down.'],
  ['Burpee', 'Cardio', 'Full body·Cardio', 'W', 60, 'burpees', 'Chest to the floor, jump at the top.'],

  // ---------- Full body ----------
  ['Power Clean', 'Full body', 'Traps·Glutes·Quads·Back', 'B', 150, 'clean,power cleans', 'Push the floor, extend, pull under, catch on the shoulders.'],
  ['Hang Clean', 'Full body', 'Traps·Glutes·Quads', 'B', 150, 'hang power clean', 'Start above the knee, explode with the hips.'],
  ['Clean and Jerk', 'Full body', 'Full body', 'B', 180, 'c&j', 'Clean to the shoulders, dip, drive and split.'],
  ['Snatch', 'Full body', 'Full body', 'B', 180, 'power snatch', 'Wide grip, one motion floor to overhead.'],
  ['Thruster', 'Full body', 'Quads·Shoulders·Glutes', 'B', 120, 'thrusters,barbell thruster', 'Front squat into a press in one move.'],
  ['Dumbbell Thruster', 'Full body', 'Quads·Shoulders', 'D', 90, 'db thruster', 'Squat, drive up, press overhead.'],
  ['Kettlebell Clean', 'Full body', 'Glutes·Shoulders·Grip', 'K', 75, 'kb clean', 'Bell rolls around the wrist, no flipping.'],
  ['Kettlebell Snatch', 'Full body', 'Glutes·Shoulders·Grip', 'K', 90, 'kb snatch', 'Hike, swing, punch through at the top.'],
  ['Turkish Get-Up', 'Full body', 'Shoulders·Core·Glutes', 'K', 90, 'tgu,get up', 'Eyes on the bell the whole way.'],
  ['Kettlebell Goblet Squat', 'Legs', 'Quads·Glutes·Core', 'K', 75, 'kb goblet squat', 'Hold by the horns, sit tall.'],
  ['Kettlebell Deadlift', 'Legs', 'Glutes·Hamstrings·Back', 'K', 90, 'kb deadlift', 'Bell between the feet, hinge and stand.'],
  ['Kettlebell Press', 'Shoulders', 'Front delts·Triceps', 'K', 75, 'kb press', 'Rack position, press with the wrist straight.'],
  ['Kettlebell Row', 'Lats', 'Lats·Upper back', 'K', 75, 'kb row', 'Pull the bell to the hip.'],
  ['Man Maker', 'Full body', 'Full body', 'D', 90, 'manmaker', 'Push-up, row each arm, clean, press.'],
  ['Bear Crawl', 'Full body', 'Shoulders·Core·Quads', 'W', 60, 'bear crawls', 'Knees an inch off the floor, opposite hand and foot.', 'time'],
  ['Wall Ball', 'Full body', 'Quads·Shoulders·Cardio', 'W', 75, 'wall balls', 'Squat deep, throw to the target.'],
  ['Devil Press', 'Full body', 'Full body', 'D', 90, 'devils press', 'Burpee on the dumbbells, swing them overhead.'],
  ['Medicine Ball Slam', 'Full body', 'Core·Lats·Shoulders', 'W', 60, 'ball slam,slam ball', 'Reach high, slam with the whole body.'],

  // ---------- More of what people train (6.0) ----------
  // Chest
  ['Dumbbell Squeeze Press', 'Chest', 'Chest·Triceps', 'D', 90, 'squeeze press,crush press', 'Press the dumbbells together hard the whole rep.'],
  ['Cable Chest Press', 'Chest', 'Chest·Triceps·Front delts', 'C', 90, 'standing cable press,cable press', 'Stagger the feet, press forward and slightly together.'],
  ['Plate-Loaded Chest Press', 'Chest', 'Chest·Triceps·Front delts', 'M', 120, 'hammer strength chest press,plate loaded press', 'Handles at mid-chest, press without the shoulders rolling forward.'],
  ['Dumbbell Floor Press', 'Chest', 'Chest·Triceps', 'D', 90, 'db floor press', 'Upper arms rest on the floor for a beat, then press.'],
  ['Assisted Dip', 'Chest', 'Lower chest·Triceps·Front delts', 'M', 90, 'assisted dip machine,machine dip', 'More assistance weight makes it easier. Lower until the shoulders are level with the elbows.'],
  // Back and lats
  ['Snatch-Grip Deadlift', 'Back', 'Upper back·Lower back·Glutes·Hamstrings', 'B', 180, 'wide grip deadlift', 'Very wide grip, hips lower than a normal deadlift, chest up.'],
  ['Deficit Deadlift', 'Back', 'Lower back·Glutes·Hamstrings·Quads', 'B', 180, 'deficit pull', 'Stand on a 2–5 cm plate. Same setup as a deadlift, longer pull.'],
  ['Smith Machine Row', 'Back', 'Upper back·Lats·Rear delts·Biceps', 'M', 90, 'smith row', 'Hinge to about 45° and pull the bar to the belly button.'],
  ['Cable Shrug', 'Back', 'Traps', 'C', 60, 'cable shrugs', 'Shoulders straight up to the ears, pause, lower slowly.'],
  ['Machine Shrug', 'Back', 'Traps', 'M', 60, 'shrug machine', 'Straight up and down, no rolling the shoulders.'],
  ['Reverse Hyperextension', 'Back', 'Lower back·Glutes·Hamstrings', 'M', 90, 'reverse hyper', 'Hips on the pad edge, swing the legs up to body level with the glutes.'],
  ['Wide-Grip Pull-Up', 'Lats', 'Lats·Upper back·Biceps', 'W', 120, 'wide pull up,wide grip pullup', 'Hands well outside the shoulders, pull the chest toward the bar.'],
  ['Machine Pullover', 'Lats', 'Lats·Chest', 'M', 75, 'pullover machine', 'Arms nearly straight, sweep the pad down to the stomach.'],
  ['Scapular Pull-Up', 'Lats', 'Lats·Lower traps', 'W', 60, 'scap pull up,scapula pull', 'From a dead hang, pull the shoulder blades down without bending the arms.'],
  // Shoulders
  ['Cable Y-Raise', 'Shoulders', 'Side delts·Lower traps', 'C', 60, 'cable y raise', 'Cross the cables, raise the hands up and out into a Y.'],
  ['Dumbbell Upright Row', 'Shoulders', 'Side delts·Traps', 'D', 75, 'db upright row', 'Pull the elbows up to shoulder height, not higher.'],
  ['Band Pull-Apart', 'Shoulders', 'Rear delts·Upper back', 'W', 45, 'pull apart,band pull apart', 'Arms straight at shoulder height, pull the band to the chest.'],
  // Arms
  ['Cable Preacher Curl', 'Biceps', 'Biceps', 'C', 60, 'preacher cable curl', 'Upper arms flat on the pad, curl without lifting the elbows.'],
  ['Machine Bicep Curl', 'Biceps', 'Biceps', 'M', 60, 'biceps curl machine,machine curl', 'Elbows on the pad’s pivot line, squeeze at the top.'],
  ['Cross-Body Hammer Curl', 'Biceps', 'Brachialis·Biceps·Forearms', 'D', 60, 'cross body curl,pinwheel curl', 'Thumb up, curl toward the opposite shoulder.'],
  ['Incline Hammer Curl', 'Biceps', 'Brachialis·Biceps', 'D', 60, 'incline neutral curl', 'Arms hang behind the body on the incline, thumbs up.'],
  ['Single-Arm Cable Pushdown', 'Triceps', 'Triceps', 'C', 60, 'one arm pushdown,single arm pushdown', 'Elbow pinned to the side, straighten the arm fully.'],
  ['Cable Skull Crusher', 'Triceps', 'Triceps', 'C', 60, 'cable lying extension', 'Lie facing away from the low pulley, bend only at the elbows.'],
  // Legs and glutes
  ['Smith Machine Split Squat', 'Legs', 'Quads·Glutes', 'M', 90, 'smith split squat', 'Front foot forward of the bar, drop the back knee straight down.'],
  ['Curtsy Lunge', 'Glutes', 'Glutes·Quads·Adductors', 'D', 75, 'curtsey lunge', 'Step back and across behind the front leg, hips square.'],
  ['Lateral Lunge', 'Legs', 'Adductors·Quads·Glutes', 'D', 75, 'side lunge', 'Step wide, sit back into one hip, the other leg stays straight.'],
  ['Glute-Ham Raise', 'Legs', 'Hamstrings·Glutes·Calves', 'M', 120, 'ghr,glute ham raise', 'Knees on the pad, lower the body forward and pull back up with the hamstrings.'],
  ['Zercher Squat', 'Legs', 'Quads·Glutes·Upper back·Core', 'B', 150, 'zercher', 'Bar in the crooks of the elbows, stay tall as you squat.'],
  ['Overhead Squat', 'Legs', 'Quads·Glutes·Shoulders·Core', 'B', 150, 'ohs', 'Bar locked out overhead with a wide grip, squat keeping it over the midfoot.'],
  ['Landmine Squat', 'Legs', 'Quads·Glutes', 'B', 90, 'landmine goblet squat', 'Hold the bar end at the chest, sit straight down.'],
  ['Reverse Nordic', 'Legs', 'Quads', 'W', 75, 'reverse nordic curl', 'Kneel tall and lean back as one straight line from knees to head.'],
  ['Smith Machine Romanian Deadlift', 'Legs', 'Hamstrings·Glutes', 'M', 120, 'smith rdl', 'Hips go straight back, bar slides down the thighs.'],
  ['B-Stance Hip Thrust', 'Glutes', 'Glutes·Hamstrings', 'B', 90, 'b stance hip thrust,kickstand hip thrust', 'Most of the weight on the front leg, the back toes only balance.'],
  ['Glute Kickback Machine', 'Glutes', 'Glutes', 'M', 60, 'kickback machine,glute kickback machine', 'Push the pad back with the heel, don’t arch the lower back.'],
  ['Smith Machine Hip Thrust', 'Glutes', 'Glutes·Hamstrings', 'M', 90, 'smith hip thrust', 'Upper back on the bench, drive the hips up until the body is flat.'],
  ['Clamshell', 'Glutes', 'Glutes', 'W', 45, 'clam,clams', 'Lie on your side, knees bent, open the top knee without rolling back.'],
  ['Fire Hydrant', 'Glutes', 'Glutes', 'W', 45, 'fire hydrants', 'On hands and knees, lift one bent leg out to the side.'],
  ['Seated Dumbbell Calf Raise', 'Calves', 'Calves', 'D', 60, 'seated db calf raise', 'Dumbbells on the knees, balls of the feet on a plate, full stretch.'],
  // Core
  ['Reverse Crunch', 'Core', 'Lower abs', 'W', 45, 'reverse crunches', 'Curl the hips off the floor toward the ribs, lower slowly.'],
  ['Flutter Kick', 'Core', 'Lower abs·Hip flexors', 'W', 45, 'flutter kicks', 'Lower back pressed down, small fast kicks. Log the seconds.', 'time'],
  ['Plank Shoulder Tap', 'Core', 'Core·Shoulders', 'W', 45, 'shoulder taps', 'High plank, tap the opposite shoulder without the hips rocking.'],
  ['Hanging Windshield Wiper', 'Core', 'Obliques·Abs', 'W', 75, 'windshield wipers', 'Legs up to the bar, swing them side to side under control.'],
  ['Landmine Rotation', 'Core', 'Obliques·Abs·Shoulders', 'B', 60, 'landmine twist,landmine rainbow', 'Arms long, rotate the bar from hip to hip with the hips turning.'],
  ['Heel Tap', 'Core', 'Obliques', 'W', 45, 'heel taps,heel touch', 'Shoulders slightly off the floor, reach side to side to the heels.'],
  // Forearms
  ['Behind-the-Back Wrist Curl', 'Forearms', 'Forearms', 'B', 60, 'behind back wrist curl', 'Bar behind you, let it roll to the fingers, curl it back up.'],
  ['Towel Hang', 'Forearms', 'Forearms·Grip', 'W', 60, 'towel grip hang', 'Hang from two towels over the bar. Log the seconds.', 'time'],
  // Cardio and conditioning
  ['Outdoor Run', 'Cardio', 'Cardio·Legs', 'W', 0, 'jog,jogging,running outside', 'Log minutes as seconds held.', 'time'],
  ['Walking', 'Cardio', 'Cardio·Legs', 'W', 0, 'walk,steps', 'Log minutes as seconds held.', 'time'],
  ['Swimming', 'Cardio', 'Cardio·Full body', 'W', 0, 'swim,laps', 'Log minutes as seconds held.', 'time'],
  ['High Knees', 'Cardio', 'Cardio·Hip flexors·Calves', 'W', 30, 'high knee', 'Drive the knees to hip height, stay on the balls of the feet.', 'time'],
  ['Shadow Boxing', 'Cardio', 'Cardio·Shoulders', 'W', 30, 'shadowboxing,boxing', 'Hands up, punch in combinations, keep moving the feet.', 'time'],
  ['Ski Erg', 'Cardio', 'Cardio·Lats·Triceps·Core', 'M', 0, 'skierg,ski machine', 'Hinge and pull the handles down past the hips.', 'time'],
  ['Dumbbell Snatch', 'Full body', 'Glutes·Hamstrings·Shoulders·Traps', 'D', 90, 'db snatch,single arm snatch', 'Dumbbell from between the feet to overhead in one fast move.'],
  ['Kettlebell Thruster', 'Full body', 'Quads·Glutes·Shoulders', 'K', 90, 'kb thruster', 'Front squat and drive straight into a press.'],
];

// Short how-to notes for the lifts people most often need help with.
const HOW: Record<string, string> = {
  'bench-press':
    'Eyes under the bar. Squeeze the shoulder blades together and down, feet planted. Unrack, lower the bar to the lower chest with elbows about 45° from the body, touch, and press back up over the shoulders.',
  squat:
    'Bar on the upper back, hands just outside the shoulders. Take a big breath, brace, and sit down between your hips until the hip crease is below the knee. Knees follow the toes. Stand up keeping the chest and hips rising together.',
  deadlift:
    'Feet hip-width, bar over the middle of the foot. Hinge down, grip just outside the legs, shins touch the bar. Flatten the back, take the slack out of the bar, then push the floor away. Lock out with the hips, don’t lean back.',
  'overhead-press':
    'Bar on the front of the shoulders, grip just outside them. Squeeze glutes, ribs down. Press straight up, moving the head back then through as the bar passes the face. Finish with the bar over the middle of the foot.',
  'barbell-row':
    'Hinge until the torso is about 45°, back flat. Pull the bar to the belly button, elbows going back past the body. Lower until the arms are straight without letting the back round.',
  'pull-up':
    'Grip slightly wider than the shoulders. Start from a dead hang, pull the shoulder blades down, then pull until the chin clears the bar. Lower to a full hang every rep.',
  'romanian-deadlift':
    'Stand tall holding the bar. Soften the knees, push the hips straight back, and slide the bar down the thighs. Stop when the hamstrings won’t let the hips go further back, usually mid-shin. Drive the hips forward to stand.',
  'hip-thrust':
    'Upper back on a bench edge, bar padded over the hips. Feet flat, shins vertical at the top. Tuck the chin, keep the ribs down, and drive the hips up until the body is flat. Pause and lower.',
  'leg-press':
    'Feet shoulder-width in the middle of the platform. Lower until the knees are near the chest without the lower back peeling off the pad. Press back up without locking the knees hard.',
  'lat-pulldown':
    'Thighs locked under the pads. Grip slightly wider than the shoulders, lean back a little, and pull the bar to the upper chest by driving the elbows down. Let the arms straighten fully at the top.',
  'dumbbell-bench-press':
    'Kick the dumbbells up off the thighs as you lie back. Press with the dumbbells over the lower chest, elbows slightly tucked. Lower until you feel a stretch in the chest.',
  'lateral-raise':
    'Slight bend in the elbows, lean very slightly forward. Raise the dumbbells out to the sides, leading with the elbows, until they reach shoulder height. Lower slower than you lifted.',
  'push-up':
    'Hands slightly wider than the shoulders, body straight from head to heels. Lower until the chest is about a fist from the floor, elbows at about 45°, then push back up.',
  plank: 'Forearms on the floor, elbows under the shoulders. Squeeze glutes and brace the stomach so the body is a straight line. Breathe; stop when the hips start to sag.',
  'bulgarian-split-squat':
    'Back foot laces-down on a bench, front foot far enough forward that the heel stays down. Lower straight down until the back knee nearly touches the floor, then drive up through the front foot.',
  'neck-isometric-hold':
    'Sit or stand tall. Put a hand on your forehead and press your head into it while the hand stops any movement; build to a firm push over 2 seconds and hold. Repeat with the hand on the back of the head and on each side. Never push hard enough to strain or shake.',
  'neck-flexion':
    'Lie face up on a bench with the head and neck off the end. Start with no weight; later rest a light plate on a folded towel on the forehead, held with both hands. Lower the head back gently, then bring the chin toward the chest. Slow both ways, no jerking. Stop if you feel pain, tingling or dizziness.',
  'neck-extension':
    'Lie face down on a bench with the head off the end (or use a neck harness, standing and leaning forward). Let the head lower slowly, then lift it back until the neck is level with the body, not past it. Start with no weight and add very small jumps. Stop if you feel pain, tingling or dizziness.',
  'lateral-neck-flexion':
    'Lie on your side on a bench with the head off the end. Lower the ear toward the bench side slowly, then lift it toward the top shoulder. Start with no weight; later hold a light plate on a towel against the side of the head. Do both sides.',
  'push-up-plus':
    'Start in the top of a push-up (or on the knees). Keep the arms straight, let the chest sink a little between the shoulder blades, then push the floor away so the upper back rounds slightly and the shoulder blades spread. That last push is the rep.',
  'wrist-curl':
    'Sit with your forearms on your thighs or a bench, palms up, wrists just past the edge. Let the dumbbell roll down to the fingertips, then curl it back up using only the wrist. The forearms stay down the whole time.',
  'reverse-wrist-curl':
    'Same set-up as a wrist curl but palms down. Let the knuckles drop toward the floor, then lift them as high as you can using only the wrist. Go light: these muscles are small.',
  'reverse-curl':
    'Hold the bar with an overhand grip, hands shoulder-width. Elbows at your sides, curl the bar up without letting the wrists bend back. Lower slowly until the arms are straight.',
  'dead-hang':
    'Grip a pull-up bar with the hands shoulder-width, thumbs around the bar. Lift the feet and hang with straight arms, shoulders gently pulled down rather than shrugged up to the ears. Breathe and hold. Step down before the grip gives out.',
  'standing-calf-raise':
    'On a calf machine, or standing on a step holding a dumbbell and a rail. Balls of the feet on the edge, heels hanging off. Lower the heels until the calves are fully stretched and pause, then rise as high as you can and pause again. No bouncing.',
  'seated-calf-raise':
    'Sit with the pad (or a heavy dumbbell on a towel) on your lower thighs, balls of the feet on the platform or a plate. Let the heels sink all the way down, then push up onto the toes as high as you can. Slow, full range: this works the deep calf muscle.',
  'single-leg-calf-raise':
    'Stand on one foot on the edge of a step, a hand on a wall or rail, the other foot tucked behind. Lower the heel below the step for a full stretch, then rise as high as you can and pause. Finish one leg, then the other. Hold a dumbbell when it gets easy.',
  'tibialis-raise':
    'Stand with your back and hips against a wall, heels about a foot in front of you, legs straight. Keeping the heels down, lift the toes and the front of the feet as high as you can, then lower them slowly without slapping the floor.',
  'reverse-fly':
    'Hinge forward until the chest is nearly parallel to the floor, back flat, a light dumbbell in each hand hanging below the shoulders. With a slight bend in the elbows, raise the arms out to the sides until they line up with the body. Squeeze the back of the shoulders, then lower slowly.',
  'external-rotation':
    'Stand side-on to a cable at elbow height, holding the handle with the far hand. Elbow bent to 90° and pinned to your side (a rolled towel under it helps). Rotate the hand outward, away from your stomach, as far as it goes without the elbow leaving your side. Return slowly. Go very light.',
  'y-raise':
    'Lie chest-down on an incline bench, or stand bent slightly forward, a light dumbbell in each hand, thumbs up. Raise the arms up and out into a Y, in line with your ears, keeping the shoulders down away from the ears. Pause at the top, lower slowly.',
  'side-plank':
    'Lie on your side, elbow under the shoulder, forearm on the floor, legs stacked. Lift the hips until the body is a straight line from head to feet. Hold without letting the hips sag or roll forward, then switch sides. Bend the knees to make it easier.',
  'pallof-press':
    'Stand side-on to a cable or band at chest height, feet shoulder-width, holding the handle at the middle of your chest with both hands. Press it straight out in front, hold for a breath while the cable tries to twist you, then bring it back. The hips and shoulders stay square the whole time. Do both sides.',
  'face-pull':
    'Rope at upper-chest to face height. Pull the rope toward the eyes, separating the hands and turning the thumbs back. Elbows stay high. Hold a moment, return slowly.',
};

function build(): Exercise[] {
  const seen = new Set<string>();
  const out: Exercise[] = [];
  for (const [name, section, muscles, eq, rest, aliases, cue, mode] of ROWS) {
    const id = slug(name);
    if (seen.has(id)) throw new Error('Duplicate exercise id ' + id);
    seen.add(id);
    out.push({
      id,
      name,
      section,
      muscles: muscles.split('·'),
      equipment: EQ[eq],
      rest,
      mode: mode ?? 'reps',
      aliases: aliases ? aliases.split(',').map((a) => a.trim()) : [],
      cue,
      how: HOW[id] ?? HOW_MORE[id],
    });
  }
  return out;
}

export const CATALOGUE: Exercise[] = build();
export const CATALOGUE_BY_ID: Map<string, Exercise> = new Map(CATALOGUE.map((e) => [e.id, e]));

/**
 * Every exercise you can pick: the catalogue plus your own, without deleted ones and without a
 * custom exercise that has since become a catalogue entry of the same name (no duplicates).
 */
export function exercisePool(custom: Exercise[]): Exercise[] {
  return [...CATALOGUE, ...custom.filter((e) => !(e as { deleted?: boolean }).deleted && !CATALOGUE_BY_ID.has(e.id))];
}

export const SECTIONS = ['All', 'Chest', 'Back', 'Lats', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Neck', 'Legs', 'Glutes', 'Calves', 'Core', 'Cardio', 'Full body'] as const;

export const LOWER_BODY: Section[] = ['Legs', 'Glutes', 'Calves'];

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Search by name, alias and muscle. Exact/prefix name matches rank first. */
export function searchExercises(list: Exercise[], query: string, section: string = 'All'): Exercise[] {
  const q = norm(query);
  const pool = section === 'All' ? list : list.filter((e) => e.section === section);
  if (!q) return [...pool].sort((a, b) => a.name.localeCompare(b.name));
  const words = q.split(' ');
  const scored: [Exercise, number][] = [];
  for (const e of pool) {
    const name = norm(e.name);
    const aliases = e.aliases.map(norm);
    const muscles = e.muscles.map(norm).join(' ');
    let score = 0;
    if (name === q || aliases.includes(q)) score = 100;
    else if (name.startsWith(q)) score = 80;
    else if (aliases.some((a) => a.startsWith(q))) score = 70;
    else if (words.every((w) => name.includes(w))) score = 60;
    else if (aliases.some((a) => words.every((w) => a.includes(w)))) score = 50;
    else if (words.every((w) => muscles.includes(w) || norm(e.section).includes(w))) score = 30;
    else if (words.every((w) => (name + ' ' + aliases.join(' ') + ' ' + muscles + ' ' + e.equipment).includes(w))) score = 20;
    if (score) scored.push([e, score]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map((s) => s[0]);
}

/** Make a custom exercise from a typed name. Same name as a catalogue entry → returns that entry. */
/** A name reduced to its words, singular: "Diamond Push-ups" and "diamond push up" read the same. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length >= 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
    .join(' ');
}

/** The exercise already in the pool under this name or one of its aliases, if there is one. */
export function findByName(pool: Exercise[], name: string): Exercise | null {
  const k = nameKey(name);
  if (!k) return null;
  return pool.find((e) => nameKey(e.name) === k || e.aliases.some((a) => nameKey(a) === k)) ?? null;
}

export function customExercise(name: string, section: Section = 'Full body', equipment: Equipment = 'barbell', mode: Mode = 'reps'): Exercise {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  const id = slug(clean);
  const existing = CATALOGUE_BY_ID.get(id);
  if (existing) return existing;
  return { id, name: clean, section, muscles: [section], equipment, rest: 90, mode, aliases: [], custom: true };
}

/**
 * Exercises like this one, for when the machine is taken: same muscle group, the same main
 * muscle first, the same kind (timed or reps), and nothing already in the session.
 */
export function similarExercises(ex: Exercise, all: Exercise[], have: Set<string>, n = 8): Exercise[] {
  const main = ex.muscles[0]?.toLowerCase();
  // the same movement reads the same: "Bench Press" → "Dumbbell Bench Press" before "Cable Fly"
  const GEAR = /^(barbell|dumbbell|cable|machine|smith|kettlebell|weighted|assisted|seated|standing)$/;
  const words = (n: string) => new Set(n.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !GEAR.test(w)));
  const mine = words(ex.name);
  const shared = (e: Exercise) => [...words(e.name)].filter((w) => mine.has(w)).length;
  const score = (e: Exercise) => (e.muscles[0]?.toLowerCase() === main ? 3 : 0) + (e.section === ex.section ? 2 : 0) + Math.min(2, shared(e)) * 1.5 + (e.equipment !== ex.equipment ? 0.5 : 0) - (e.equipment === 'bodyweight' && ex.equipment !== 'bodyweight' ? 2 : 0);
  return all
    .filter((e) => e.id !== ex.id && !have.has(e.id) && (e.section === ex.section || e.muscles[0]?.toLowerCase() === main) && e.mode === ex.mode)
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
    .slice(0, n);
}
