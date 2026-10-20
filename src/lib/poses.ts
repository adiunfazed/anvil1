/**
 * Posture diagrams for stretches and warm-up moves, as joint positions on a 120×100 grid
 * (y down, floor at y = 92). Side views face right: limbs ending in R are the near side (drawn
 * solid), L the far side (drawn faint). Front views: L is on the figure's right of the picture.
 * `alt` is a second position for moving exercises; the diagram animates between the two.
 * `hi` lists what to colour as the working/stretching part.
 */
export type P2 = [number, number];
export type Joint = 'head' | 'neck' | 'sL' | 'sR' | 'eL' | 'eR' | 'wL' | 'wR' | 'hip' | 'hL' | 'hR' | 'kL' | 'kR' | 'fL' | 'fR' | 'tL' | 'tR';
export type Part = 'neck' | 'torso' | 'armL' | 'armR' | 'upperArmL' | 'upperArmR' | 'legL' | 'legR' | 'thighL' | 'thighR' | 'shinL' | 'shinR' | 'pelvis';
export interface Pose {
  view: 'side' | 'front';
  j: Partial<Record<Joint, P2>>;
  alt?: Partial<Record<Joint, P2>>;
  hi: Part[];
  /** props: a wall/door frame at x, or a bench */
  wall?: number;
  /** lying or kneeling poses don't need the figure centred */
  floorMat?: boolean;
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
};
