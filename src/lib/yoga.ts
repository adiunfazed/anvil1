/**
 * Yoga: classical asanas from the Hatha yoga tradition, each with its Sanskrit and English name,
 * a posture diagram (src/lib/poses.ts), how to get into it, the breath, what it does and who
 * should leave it out. Plus Surya Namaskar, the 12-step sun salutation, as a guided sequence.
 */
export type YogaGroup = 'Standing' | 'Seated and kneeling' | 'On your front' | 'On your back';

export interface Asana {
  id: string;
  sanskrit: string;
  english: string;
  group: YogaGroup;
  /** seconds to hold (each side when `sides`) */
  hold: number;
  sides: boolean;
  /** posture diagram id in POSES */
  pose: string;
  steps: string[];
  breath: string;
  benefits: string;
  avoid: string;
}

export const ASANAS: Asana[] = [
  // ---------- standing ----------
  {
    id: 'tadasana', sanskrit: 'Tadasana', english: 'Mountain pose', group: 'Standing', hold: 30, sides: false, pose: 'yoga-tadasana',
    steps: ['Stand with your feet together or hip-width apart, weight even across both feet.', 'Lift your kneecaps gently and lengthen your spine upward.', 'Relax your shoulders down, arms by your sides, palms facing in.', 'Keep your chin level and look straight ahead.'],
    breath: 'Breathe slowly and evenly through the nose.',
    benefits: 'Builds posture and balance; the starting point for every standing pose.',
    avoid: 'Low blood pressure or dizziness: stand with feet apart and near a wall.',
  },
  {
    id: 'vrikshasana', sanskrit: 'Vrikshasana', english: 'Tree pose', group: 'Standing', hold: 30, sides: true, pose: 'yoga-vrikshasana',
    steps: ['Stand in Tadasana and shift your weight onto your left foot.', 'Place your right sole on the inner left thigh or calf, never on the knee.', 'Join your palms at your chest, then raise them overhead.', 'Fix your gaze on one still point and stay tall.'],
    breath: 'Slow, steady breaths. If you wobble, breathe out and reset.',
    benefits: 'Improves balance and focus, strengthens the ankles, calves and thighs.',
    avoid: 'Vertigo, low blood pressure or a knee injury: keep a hand on a wall.',
  },
  {
    id: 'utkatasana', sanskrit: 'Utkatasana', english: 'Chair pose', group: 'Standing', hold: 30, sides: false, pose: 'yoga-utkatasana',
    steps: ['Stand with your feet together or hip-width apart.', 'Bend your knees and sit your hips back as if onto a chair.', 'Keep your weight in your heels and your knees behind your toes.', 'Raise your arms alongside your ears and lengthen your back.'],
    breath: 'Breathe in as you lift the arms, then breathe steadily.',
    benefits: 'Strengthens the thighs, glutes and back; builds heat and stamina.',
    avoid: 'Knee pain or low blood pressure: bend less and keep your hands at your chest.',
  },
  {
    id: 'trikonasana', sanskrit: 'Utthita Trikonasana', english: 'Triangle pose', group: 'Standing', hold: 30, sides: true, pose: 'yoga-trikonasana',
    steps: ['Step your feet about a leg-length apart. Turn the right foot out 90°, the left in slightly.', 'Raise your arms to shoulder height.', 'Reach right, then hinge at the hip and lower your right hand to the shin or ankle.', 'Stretch your left arm up and look at your left hand. Keep both legs straight.'],
    breath: 'Breathe out as you lower; breathe evenly while you hold.',
    benefits: 'Stretches the hamstrings, hips and sides of the body; strengthens the legs.',
    avoid: 'Low blood pressure or a neck injury: look ahead or down instead of up.',
  },
  {
    id: 'virabhadrasana-1', sanskrit: 'Virabhadrasana I', english: 'Warrior I', group: 'Standing', hold: 30, sides: true, pose: 'yoga-virabhadrasana-1',
    steps: ['Step your left foot back about a leg-length, toes turned out 45°.', 'Square your hips to the front.', 'Bend your right knee over the right ankle; keep the back leg straight.', 'Raise your arms overhead and lift your chest.'],
    breath: 'Breathe in as you reach up; keep the breath long and even.',
    benefits: 'Strengthens the legs and back, opens the hips and chest.',
    avoid: 'High blood pressure or heart trouble: keep your hands on your hips.',
  },
  {
    id: 'virabhadrasana-2', sanskrit: 'Virabhadrasana II', english: 'Warrior II', group: 'Standing', hold: 30, sides: true, pose: 'yoga-virabhadrasana-2',
    steps: ['Step your feet wide apart. Turn your right foot out 90°, the left in slightly.', 'Stretch your arms out at shoulder height, palms down.', 'Bend your right knee over the right ankle; keep the left leg straight.', 'Turn your head and look past your right fingertips.'],
    breath: 'Breathe evenly; let your shoulders stay soft.',
    benefits: 'Builds strength and stamina in the legs, opens the hips, strengthens the shoulders.',
    avoid: 'A knee injury: bend the front knee only a little.',
  },
  {
    id: 'pranamasana', sanskrit: 'Pranamasana', english: 'Prayer pose', group: 'Standing', hold: 20, sides: false, pose: 'yoga-pranamasana',
    steps: ['Stand tall with your feet together, weight even on both feet.', 'Bring your palms together in front of your chest, thumbs lightly touching the breastbone.', 'Relax your shoulders away from your ears.', 'Close your eyes or soften your gaze straight ahead.'],
    breath: 'Slow, quiet breaths through the nose.',
    benefits: 'Settles the breath and focus; the opening and closing position of Surya Namaskar.',
    avoid: 'Dizziness: stand with your feet hip-width apart.',
  },
  {
    id: 'hasta-uttanasana', sanskrit: 'Hasta Uttanasana', english: 'Raised arms pose', group: 'Standing', hold: 15, sides: false, pose: 'yoga-hasta-uttanasana',
    steps: ['Stand in Pranamasana.', 'Sweep your arms up overhead, upper arms by your ears.', 'Gently lift your chest and lean back a little from the upper back, hips pressing slightly forward.', 'Keep your knees soft, not locked.'],
    breath: 'Breathe in as you raise your arms.',
    benefits: 'Stretches the front of the body and opens the chest and shoulders.',
    avoid: 'A neck or low back injury, or vertigo: reach straight up without leaning back.',
  },
  {
    id: 'malasana', sanskrit: 'Malasana', english: 'Garland pose', group: 'Standing', hold: 30, sides: false, pose: 'yoga-malasana',
    steps: ['Stand with your feet a little wider than your hips, toes turned slightly out.', 'Bend your knees and lower your hips into a deep squat.', 'Keep your heels down if you can; roll a towel under them if not.', 'Join your palms at your chest and press your elbows gently against the inner knees to lengthen your spine.'],
    breath: 'Breathe slowly into your lower back.',
    benefits: 'Opens the hips and groin, stretches the ankles and lower back.',
    avoid: 'Knee pain or a knee injury: sit on a block or a cushion instead of squatting all the way.',
  },
  {
    id: 'virabhadrasana-3', sanskrit: 'Virabhadrasana III', english: 'Warrior III', group: 'Standing', hold: 20, sides: true, pose: 'yoga-virabhadrasana-3',
    steps: ['Stand tall and shift your weight onto your left foot.', 'Hinge forward at the hips as your right leg lifts straight behind you.', 'Bring your body and lifted leg into one line, parallel to the floor, hips level.', 'Reach your arms forward, or keep your hands at your chest. Keep a soft bend in the standing knee.'],
    breath: 'Breathe out as you tip forward, then keep the breath steady.',
    benefits: 'Strengthens the standing leg, glutes and back; trains balance and focus.',
    avoid: 'Poor balance or low back pain: rest your hands on a wall or a chair.',
  },
  {
    id: 'padahastasana', sanskrit: 'Padahastasana', english: 'Standing forward bend', group: 'Standing', hold: 30, sides: false, pose: 'yoga-padahastasana',
    steps: ['Stand in Tadasana and raise your arms overhead.', 'Breathing out, fold forward from the hips with a long back.', 'Bring your palms to the floor beside your feet, or hold your shins.', 'Let your head hang. Bend the knees if your back rounds.'],
    breath: 'Breathe out as you fold; with each out-breath, relax a little deeper.',
    benefits: 'Stretches the hamstrings and back, calms the mind.',
    avoid: 'Back injury, glaucoma or high blood pressure: skip it, or fold only halfway with hands on the thighs.',
  },
  // ---------- seated and kneeling ----------
  {
    id: 'sukhasana', sanskrit: 'Sukhasana', english: 'Easy pose', group: 'Seated and kneeling', hold: 60, sides: false, pose: 'yoga-sukhasana',
    steps: ['Sit on the floor and cross your legs, each foot under the opposite knee.', 'Sit up tall on your sit bones; use a folded blanket if your knees are high.', 'Rest your hands on your knees.', 'Relax your face and shoulders and close your eyes if you like.'],
    breath: 'Breathe slowly through the nose, letting the belly rise and fall.',
    benefits: 'A steady seat for breathing and meditation; opens the hips gently.',
    avoid: 'A knee injury: sit on a cushion or a chair instead.',
  },
  {
    id: 'padmasana', sanskrit: 'Padmasana', english: 'Lotus pose', group: 'Seated and kneeling', hold: 60, sides: false, pose: 'yoga-padmasana',
    steps: ['Sit with your legs out in front.', 'Bend your right knee and place the right foot on top of the left thigh, sole up.', 'Bend your left knee and place the left foot on top of the right thigh.', 'Sit tall, hands on your knees. Change the leg on top next time.'],
    breath: 'Breathe slowly and evenly.',
    benefits: 'The classical seat for meditation and pranayama; keeps the spine upright.',
    avoid: 'Knee or ankle injuries, or tight hips: use Sukhasana. Never force the knees.',
  },
  {
    id: 'vajrasana', sanskrit: 'Vajrasana', english: 'Thunderbolt pose', group: 'Seated and kneeling', hold: 60, sides: false, pose: 'yoga-vajrasana',
    steps: ['Kneel with your knees together and the tops of your feet on the floor.', 'Sit back on your heels, big toes touching.', 'Rest your hands on your thighs.', 'Sit tall with your head straight.'],
    breath: 'Breathe slowly through the nose.',
    benefits: 'Traditionally practised after meals; stretches the ankles and thighs, steadies the posture.',
    avoid: 'Knee or ankle problems: put a cushion between your heels and hips.',
  },
  {
    id: 'baddha-konasana', sanskrit: 'Baddha Konasana', english: 'Bound angle pose', group: 'Seated and kneeling', hold: 45, sides: false, pose: 'yoga-baddha-konasana',
    steps: ['Sit tall and bring the soles of your feet together.', 'Draw your heels in towards you as far as is comfortable.', 'Hold your feet with your hands.', 'Let your knees fall out towards the floor; don’t press them down.'],
    breath: 'Breathe out to let the hips soften.',
    benefits: 'Opens the hips and inner thighs.',
    avoid: 'Groin or knee injury: put cushions under your knees.',
  },
  {
    id: 'paschimottanasana', sanskrit: 'Paschimottanasana', english: 'Seated forward bend', group: 'Seated and kneeling', hold: 45, sides: false, pose: 'yoga-paschimottanasana',
    steps: ['Sit with your legs straight out in front, feet flexed.', 'Breathing in, raise your arms and lengthen your spine.', 'Breathing out, fold forward from the hips.', 'Hold your shins, ankles or feet, keeping your back long.'],
    breath: 'Lengthen as you breathe in; fold a little more as you breathe out.',
    benefits: 'Stretches the whole back of the body, calms the mind.',
    avoid: 'Back injury or asthma: keep your knees bent and fold only a little.',
  },
  {
    id: 'ustrasana', sanskrit: 'Ustrasana', english: 'Camel pose', group: 'Seated and kneeling', hold: 20, sides: false, pose: 'yoga-ustrasana',
    steps: ['Kneel with your knees hip-width apart, hips over the knees.', 'Place your hands on your lower back, fingers down.', 'Lift your chest and lean back slowly.', 'If it feels easy, reach your hands to your heels. Come up slowly.'],
    breath: 'Breathe in to lift the chest; keep breathing, never hold it.',
    benefits: 'Opens the chest, shoulders and front of the hips; strengthens the back.',
    avoid: 'High or low blood pressure, migraines, or a back or neck injury: skip it.',
  },
  // ---------- on your front ----------
  {
    id: 'ashwa-sanchalanasana', sanskrit: 'Ashwa Sanchalanasana', english: 'Equestrian pose (low lunge)', group: 'Seated and kneeling', hold: 30, sides: true, pose: 'yoga-ashwa-sanchalanasana',
    steps: ['From hands and knees, step your right foot forward between your hands, knee over the ankle.', 'Lower your left knee to the floor with the top of the foot down.', 'Let your hips sink forward and down.', 'Keep your fingertips on the floor, lift your chest and look ahead.'],
    breath: 'Breathe in as you lift your chest.',
    benefits: 'Stretches the hip flexors and front of the thigh; strengthens the front leg.',
    avoid: 'Knee pain: fold a blanket under the back knee. A hip injury: keep the lunge shallow.',
  },
  {
    id: 'marjaryasana', sanskrit: 'Marjaryasana–Bitilasana', english: 'Cat–cow', group: 'On your front', hold: 45, sides: false, pose: 'yoga-marjaryasana',
    steps: ['Come onto hands and knees, wrists under shoulders, knees under hips.', 'Breathing in, drop your belly and lift your chest and gaze (cow).', 'Breathing out, round your back up and tuck your chin (cat).', 'Keep moving slowly with your breath.'],
    breath: 'In for cow, out for cat.',
    benefits: 'Warms up and mobilises the whole spine.',
    avoid: 'Wrist pain: rest on your fists or forearms.',
  },
  {
    id: 'balasana', sanskrit: 'Balasana', english: 'Child’s pose', group: 'On your front', hold: 60, sides: false, pose: 'childs-pose',
    steps: ['Kneel and sit back on your heels, knees together or apart.', 'Fold forward and rest your forehead on the floor.', 'Stretch your arms forward, or rest them by your sides.', 'Let your whole back relax.'],
    breath: 'Breathe into your back and feel it widen.',
    benefits: 'A resting pose: relaxes the back, hips and mind.',
    avoid: 'Knee injury or late pregnancy: widen the knees or put a cushion under your hips.',
  },
  {
    id: 'adho-mukha-svanasana', sanskrit: 'Adho Mukha Svanasana', english: 'Downward-facing dog', group: 'On your front', hold: 30, sides: false, pose: 'yoga-adho-mukha-svanasana',
    steps: ['Start on hands and knees, hands a little ahead of your shoulders.', 'Tuck your toes and lift your hips up and back.', 'Straighten your arms and lengthen your back; bend the knees if you need to.', 'Let your head hang between your arms and press your heels towards the floor.'],
    breath: 'Breathe out to lift the hips; breathe evenly while you hold.',
    benefits: 'Stretches the hamstrings, calves and shoulders; strengthens the arms.',
    avoid: 'Wrist injury, high blood pressure or late pregnancy: skip it or rest on your forearms.',
  },
  {
    id: 'phalakasana', sanskrit: 'Phalakasana', english: 'Plank pose', group: 'On your front', hold: 30, sides: false, pose: 'yoga-plank',
    steps: ['Place your hands under your shoulders and step your feet back.', 'Make one straight line from your head to your heels.', 'Press the floor away and draw your belly in; squeeze your glutes.', 'Keep your neck long and look at the floor just ahead of your hands.'],
    breath: 'Breathe steadily. Don’t hold your breath.',
    benefits: 'Strengthens the core, shoulders and arms.',
    avoid: 'Wrist pain: hold it on your forearms. If your lower back sags, drop your knees to the floor.',
  },
  {
    id: 'makarasana', sanskrit: 'Makarasana', english: 'Crocodile pose', group: 'On your front', hold: 60, sides: false, pose: 'yoga-makarasana',
    steps: ['Lie on your front with your legs apart and toes turned out.', 'Fold your arms and stack your forearms in front of you.', 'Rest your forehead on your forearms.', 'Let your shoulders, belly and legs sink into the floor.'],
    breath: 'Feel your belly press into the floor as you breathe in; breathe out slowly.',
    benefits: 'Relaxes the lower back and shoulders; a rest between back bends that teaches belly breathing.',
    avoid: 'Pregnancy, or if lying on your front is uncomfortable: rest in Balasana instead.',
  },
  {
    id: 'bhujangasana', sanskrit: 'Bhujangasana', english: 'Cobra pose', group: 'On your front', hold: 20, sides: false, pose: 'cobra',
    steps: ['Lie on your front, legs together, tops of the feet on the floor.', 'Place your palms under your shoulders, elbows close to your body.', 'Breathing in, lift your head and chest, using your back more than your arms.', 'Keep your hips on the floor and your shoulders down.'],
    breath: 'Breathe in to rise; breathe out to lower.',
    benefits: 'Strengthens the back, opens the chest.',
    avoid: 'Pregnancy, a recent abdominal surgery, or a back injury: skip it.',
  },
  {
    id: 'shalabhasana', sanskrit: 'Shalabhasana', english: 'Locust pose', group: 'On your front', hold: 20, sides: false, pose: 'yoga-shalabhasana',
    steps: ['Lie on your front, arms by your sides, palms down, chin on the floor.', 'Breathing in, lift your legs, keeping them straight.', 'Lift your chest and head too if it’s comfortable.', 'Hold, then breathe out and lower slowly.'],
    breath: 'Breathe in to lift; keep the breath going while you hold.',
    benefits: 'Strengthens the lower back, glutes and backs of the legs.',
    avoid: 'Pregnancy, heart trouble or a back injury: skip it.',
  },
  {
    id: 'dhanurasana', sanskrit: 'Dhanurasana', english: 'Bow pose', group: 'On your front', hold: 15, sides: false, pose: 'yoga-dhanurasana',
    steps: ['Lie on your front. Bend your knees and hold your ankles from the outside.', 'Breathing in, kick your feet back into your hands.', 'Let that lift your chest and thighs off the floor.', 'Look ahead, hold, then lower slowly.'],
    breath: 'Breathe in to rise; short, even breaths while you hold.',
    benefits: 'Opens the whole front of the body, strengthens the back.',
    avoid: 'Pregnancy, high blood pressure, hernia, or a back or neck injury: skip it.',
  },
  // ---------- on your back ----------
  {
    id: 'setu-bandhasana', sanskrit: 'Setu Bandhasana', english: 'Bridge pose', group: 'On your back', hold: 30, sides: false, pose: 'yoga-setu-bandhasana',
    steps: ['Lie on your back, knees bent, feet flat and hip-width apart.', 'Arms by your sides, palms down.', 'Breathing in, press through your feet and lift your hips.', 'Keep your knees in line with your feet. Lower slowly.'],
    breath: 'Breathe in to lift; breathe evenly while you hold.',
    benefits: 'Strengthens the glutes and back, opens the chest and hips.',
    avoid: 'A neck injury: don’t turn your head while you’re up.',
  },
  {
    id: 'naukasana', sanskrit: 'Naukasana', english: 'Boat pose', group: 'On your back', hold: 20, sides: false, pose: 'yoga-naukasana',
    steps: ['Sit with your knees bent and feet on the floor.', 'Lean back a little and lift your feet; keep your back straight.', 'Straighten your legs if you can, making a V shape.', 'Reach your arms forward, parallel to the floor.'],
    breath: 'Keep breathing; don’t hold your breath.',
    benefits: 'Strengthens the core and hip flexors, improves balance.',
    avoid: 'Pregnancy, low back pain or a recent abdominal surgery: skip it, or keep the knees bent.',
  },
  {
    id: 'pawanmuktasana', sanskrit: 'Pawanmuktasana', english: 'Wind-relieving pose', group: 'On your back', hold: 30, sides: false, pose: 'yoga-pawanmuktasana',
    steps: ['Lie on your back with your legs straight.', 'Bend both knees and hug them towards your chest.', 'Clasp your hands around your shins.', 'Keep your head down, or lift your forehead towards your knees for more.'],
    breath: 'Breathe out as you draw the knees in, then breathe slowly.',
    benefits: 'Eases the lower back and gently massages the belly; traditionally used to relieve gas.',
    avoid: 'Pregnancy, a hernia or a recent abdominal surgery: skip it. A neck problem: keep your head on the floor.',
  },
  {
    id: 'ananda-balasana', sanskrit: 'Ananda Balasana', english: 'Happy baby pose', group: 'On your back', hold: 45, sides: false, pose: 'yoga-ananda-balasana',
    steps: ['Lie on your back and draw your knees towards your armpits.', 'Hold the outer edges of your feet, or your ankles or shins.', 'Stack your ankles over your knees, soles facing the ceiling.', 'Gently pull your knees down, keeping your head and tailbone on the floor. Rock side to side if it feels good.'],
    breath: 'Slow breaths into the belly.',
    benefits: 'Releases the lower back, hips and inner thighs; calming.',
    avoid: 'Late pregnancy, or a knee injury: hold the backs of your thighs instead of your feet.',
  },
  {
    id: 'viparita-karani', sanskrit: 'Viparita Karani', english: 'Legs-up-the-wall pose', group: 'On your back', hold: 180, sides: false, pose: 'yoga-viparita-karani',
    steps: ['Sit sideways right next to a wall.', 'Swing your legs up the wall as you lie back.', 'Rest your hips close to the wall, or a little away if your hamstrings are tight.', 'Let your arms rest by your sides, palms up, and relax.'],
    breath: 'Natural, slow breaths. Let your belly soften.',
    benefits: 'Calming before sleep; eases tired legs and feet.',
    avoid: 'Glaucoma or other eye pressure problems, or uncontrolled high blood pressure: skip it.',
  },
  {
    id: 'shavasana', sanskrit: 'Shavasana', english: 'Corpse pose', group: 'On your back', hold: 180, sides: false, pose: 'yoga-shavasana',
    steps: ['Lie on your back, legs slightly apart, arms a little away from your body, palms up.', 'Close your eyes.', 'Let your whole body go heavy, from your feet to your face.', 'Stay still. Come out slowly by rolling to one side.'],
    breath: 'Let the breath be natural; don’t control it.',
    benefits: 'Deep rest; ends every practice and lets the body take in the work.',
    avoid: 'Late pregnancy: lie on your left side instead.',
  },
];

export const YOGA_GROUPS: YogaGroup[] = ['Standing', 'Seated and kneeling', 'On your front', 'On your back'];

export const asanaById = (id: string) => ASANAS.find((a) => a.id === id) ?? null;

/** One position in a guided session. */
export interface YogaStep {
  pose: string;
  name: string;
  sub: string;
  cue: string;
  secs: number;
}

/** Surya Namaskar: 12 positions, each on one breath. A round leads with the right leg, then the left. */
export const SURYA: { pose: string; name: string; english: string; cue: string }[] = [
  { pose: 'yoga-pranamasana', name: 'Pranamasana', english: 'Prayer pose', cue: 'Breathe out. Palms together at your chest.' },
  { pose: 'yoga-hasta-uttanasana', name: 'Hasta Uttanasana', english: 'Raised arms', cue: 'Breathe in. Arms up, lean back gently.' },
  { pose: 'yoga-padahastasana', name: 'Padahastasana', english: 'Standing forward bend', cue: 'Breathe out. Fold forward, hands beside your feet.' },
  { pose: 'yoga-ashwa-sanchalanasana', name: 'Ashwa Sanchalanasana', english: 'Low lunge', cue: 'Breathe in. Step the {back} leg back, knee down, look up.' },
  { pose: 'yoga-plank', name: 'Dandasana', english: 'Plank', cue: 'Hold the breath. Step back into a straight line.' },
  { pose: 'yoga-ashtanga-namaskara', name: 'Ashtanga Namaskara', english: 'Eight-limbed salute', cue: 'Breathe out. Knees, chest and chin to the floor, hips up.' },
  { pose: 'cobra', name: 'Bhujangasana', english: 'Cobra', cue: 'Breathe in. Slide forward and lift your chest.' },
  { pose: 'yoga-adho-mukha-svanasana', name: 'Adho Mukha Svanasana', english: 'Downward dog', cue: 'Breathe out. Hips up and back, heels down.' },
  { pose: 'yoga-ashwa-sanchalanasana', name: 'Ashwa Sanchalanasana', english: 'Low lunge', cue: 'Breathe in. Step the {front} foot forward between your hands.' },
  { pose: 'yoga-padahastasana', name: 'Padahastasana', english: 'Standing forward bend', cue: 'Breathe out. Bring the back foot forward and fold.' },
  { pose: 'yoga-hasta-uttanasana', name: 'Hasta Uttanasana', english: 'Raised arms', cue: 'Breathe in. Rise up, arms overhead.' },
  { pose: 'yoga-tadasana', name: 'Tadasana', english: 'Mountain pose', cue: 'Breathe out. Arms down. Stand tall.' },
];

export const SURYA_SECS = 5;
export const SURYA_ROUNDS = [1, 3, 6, 12] as const;

/** The steps of Surya Namaskar: each round is the 12 positions leading with the right leg, then with the left. */
export function suryaPlan(rounds: number, secs = SURYA_SECS): YogaStep[] {
  const out: YogaStep[] = [];
  for (let r = 0; r < rounds; r++)
    for (const side of ['right', 'left'] as const)
      for (const p of SURYA)
        out.push({ pose: p.pose, name: p.name, sub: `${p.english} · round ${r + 1} of ${rounds}, ${side} leg`, cue: p.cue.replace('{back}', side).replace('{front}', side), secs });
  return out;
}

/** One asana: a few seconds to get into it, then the hold (both sides when it has two). */
export function asanaPlan(a: Asana): YogaStep[] {
  const ready: YogaStep = { pose: a.pose, name: a.sanskrit, sub: a.english, cue: 'Get into position.', secs: 5 };
  if (!a.sides) return [ready, { pose: a.pose, name: a.sanskrit, sub: a.english, cue: a.breath, secs: a.hold }];
  return [
    { ...ready, sub: `${a.english} · right side` },
    { pose: a.pose, name: a.sanskrit, sub: `${a.english} · right side`, cue: a.breath, secs: a.hold },
    { pose: a.pose, name: a.sanskrit, sub: `${a.english} · left side`, cue: 'Change sides.', secs: 5 },
    { pose: a.pose, name: a.sanskrit, sub: `${a.english} · left side`, cue: a.breath, secs: a.hold },
  ];
}

export const planSeconds = (p: YogaStep[]) => p.reduce((s, x) => s + x.secs, 0);

// ---------- templates ----------

export interface FlowItem {
  asana: string;
  /** seconds to hold (each side for a two-sided pose) */
  secs: number;
}

export interface YogaFlow {
  id: string;
  name: string;
  items: FlowItem[];
  createdAt: number;
  /** ready-made, can't be edited (copy it to change it) */
  builtIn?: boolean;
  /** Surya Namaskar: played as rounds of the 12 positions, not as items */
  surya?: boolean;
  /** one line about it, for ready-made ones */
  note?: string;
  /** the asana drawn on its tile (otherwise the first pose) */
  cover?: string;
}

export const HOLD_MIN = 10;
export const HOLD_MAX = 600;
export const FLOW_MAX = 30;
const TRANSITION = 5;

const i = (asana: string, secs?: number): FlowItem => ({ asana, secs: secs ?? asanaById(asana)?.hold ?? 30 });

export const BUILT_IN: YogaFlow[] = [
  { id: 'b-surya', name: 'Surya Namaskar', note: 'Sun salutation · 12 positions on the breath', items: [], createdAt: 0, builtIn: true, surya: true },
  {
    id: 'b-morning', cover: 'virabhadrasana-2', name: 'Morning energiser', note: 'Wakes up the legs, spine and breath', createdAt: 0, builtIn: true,
    items: [i('tadasana'), i('vrikshasana'), i('utkatasana'), i('virabhadrasana-2'), i('trikonasana'), i('adho-mukha-svanasana'), i('bhujangasana'), i('balasana', 45)],
  },
  {
    id: 'b-evening', name: 'Evening wind-down', note: 'Slow stretches to settle before sleep', createdAt: 0, builtIn: true,
    items: [i('sukhasana', 60), i('marjaryasana'), i('balasana', 60), i('paschimottanasana'), i('baddha-konasana'), i('setu-bandhasana'), i('shavasana', 180)],
  },
  {
    id: 'b-back', cover: 'marjaryasana', name: 'Back care', note: 'Gentle mobility and strength for the spine', createdAt: 0, builtIn: true,
    items: [i('marjaryasana', 60), i('bhujangasana'), i('shalabhasana'), i('balasana', 45), i('setu-bandhasana'), i('shavasana', 120)],
  },
  {
    id: 'b-hips', cover: 'baddha-konasana', name: 'Hip opener', note: 'For tight hips after sitting or squats', createdAt: 0, builtIn: true,
    items: [i('baddha-konasana', 60), i('virabhadrasana-1'), i('virabhadrasana-2'), i('trikonasana'), i('sukhasana', 60), i('balasana', 60)],
  },
  {
    id: 'b-core', cover: 'naukasana', name: 'Core and balance', note: 'Steadiness, posture and a strong middle', createdAt: 0, builtIn: true,
    items: [i('tadasana'), i('vrikshasana'), i('utkatasana'), i('naukasana'), i('shalabhasana'), i('setu-bandhasana'), i('shavasana', 120)],
  },
  {
    id: 'b-first', cover: 'vrikshasana', name: 'First steps', note: 'Easy poses for your first practice', createdAt: 0, builtIn: true,
    items: [i('pranamasana'), i('tadasana'), i('vrikshasana'), i('vajrasana', 45), i('marjaryasana'), i('balasana', 45), i('bhujangasana'), i('shavasana', 120)],
  },
  {
    id: 'b-desk', cover: 'malasana', name: 'Desk reset', note: 'Undoes hours of sitting', createdAt: 0, builtIn: true,
    items: [i('hasta-uttanasana'), i('padahastasana'), i('malasana'), i('marjaryasana', 45), i('ashwa-sanchalanasana'), i('bhujangasana'), i('balasana', 45)],
  },
  {
    id: 'b-sleep', cover: 'viparita-karani', name: 'Sleep better', note: 'Floor poses to slow the breath at night', createdAt: 0, builtIn: true,
    items: [i('balasana', 60), i('pawanmuktasana', 45), i('ananda-balasana', 45), i('makarasana', 60), i('viparita-karani', 240), i('shavasana', 180)],
  },
  {
    id: 'b-strength', cover: 'virabhadrasana-3', name: 'Strength flow', note: 'Holds that build legs, core and shoulders', createdAt: 0, builtIn: true,
    items: [i('phalakasana'), i('adho-mukha-svanasana'), i('virabhadrasana-1'), i('virabhadrasana-3'), i('utkatasana', 40), i('naukasana'), i('setu-bandhasana'), i('shavasana', 90)],
  },
  {
    id: 'b-legs', cover: 'ashwa-sanchalanasana', name: 'After leg day', note: 'Hips, quads and hamstrings, gently', createdAt: 0, builtIn: true,
    items: [i('ashwa-sanchalanasana', 45), i('malasana'), i('paschimottanasana', 45), i('baddha-konasana', 60), i('ananda-balasana'), i('viparita-karani', 180)],
  },
];

const clampHold = (n: number) => Math.max(HOLD_MIN, Math.min(HOLD_MAX, Math.round(n)));

/** A saved template from storage or a backup, or null if it isn't one. */
export function cleanFlow(x: any): YogaFlow | null {
  if (!x || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string') return null;
  const items = (Array.isArray(x.items) ? x.items : [])
    .filter((it: any) => it && typeof it.asana === 'string' && asanaById(it.asana) && Number.isFinite(Number(it.secs)))
    .slice(0, FLOW_MAX)
    .map((it: any) => ({ asana: it.asana, secs: clampHold(Number(it.secs)) }));
  const name = x.name.trim().slice(0, 40);
  if (!name) return null;
  return { id: x.id, name, items, createdAt: Number.isFinite(Number(x.createdAt)) ? Number(x.createdAt) : 0 };
}

/** Seconds a pose takes in a session: the hold (both sides), plus the change of sides. */
export function itemSeconds(it: FlowItem): number {
  const a = asanaById(it.asana);
  return a?.sides ? it.secs * 2 + TRANSITION : it.secs;
}

/** A template as a guided session: a few seconds to move into each pose, then its hold. */
export function flowPlan(items: FlowItem[]): YogaStep[] {
  const out: YogaStep[] = [];
  items.forEach((it, k) => {
    const a = asanaById(it.asana);
    if (!a) return;
    const into = k === 0 ? `Get into ${a.english.toLowerCase()}.` : `Move into ${a.english.toLowerCase()}.`;
    if (!a.sides) {
      out.push({ pose: a.pose, name: a.sanskrit, sub: a.english, cue: into, secs: TRANSITION });
      out.push({ pose: a.pose, name: a.sanskrit, sub: a.english, cue: a.breath, secs: it.secs });
    } else {
      out.push({ pose: a.pose, name: a.sanskrit, sub: `${a.english} · right side`, cue: into, secs: TRANSITION });
      out.push({ pose: a.pose, name: a.sanskrit, sub: `${a.english} · right side`, cue: a.breath, secs: it.secs });
      out.push({ pose: a.pose, name: a.sanskrit, sub: `${a.english} · left side`, cue: 'Change sides.', secs: TRANSITION });
      out.push({ pose: a.pose, name: a.sanskrit, sub: `${a.english} · left side`, cue: a.breath, secs: it.secs });
    }
  });
  return out;
}

/** "45 s", "2 min", "1:30" */
export function fmtHold(s: number): string {
  if (s < 60) return `${s} s`;
  return s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`;
}
/** about how long, for a list: "9 min" */
export const fmtTotal = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);
