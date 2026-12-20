/**
 * Posture diagrams for stretches and warm-up moves, as joint positions on a 120×100 grid
 * (y down, floor at y = 92). Side views face right: limbs ending in R are the near side (drawn
 * solid), L the far side (drawn faint). Front views: L is on the figure's right of the picture.
 * `alt` is a second position for moving exercises; the diagram animates between the two.
 * `hi` lists what to colour as the working/stretching part.
 */
export type P2 = [number, number];
export type Joint = 'head' | 'neck' | 'sL' | 'sR' | 'eL' | 'eR' | 'wL' | 'wR' | 'hip' | 'hL' | 'hR' | 'kL' | 'kR' | 'fL' | 'fR' | 'tL' | 'tR';
export type Part = 'neck' | 'torso' | 'armL' | 'armR' | 'upperArmL' | 'upperArmR' | 'forearmL' | 'forearmR' | 'legL' | 'legR' | 'thighL' | 'thighR' | 'shinL' | 'shinR' | 'pelvis';
export interface Pose {
  view: 'side' | 'front';
  j: Partial<Record<Joint, P2>>;
  alt?: Partial<Record<Joint, P2>>;
  hi: Part[];
  /** props: a wall/door frame at x */
  wall?: number;
  /** lying or kneeling poses don't need the figure centred */
  floorMat?: boolean;
  /** a bench: from x1 to x2, seat at y */
  bench?: [number, number, number];
  /** a step or box: from x1 to x2, top at y */
  step?: [number, number, number];
  /** a fixed bar (pull-up bar), from one point to another */
  bar?: [P2, P2];
  /** weights held at these joints: dumbbells, or a plate seen side-on */
  load?: { at: Joint; kind: 'db' | 'plate' }[];
  /** a cable from an anchor point to a hand */
  cable?: { from: P2; to: Joint };
  /** spine curve: + rounds the back up, − lets it sag (side views) */
  bow?: number;
  altBow?: number;
  /** the whole figure turned (degrees, clockwise) about a point: lying on the side, side plank */
  turn?: [number, number, number];
}

// standing side view, facing right
const STAND: Partial<Record<Joint, P2>> = { head: [58, 20], neck: [57, 30], hip: [56, 56], kR: [57, 74], fR: [56, 92], tR: [63, 92], sR: [57, 32], eR: [58, 45], wR: [59, 57] };
// standing front view
const FRONT: Partial<Record<Joint, P2>> = {
  head: [60, 20], neck: [60, 30], sL: [51, 32], sR: [69, 32], eL: [48, 45], wL: [47, 57], eR: [72, 45], wR: [73, 57],
  hip: [60, 56], hL: [55, 56], hR: [65, 56], kL: [55, 74], fL: [55, 92], kR: [65, 74], fR: [65, 92],
};

export const POSES: Record<string, Pose> = {
  // ---------- cool-down stretches ----------
  'neck-side': { view: 'front', j: { ...FRONT, head: [54, 22], eL: [41, 22], wL: [56, 12] }, hi: ['neck'] },
  'cross-body-shoulder': { view: 'front', j: { ...FRONT, eR: [53, 38], wR: [38, 37], eL: [46, 45], wL: [55, 40] }, hi: ['armR'] },
  'overhead-triceps': { view: 'front', j: { ...FRONT, eR: [71, 9], wR: [64, 27], eL: [47, 20], wL: [66, 8] }, hi: ['upperArmR'] },
  'doorway-chest': { view: 'side', wall: 46, j: { ...STAND, head: [64, 21], neck: [62, 31], hip: [58, 56], sR: [62, 32], eR: [48, 33], wR: [48, 16], sL: [62, 32], eL: [64, 45], wL: [66, 57], kR: [68, 72], fR: [72, 92], tR: [79, 92], kL: [54, 74], fL: [48, 92], tL: [55, 92] }, hi: ['upperArmR', 'torso'] },
  'wall-biceps': { view: 'side', wall: 42, j: { ...STAND, sR: [57, 32], eR: [50, 33], wR: [43, 34], sL: [57, 32], eL: [58, 45], wL: [59, 57], kL: [59, 74], fL: [59, 92], tL: [66, 92] }, hi: ['armR'] },
  'standing-quad': { view: 'side', wall: 88, j: { ...STAND, kR: [57, 75], fR: [47, 58], tR: [44, 62], eR: [52, 45], wR: [48, 57], sL: [57, 32], eL: [70, 37], wL: [86, 39], kL: [57, 74], fL: [57, 92], tL: [64, 92] }, hi: ['thighR'] },
  'wall-calf': { view: 'side', wall: 92, j: { head: [74, 24], neck: [70, 32], hip: [56, 58], sR: [70, 33], eR: [80, 34], wR: [90, 31], sL: [70, 33], eL: [80, 35], wL: [90, 32], kL: [68, 74], fL: [70, 92], tL: [77, 92], kR: [46, 75], fR: [36, 92], tR: [43, 92] }, hi: ['shinR'] },
  'hip-flexor': { view: 'side', floorMat: true, j: { head: [58, 26], neck: [57, 36], hip: [55, 62], sR: [57, 38], eR: [52, 50], wR: [55, 60], sL: [57, 38], eL: [62, 50], wL: [60, 60], kL: [72, 66], fL: [73, 92], tL: [80, 92], kR: [47, 90], fR: [31, 90], tR: [28, 88] }, hi: ['thighR', 'pelvis'] },
  'seated-hamstring': { view: 'side', floorMat: true, j: { head: [70, 64], neck: [62, 70], hip: [40, 86], sR: [62, 70], eR: [70, 78], wR: [78, 84], sL: [62, 70], eL: [68, 79], wL: [75, 85], kR: [60, 87], fR: [80, 88], tR: [82, 82], kL: [50, 77], fL: [56, 88], tL: [60, 88] }, hi: ['legR'] },
  'figure-four': { view: 'side', floorMat: true, j: { head: [20, 83], neck: [29, 86], hip: [54, 86], sR: [30, 86], eR: [42, 77], wR: [54, 70], sL: [30, 86], eL: [41, 79], wL: [53, 72], kL: [60, 64], fL: [76, 70], tL: [80, 66], kR: [72, 74], fR: [60, 62], tR: [57, 59] }, hi: ['thighR', 'pelvis'] },
  'childs-pose': { view: 'side', floorMat: true, j: { head: [67, 84], neck: [58, 79], hip: [33, 73], sR: [58, 79], eR: [75, 86], wR: [93, 89], sL: [58, 79], eL: [75, 87], wL: [92, 90], kR: [52, 90], fR: [30, 90], tR: [25, 90], kL: [51, 90], fL: [29, 90], tL: [24, 90] }, hi: ['torso', 'upperArmR'] },
  cobra: { view: 'side', floorMat: true, j: { head: [76, 53], neck: [70, 62], hip: [48, 88], sR: [70, 63], eR: [71, 77], wR: [72, 90], sL: [70, 63], eL: [72, 77], wL: [74, 90], kR: [32, 90], fR: [16, 90], tR: [12, 87], kL: [32, 90], fL: [16, 90], tL: [12, 87] }, hi: ['torso'] },
  'knees-to-chest': { view: 'side', floorMat: true, j: { head: [20, 83], neck: [29, 86], hip: [55, 86], sR: [30, 86], eR: [41, 74], wR: [52, 64], sL: [30, 86], eL: [40, 76], wL: [51, 66], kR: [50, 63], fR: [64, 71], tR: [67, 66], kL: [52, 64], fL: [66, 72], tL: [69, 67] }, hi: ['torso'] },
  kegels: { view: 'side', floorMat: true, j: { head: [20, 83], neck: [29, 86], hip: [56, 86], sR: [30, 86], eR: [43, 89], wR: [55, 89], sL: [30, 86], eL: [43, 89], wL: [55, 89], kR: [70, 64], fR: [82, 90], tR: [89, 90], kL: [72, 65], fL: [84, 90], tL: [91, 90] }, hi: ['pelvis'] },

  // ---------- warm-up moves (two positions each) ----------
  'jumping-jacks': {
    view: 'front',
    j: FRONT,
    alt: { eL: [43, 22], wL: [45, 9], eR: [77, 22], wR: [75, 9], kL: [50, 74], fL: [43, 92], kR: [70, 74], fR: [77, 92] },
    hi: ['legL', 'legR'],
  },
  'arm-circles': {
    view: 'front',
    j: { ...FRONT, eL: [38, 30], wL: [26, 27], eR: [82, 30], wR: [94, 27] },
    alt: { eL: [38, 36], wL: [26, 39], eR: [82, 36], wR: [94, 39] },
    hi: ['armL', 'armR'],
  },
  'arm-swings': {
    view: 'front',
    j: { ...FRONT, eL: [38, 33], wL: [26, 33], eR: [82, 33], wR: [94, 33] },
    alt: { eL: [57, 40], wL: [72, 38], eR: [63, 42], wR: [48, 40] },
    hi: ['armL', 'armR', 'torso'],
  },
  'easy-push-ups': {
    view: 'side',
    floorMat: true,
    j: { head: [80, 56], neck: [72, 60], hip: [46, 74], sR: [72, 61], eR: [72, 76], wR: [72, 90], sL: [72, 61], eL: [73, 76], wL: [74, 90], kR: [33, 82], fR: [20, 89], tR: [19, 92], kL: [33, 82], fL: [20, 89], tL: [19, 92] },
    alt: { head: [80, 77], neck: [72, 80], hip: [46, 84], sR: [72, 81], eR: [63, 80], wR: [72, 90], sL: [72, 81], eL: [64, 81], wL: [74, 90], kR: [33, 87] , kL: [33, 87] },
    hi: ['upperArmR', 'torso'],
  },
  'bodyweight-squats': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [67, 36], wR: [79, 36], sL: [57, 32], eL: [67, 37], wL: [79, 37], kL: [58, 74], fL: [57, 92], tL: [64, 92] },
    alt: { head: [66, 41], neck: [61, 49], hip: [47, 72], sR: [61, 51], eR: [72, 54], wR: [84, 53], sL: [61, 51], eL: [72, 55], wL: [84, 54], kR: [65, 72], fR: [58, 92], kL: [66, 73], fL: [59, 92] },
    hi: ['thighR'],
  },
  'leg-swings': {
    view: 'side',
    wall: 92,
    j: { ...STAND, sL: [57, 32], eL: [72, 34], wL: [90, 34], sR: [57, 32], eR: [55, 45], wR: [52, 56], kL: [57, 74], fL: [57, 92], tL: [64, 92], kR: [71, 70], fR: [84, 81], tR: [89, 77] },
    alt: { kR: [47, 72], fR: [37, 86], tR: [39, 91] },
    hi: ['legR'],
  },
  'glute-bridges': {
    view: 'side',
    floorMat: true,
    j: { head: [20, 83], neck: [29, 86], hip: [56, 86], sR: [30, 86], eR: [43, 89], wR: [55, 89], sL: [30, 86], eL: [43, 89], wL: [55, 89], kR: [70, 64], fR: [80, 90], tR: [87, 90], kL: [72, 65], fL: [82, 90], tL: [89, 90] },
    alt: { neck: [30, 85], hip: [53, 68], kR: [71, 62], kL: [73, 63] },
    hi: ['pelvis', 'thighR'],
  },
  'hip-hinges': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [63, 40], wR: [55, 36], sL: [57, 32], eL: [63, 41], wL: [55, 37], kL: [58, 74], fL: [57, 92], tL: [64, 92] },
    alt: { head: [82, 45], neck: [74, 48], hip: [50, 58], sR: [74, 49], eR: [76, 59], wR: [70, 54], sL: [74, 49], eL: [76, 60], wL: [70, 55], kR: [55, 75], kL: [56, 75] },
    hi: ['thighR', 'torso'],
  },
  inchworms: {
    view: 'side',
    floorMat: true,
    j: { head: [66, 84], neck: [62, 78], hip: [50, 54], sR: [62, 78], eR: [63, 84], wR: [64, 90], sL: [62, 78], eL: [64, 84], wL: [66, 90], kR: [47, 72], fR: [44, 90], tR: [50, 92], kL: [48, 72], fL: [45, 90], tL: [51, 92] },
    alt: { head: [80, 56], neck: [72, 60], hip: [46, 74], sR: [72, 61], eR: [72, 76], wR: [72, 90], sL: [72, 61], eL: [73, 76], wL: [74, 90], kR: [33, 82], fR: [20, 89], tR: [19, 92], kL: [33, 82], fL: [20, 89], tL: [19, 92] },
    hi: ['legR', 'torso'],
  },

  'high-knees': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [50, 42], wR: [56, 50], sL: [57, 32], eL: [64, 42], wL: [69, 33], kR: [69, 52], fR: [67, 70], tR: [74, 70], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { eR: [64, 42], wR: [69, 33], eL: [50, 42], wL: [56, 50], kR: [57, 74], fR: [56, 92], tR: [63, 92], kL: [69, 52], fL: [67, 70], tL: [74, 70] },
    hi: ['thighR', 'thighL'],
  },
  'wrist-circles': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [70, 33], wR: [82, 34], sL: [57, 32], eL: [70, 34], wL: [82, 35], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { eR: [69, 36], wR: [70, 23], eL: [69, 37], wL: [70, 24] },
    hi: ['forearmR', 'forearmL'],
  },
  'wall-slides': {
    view: 'front',
    j: { ...FRONT, eL: [40, 33], wL: [40, 19], eR: [80, 33], wR: [80, 19] },
    alt: { eL: [45, 18], wL: [50, 5], eR: [75, 18], wR: [70, 5] },
    hi: ['upperArmL', 'upperArmR', 'torso'],
  },
  'reverse-lunges': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [51, 43], wR: [55, 52], sL: [57, 32], eL: [51, 44], wL: [55, 53], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { head: [58, 33], neck: [57, 43], hip: [55, 68], sR: [57, 44], eR: [51, 55], wR: [55, 64], sL: [57, 44], eL: [51, 56], wL: [55, 65], kR: [70, 72], fR: [69, 92], tR: [76, 92], kL: [47, 87], fL: [33, 89], tL: [30, 92] },
    hi: ['thighR'],
  },
  'side-lunges': {
    view: 'front',
    j: { ...FRONT, eL: [54, 44], wL: [59, 50], eR: [66, 44], wR: [61, 50], kL: [50, 74], fL: [43, 92], kR: [70, 74], fR: [77, 92] },
    alt: { head: [65, 31], neck: [65, 41], sL: [56, 43], sR: [74, 43], eL: [59, 55], wL: [64, 60], eR: [71, 55], wR: [66, 60], hip: [65, 64], hL: [60, 64], hR: [70, 64], kL: [51, 78], kR: [81, 76] },
    hi: ['thighR', 'legL'],
  },
  'calf-raises': {
    view: 'side',
    wall: 92,
    j: { ...STAND, sR: [57, 32], eR: [72, 36], wR: [90, 38], sL: [57, 32], eL: [72, 37], wL: [90, 39], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { head: [58, 13], neck: [57, 23], hip: [56, 49], sR: [57, 25], eR: [72, 30], wR: [90, 33], sL: [57, 25], eL: [72, 31], wL: [90, 34], kR: [57, 67], fR: [58, 84], tR: [64, 92], kL: [57, 67], fL: [58, 84], tL: [64, 92] },
    hi: ['shinR'],
  },
  'cat-cow': {
    view: 'side',
    floorMat: true,
    j: { head: [79, 69], neck: [71, 61], hip: [43, 61], sR: [71, 62], eR: [72, 76], wR: [72, 90], sL: [71, 62], eL: [73, 76], wL: [74, 90], kR: [43, 90], fR: [27, 90], tR: [23, 90], kL: [44, 90], fL: [28, 90], tL: [24, 90] },
    alt: { head: [81, 53], neck: [71, 63] },
    bow: 5,
    altBow: -4,
    hi: ['torso'],
  },
  'thoracic-rotations': {
    view: 'side',
    floorMat: true,
    j: { head: [80, 60], neck: [71, 63], hip: [43, 62], sR: [71, 64], eR: [66, 46], wR: [78, 55], sL: [71, 64], eL: [71, 77], wL: [71, 90], kR: [43, 90], fR: [27, 90], tR: [23, 90], kL: [44, 90], fL: [28, 90], tL: [24, 90] },
    alt: { head: [78, 70], eR: [74, 80], wR: [80, 72] },
    hi: ['upperArmR', 'torso'],
  },
  'dead-bugs': {
    view: 'side',
    floorMat: true,
    j: { head: [20, 83], neck: [29, 86], hip: [56, 86], sR: [30, 86], eR: [31, 73], wR: [32, 60], sL: [30, 86], eL: [32, 73], wL: [33, 60], kR: [57, 66], fR: [71, 67], tR: [74, 63], kL: [58, 67], fL: [72, 68], tL: [75, 64] },
    alt: { eR: [19, 78], wR: [7, 82], kL: [72, 80], fL: [88, 86], tL: [91, 82] },
    hi: ['torso'],
  },

  // ---------- Detail work ----------
  'neck-isometric-hold': { view: 'side', j: { ...STAND, sR: [57, 32], eR: [71, 31], wR: [67, 19], kL: [57, 74], fL: [56, 92], tL: [63, 92] }, hi: ['neck'] },
  'neck-flexion': {
    view: 'side',
    bench: [16, 76, 72],
    j: { head: [86, 75], neck: [76, 67], hip: [40, 67], sR: [75, 67], eR: [66, 60], wR: [74, 62], sL: [75, 67], eL: [66, 61], wL: [74, 63], kR: [22, 67], fR: [16, 91], tR: [9, 92], kL: [24, 67], fL: [18, 91], tL: [11, 92] },
    alt: { head: [83, 56] },
    hi: ['neck'],
  },
  'neck-extension': {
    view: 'side',
    bench: [16, 76, 74],
    j: { head: [83, 79], neck: [76, 69], hip: [40, 69], sR: [75, 69], eR: [73, 81], wR: [72, 74], sL: [75, 69], eL: [73, 82], wL: [72, 75], kR: [22, 69], fR: [16, 91], tR: [9, 92], kL: [24, 69], fL: [18, 91], tL: [11, 92] },
    alt: { head: [87, 66] },
    hi: ['neck'],
  },
  'lateral-neck-flexion': {
    view: 'front',
    bench: [18, 72, 77],
    turn: [90, 52, 56],
    j: { ...FRONT, sL: [52, 32], sR: [68, 32], eL: [50, 45], wL: [52, 56], eR: [74, 44], wR: [77, 32], hL: [57, 56], hR: [63, 56], kL: [58, 74], fL: [58, 92], kR: [62, 74], fR: [62, 92], head: [54, 21] },
    alt: { head: [66, 21] },
    hi: ['neck'],
  },
  'wrist-curl': {
    view: 'side',
    bench: [26, 62, 66],
    j: { head: [62, 28], neck: [57, 37], hip: [42, 62], sR: [57, 38], eR: [55, 60], wR: [71, 63], sL: [57, 38], eL: [56, 61], wL: [72, 64], kR: [66, 62], fR: [67, 92], tR: [74, 92], kL: [67, 63], fL: [68, 92], tL: [75, 92] },
    alt: { wR: [71, 54], wL: [72, 55] },
    load: [{ at: 'wR', kind: 'db' }],
    hi: ['forearmR'],
  },
  'reverse-wrist-curl': {
    view: 'side',
    bench: [26, 62, 66],
    j: { head: [62, 28], neck: [57, 37], hip: [42, 62], sR: [57, 38], eR: [55, 60], wR: [71, 66], sL: [57, 38], eL: [56, 61], wL: [72, 67], kR: [66, 62], fR: [67, 92], tR: [74, 92], kL: [67, 63], fL: [68, 92], tL: [75, 92] },
    alt: { wR: [72, 57], wL: [73, 58] },
    load: [{ at: 'wR', kind: 'db' }],
    hi: ['forearmR'],
  },
  'reverse-curl': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [58, 45], wR: [62, 58], sL: [57, 32], eL: [58, 46], wL: [62, 59], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { wR: [70, 34], wL: [70, 35] },
    load: [{ at: 'wR', kind: 'plate' }],
    hi: ['forearmR'],
  },
  'dead-hang': {
    view: 'front',
    bar: [[30, 6], [90, 6]],
    j: { head: [60, 23], neck: [60, 32], sL: [52, 33], sR: [68, 33], eL: [49, 20], wL: [47, 7], eR: [71, 20], wR: [73, 7], hip: [60, 60], hL: [56, 60], hR: [64, 60], kL: [56, 76], fL: [56, 88], kR: [64, 76], fR: [64, 88] },
    hi: ['forearmL', 'forearmR'],
  },
  'standing-calf-raise': {
    view: 'side',
    step: [52, 84, 86],
    j: { head: [58, 17], neck: [57, 27], hip: [56, 53], sR: [57, 28], eR: [58, 41], wR: [59, 53], sL: [57, 28], eL: [58, 42], wL: [59, 54], kR: [57, 71], fR: [55, 89], tR: [62, 86], kL: [57, 71], fL: [55, 89], tL: [62, 86] },
    alt: { head: [58, 8], neck: [57, 18], hip: [56, 44], sR: [57, 19], eR: [58, 32], wR: [59, 44], sL: [57, 19], eL: [58, 33], wL: [59, 45], kR: [57, 62], fR: [57, 80], kL: [57, 62], fL: [57, 80] },
    load: [{ at: 'wR', kind: 'db' }],
    hi: ['shinR'],
  },
  'seated-calf-raise': {
    view: 'side',
    bench: [26, 56, 64],
    j: { head: [46, 22], neck: [45, 32], hip: [42, 60], sR: [45, 33], eR: [53, 46], wR: [62, 55], sL: [45, 33], eL: [54, 47], wL: [63, 56], kR: [64, 60], fR: [64, 90], tR: [72, 92], kL: [65, 61], fL: [65, 90], tL: [73, 92] },
    alt: { kR: [64, 53], fR: [65, 83], kL: [65, 54], fL: [66, 83], eR: [53, 41], wR: [62, 49], eL: [54, 42], wL: [63, 50] },
    load: [{ at: 'wR', kind: 'db' }],
    hi: ['shinR'],
  },
  'single-leg-calf-raise': {
    view: 'side',
    wall: 92,
    step: [50, 84, 86],
    j: { head: [58, 17], neck: [57, 27], hip: [56, 53], sR: [57, 28], eR: [72, 33], wR: [90, 35], sL: [57, 28], eL: [58, 42], wL: [59, 54], kR: [57, 71], fR: [55, 89], tR: [62, 86], kL: [58, 70], fL: [46, 76], tL: [44, 80] },
    alt: { head: [58, 8], neck: [57, 18], hip: [56, 44], sR: [57, 19], eR: [72, 26], wR: [90, 29], sL: [57, 19], eL: [58, 33], wL: [59, 45], kR: [57, 62], fR: [57, 80], kL: [58, 61], fL: [46, 67], tL: [44, 71] },
    hi: ['shinR'],
  },
  'tibialis-raise': {
    view: 'side',
    wall: 40,
    j: { head: [48, 20], neck: [47, 30], hip: [46, 56], sR: [47, 32], eR: [48, 45], wR: [49, 56], sL: [47, 32], eL: [48, 46], wL: [49, 57], kR: [55, 74], fR: [64, 91], tR: [71, 92], kL: [56, 74], fL: [65, 91], tL: [72, 92] },
    alt: { tR: [69, 84], tL: [70, 84] },
    hi: ['shinR'],
  },
  'face-pull': {
    view: 'side',
    cable: { from: [104, 25], to: 'wR' },
    j: { ...STAND, sR: [57, 32], eR: [71, 29], wR: [84, 26], sL: [57, 32], eL: [71, 30], wL: [84, 27], kL: [57, 74], fL: [56, 92], tL: [63, 92] },
    alt: { eR: [47, 27], wR: [62, 21], eL: [47, 28], wL: [62, 22] },
    hi: ['upperArmR'],
  },
  'reverse-fly': {
    view: 'front',
    j: { head: [60, 38], neck: [60, 45], sL: [50, 45], sR: [70, 45], eL: [49, 58], wL: [52, 70], eR: [71, 58], wR: [68, 70], hip: [60, 54], hL: [55, 56], hR: [65, 56], kL: [53, 74], fL: [53, 92], kR: [67, 74], fR: [67, 92] },
    alt: { eL: [38, 46], wL: [26, 49], eR: [82, 46], wR: [94, 49] },
    load: [{ at: 'wL', kind: 'db' }, { at: 'wR', kind: 'db' }],
    hi: ['upperArmL', 'upperArmR'],
  },
  'external-rotation': {
    view: 'front',
    cable: { from: [12, 47], to: 'wR' },
    j: { ...FRONT, eR: [71, 46], wR: [61, 48] },
    alt: { wR: [84, 44] },
    hi: ['upperArmR'],
  },
  'y-raise': {
    view: 'front',
    j: { ...FRONT, eL: [50, 45], wL: [53, 57], eR: [70, 45], wR: [67, 57] },
    alt: { eL: [43, 21], wL: [36, 9], eR: [77, 21], wR: [84, 9] },
    load: [{ at: 'wL', kind: 'db' }, { at: 'wR', kind: 'db' }],
    hi: ['upperArmL', 'upperArmR'],
  },
  'side-plank': {
    view: 'front',
    turn: [70, 44.4, 66.9],
    j: { head: [60, 20], neck: [60, 30], sL: [51, 32], sR: [69, 32], eL: [46, 44], wL: [55, 55], eR: [81, 36], wR: [84, 28], hip: [60, 56], hL: [58, 56], hR: [62, 56], kL: [58, 74], fL: [58, 92], kR: [62, 74], fR: [62, 92] },
    hi: ['torso'],
  },
  'pallof-press': {
    view: 'side',
    j: { ...STAND, sR: [57, 32], eR: [60, 44], wR: [66, 38], sL: [57, 32], eL: [60, 45], wL: [66, 39], kR: [60, 74], fR: [60, 92], tR: [67, 92], kL: [53, 74], fL: [51, 92], tL: [58, 92] },
    alt: { eR: [70, 36], wR: [84, 38], eL: [70, 37], wL: [84, 39] },
    hi: ['torso'],
  },
  'push-up-plus': {
    view: 'side',
    floorMat: true,
    j: { head: [81, 59], neck: [72, 63], hip: [46, 74], sR: [72, 63], eR: [72, 76], wR: [72, 90], sL: [72, 63], eL: [73, 76], wL: [74, 90], kR: [33, 82], fR: [20, 89], tR: [19, 92], kL: [33, 82], fL: [20, 89], tL: [19, 92] },
    alt: { head: [81, 55], neck: [72, 59] },
    bow: -2,
    altBow: 3,
    hi: ['torso'],
  },
  // ---------- yoga (classical asanas; side views face right) ----------
  'yoga-tadasana': { view: 'front', j: { ...FRONT }, hi: ['torso'] },
  'yoga-pranamasana': { view: 'side', j: { ...STAND, sR: [57, 32], eR: [62, 44], wR: [66, 36], sL: [57, 32], eL: [61, 44], wL: [66, 36] }, hi: [] },
  'yoga-hasta-uttanasana': { view: 'side', j: { head: [59, 22], neck: [56, 31], hip: [59, 56], sR: [55, 33], eR: [50, 20], wR: [46, 8], sL: [55, 33], eL: [51, 20], wL: [47, 8], kR: [59, 74], fR: [58, 92], tR: [65, 92], kL: [59, 74], fL: [58, 92], tL: [65, 92] }, hi: ['torso'] },
  'yoga-padahastasana': { view: 'side', j: { head: [67, 82], neck: [63, 72], hip: [53, 50], sR: [63, 73], eR: [65, 83], wR: [67, 92], sL: [63, 73], eL: [64, 83], wL: [65, 92], kR: [54, 71], fR: [55, 92], tR: [62, 92], kL: [54, 71], fL: [55, 92], tL: [62, 92] }, hi: ['thighR'] },
  'yoga-ashwa-sanchalanasana': { view: 'side', floorMat: true, j: { head: [71, 48], neck: [66, 57], hip: [52, 78], sR: [66, 58], eR: [70, 73], wR: [73, 91], sL: [66, 58], eL: [69, 73], wL: [71, 91], kR: [70, 72], fR: [74, 92], tR: [81, 92], kL: [36, 90], fL: [19, 90], tL: [15, 88] }, hi: ['thighL'] },
  'yoga-plank': { view: 'side', floorMat: true, j: { head: [88, 66], neck: [79, 70], hip: [53, 75], sR: [79, 70], eR: [79, 81], wR: [79, 92], sL: [79, 70], eL: [80, 81], wL: [80, 92], kR: [35, 79], fR: [18, 84], tR: [15, 91], kL: [35, 79], fL: [18, 84], tL: [15, 91] }, hi: ['torso'] },
  'yoga-ashtanga-namaskara': { view: 'side', floorMat: true, j: { head: [80, 86], neck: [72, 86], hip: [50, 72], sR: [72, 87], eR: [64, 80], wR: [70, 91], sL: [72, 87], eL: [65, 80], wL: [71, 91], kR: [38, 90], fR: [22, 90], tR: [18, 87], kL: [38, 90], fL: [22, 90], tL: [18, 87] }, hi: ['torso'] },
  'yoga-adho-mukha-svanasana': { view: 'side', j: { head: [77, 85], neck: [74, 75], hip: [55, 59], sR: [74, 75], eR: [84, 84], wR: [94, 92], sL: [74, 75], eL: [85, 84], wL: [95, 92], kR: [47, 75], fR: [40, 91], tR: [47, 92], kL: [47, 75], fL: [40, 91], tL: [47, 92] }, hi: ['thighR', 'torso'] },
  'yoga-utkatasana': { view: 'side', j: { head: [63, 37], neck: [60, 46], hip: [51, 70], sR: [60, 47], eR: [64, 34], wR: [68, 22], sL: [60, 47], eL: [65, 34], wL: [69, 22], kR: [68, 76], fR: [60, 92], tR: [67, 92], kL: [68, 76], fL: [60, 92], tL: [67, 92] }, hi: ['thighR'] },
  'yoga-virabhadrasana-1': { view: 'side', j: { head: [63, 34], neck: [63, 44], hip: [62, 70], sR: [63, 46], eR: [63, 33], wR: [63, 21], sL: [63, 46], eL: [64, 33], wL: [64, 21], kR: [80, 74], fR: [84, 92], tR: [91, 92], kL: [46, 81], fL: [30, 92], tL: [25, 90] }, hi: ['thighR'] },
  'yoga-vrikshasana': { view: 'front', j: { ...FRONT, sL: [51, 32], eL: [45, 19], wL: [59, 7], sR: [69, 32], eR: [75, 19], wR: [61, 7], hR: [65, 56], kR: [78, 68], fR: [60, 70] }, hi: ['legL'] },
  'yoga-trikonasana': { view: 'front', j: { head: [92, 40], neck: [83, 45], sL: [79, 37], eL: [79, 24], wL: [79, 11], sR: [88, 53], eR: [88, 65], wR: [88, 78], hip: [61, 58], hL: [56, 58], hR: [66, 58], kL: [46, 75], fL: [36, 92], kR: [76, 75], fR: [86, 92] }, hi: ['legR', 'torso'] },
  'yoga-virabhadrasana-2': { view: 'front', j: { head: [60, 28], neck: [58, 38], sL: [49, 40], eL: [37, 40], wL: [25, 40], sR: [67, 40], eR: [79, 40], wR: [91, 40], hip: [58, 64], hL: [53, 64], hR: [63, 64], kL: [42, 78], fL: [32, 92], kR: [80, 76], fR: [84, 92] }, hi: ['thighR'] },
  'yoga-sukhasana': { view: 'front', j: { head: [60, 50], neck: [60, 60], sL: [51, 62], eL: [46, 74], wL: [41, 85], sR: [69, 62], eR: [74, 74], wR: [79, 85], hip: [60, 86], hL: [54, 86], hR: [66, 86], kL: [40, 88], fL: [66, 91], kR: [80, 88], fR: [54, 91] }, hi: ['torso'] },
  'yoga-padmasana': { view: 'front', j: { head: [60, 50], neck: [60, 60], sL: [51, 62], eL: [46, 74], wL: [41, 85], sR: [69, 62], eR: [74, 74], wR: [79, 85], hip: [60, 86], hL: [54, 86], hR: [66, 86], kL: [40, 89], fL: [70, 83], kR: [80, 89], fR: [50, 83] }, hi: ['torso'] },
  'yoga-baddha-konasana': { view: 'front', j: { head: [60, 50], neck: [60, 60], sL: [51, 62], eL: [49, 76], wL: [57, 89], sR: [69, 62], eR: [71, 76], wR: [63, 89], hip: [60, 86], hL: [55, 86], hR: [65, 86], kL: [38, 82], fL: [57, 90], kR: [82, 82], fR: [63, 90] }, hi: ['thighL', 'thighR'] },
  'yoga-vajrasana': { view: 'side', floorMat: true, j: { head: [52, 44], neck: [51, 54], hip: [50, 80], sR: [51, 56], eR: [55, 68], wR: [64, 80], sL: [51, 56], eL: [54, 68], wL: [63, 81], kR: [68, 89], fR: [50, 91], tR: [44, 91], kL: [68, 89], fL: [50, 91], tL: [44, 91] }, hi: ['torso'] },
  'yoga-paschimottanasana': { view: 'side', floorMat: true, j: { head: [63, 79], neck: [54, 78], hip: [30, 87], sR: [54, 79], eR: [66, 83], wR: [78, 85], sL: [54, 79], eL: [66, 84], wL: [78, 86], kR: [55, 88], fR: [80, 88], tR: [83, 81], kL: [55, 88], fL: [80, 88], tL: [83, 81] }, hi: ['thighR', 'torso'] },
  'yoga-ustrasana': { view: 'side', floorMat: true, j: { head: [47, 53], neck: [54, 48], hip: [62, 72], sR: [54, 49], eR: [48, 69], wR: [45, 88], sL: [54, 49], eL: [49, 69], wL: [46, 88], kR: [62, 90], fR: [44, 91], tR: [40, 89], kL: [62, 90], fL: [44, 91], tL: [40, 89] }, hi: ['torso'] },
  'yoga-shalabhasana': { view: 'side', floorMat: true, j: { head: [88, 84], neck: [80, 86], hip: [54, 88], sR: [80, 87], eR: [68, 89], wR: [56, 90], sL: [80, 87], eL: [68, 90], wL: [56, 91], kR: [37, 82], fR: [20, 76], tR: [16, 75], kL: [37, 82], fL: [20, 76], tL: [16, 75] }, hi: ['legR', 'torso'] },
  'yoga-dhanurasana': { view: 'side', floorMat: true, j: { head: [83, 66], neck: [76, 72], hip: [54, 86], sR: [76, 73], eR: [60, 70], wR: [44, 63], sL: [76, 73], eL: [61, 70], wL: [45, 63], kR: [37, 80], fR: [42, 62], tR: [44, 58], kL: [37, 80], fL: [42, 62], tL: [44, 58] }, hi: ['torso'] },
  'yoga-setu-bandhasana': { view: 'side', floorMat: true, j: { head: [24, 88], neck: [33, 86], hip: [54, 70], sR: [33, 87], eR: [45, 90], wR: [57, 91], sL: [33, 87], eL: [45, 91], wL: [57, 92], kR: [70, 73], fR: [72, 91], tR: [79, 91], kL: [70, 73], fL: [72, 91], tL: [79, 91] }, hi: ['torso'] },
  'yoga-naukasana': { view: 'side', floorMat: true, j: { head: [33, 57], neck: [36, 66], hip: [50, 88], sR: [37, 67], eR: [50, 67], wR: [62, 67], sL: [37, 67], eL: [50, 68], wL: [62, 68], kR: [64, 76], fR: [78, 64], tR: [82, 60], kL: [64, 76], fL: [78, 64], tL: [82, 60] }, hi: ['torso'] },
  'yoga-marjaryasana': {
    view: 'side',
    floorMat: true,
    j: { head: [78, 72], neck: [71, 62], hip: [43, 61], sR: [71, 63], eR: [72, 76], wR: [72, 90], sL: [71, 63], eL: [73, 76], wL: [74, 90], kR: [43, 90], fR: [27, 90], tR: [23, 90], kL: [44, 90], fL: [28, 90], tL: [24, 90] },
    alt: { head: [81, 55], neck: [71, 63] },
    bow: 2.5,
    altBow: -2.5,
    hi: ['torso'],
  },
  // garland pose: a deep squat, heels down, palms together, elbows inside the knees
  'yoga-malasana': { view: 'side', floorMat: true, j: { head: [57, 41], neck: [55, 51], hip: [47, 81], sR: [55, 53], eR: [63, 65], wR: [61, 55], sL: [55, 53], eL: [62, 66], wL: [60, 56], kR: [65, 70], fR: [56, 91], tR: [64, 91], kL: [64, 71], fL: [55, 91], tL: [63, 91] }, hi: ['thighR'] },
  // happy baby: on the back, knees towards the armpits, ankles over knees, hands on the feet
  'yoga-ananda-balasana': { view: 'side', floorMat: true, j: { head: [20, 86], neck: [28, 88], hip: [50, 89], sR: [28, 88], eR: [37, 74], wR: [48, 57], sL: [28, 88], eL: [38, 75], wL: [49, 58], kR: [42, 72], fR: [47, 55], tR: [55, 54], kL: [43, 73], fL: [48, 56], tL: [56, 55] }, hi: ['torso'] },
  // legs up the wall: lying back, hips close to the wall, legs straight up it, arms resting
  'yoga-viparita-karani': { view: 'side', floorMat: true, wall: 76, j: { head: [18, 86], neck: [27, 88], hip: [64, 88], sR: [27, 88], eR: [38, 90], wR: [48, 90], sL: [27, 88], eL: [38, 91], wL: [48, 91], kR: [68, 62], fR: [71, 36], tR: [75, 31], kL: [68, 62], fL: [71, 36], tL: [75, 31] }, hi: ['legR'] },
  // wind-relieving pose: on the back, both knees hugged to the chest
  'yoga-pawanmuktasana': { view: 'side', floorMat: true, j: { head: [22, 85], neck: [30, 87], hip: [52, 89], sR: [30, 87], eR: [40, 80], wR: [47, 73], sL: [30, 87], eL: [41, 81], wL: [48, 74], kR: [40, 66], fR: [55, 74], tR: [60, 70], kL: [41, 67], fL: [56, 75], tL: [61, 71] }, hi: ['torso'] },
  // crocodile: face down, legs apart, forehead resting on stacked forearms
  'yoga-makarasana': { view: 'side', floorMat: true, j: { head: [83, 82], neck: [76, 86], hip: [50, 89], sR: [76, 87], eR: [88, 90], wR: [80, 86], sL: [76, 87], eL: [87, 91], wL: [79, 87], kR: [33, 90], fR: [16, 90], tR: [13, 92], kL: [33, 90], fL: [17, 90], tL: [14, 92] }, hi: [] },
  // warrior III: balancing on one leg, body and the lifted leg in one line parallel to the floor, arms forward
  'yoga-virabhadrasana-3': { view: 'side', j: { head: [80, 46], neck: [71, 48], hip: [48, 51], sR: [70, 49], eR: [81, 48], wR: [92, 47], sL: [70, 49], eL: [81, 49], wL: [92, 48], kL: [48, 72], fL: [48, 92], tL: [55, 92], kR: [30, 51], fR: [13, 51], tR: [11, 56] }, hi: ['thighL', 'torso'] },
  'yoga-shavasana': { view: 'side', floorMat: true, j: { head: [16, 86], neck: [25, 88], hip: [52, 89], sR: [25, 88], eR: [38, 90], wR: [50, 90], sL: [25, 88], eL: [38, 91], wL: [50, 91], kR: [70, 89], fR: [88, 89], tR: [91, 84], kL: [70, 89], fL: [88, 89], tL: [91, 84] }, hi: [] },

};
