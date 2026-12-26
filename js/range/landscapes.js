// The setting of each stage, as data. Units are feet unless named otherwise; angles are in mrad from eye level.
//
//   profile   [[yd, ft], ...]: ground height straight ahead, relative to the ground at the shooter's feet
//   walls     {halfFt, runFt, riseFt}: ground climbs to each side, starting halfFt from the middle (a canyon)
//   mounds    [{yd, xFt, ft, longFt, wideFt}]: single rises added to the profile
//   roughFt   height of the small bumps
//   waterFt   height of a water surface that fills anything lower
//   flags     [[yd, xFt], ...]: wind flags; HILL_FLAGS if left out
//   props     things people built: {kind, yd, xFt, ...}, drawn by scenery.js. Sizes for the view tests are in PROP_SIZES.
//   indoorYd  an indoor range with its back wall at this distance; everything outdoors is left out
//   look      colors, light, sky and plants:
//     low, high    ground colors; cliff colors steep ground; lane {halfFt, color} is a mowed strip; strata adds rock layers
//     sky          [top, horizon]; haze sets how fast distance fades to the horizon color
//     sun          {color, power, from: [x, y, z]}; ambient is the strength of the light from the sky; shadow is 0 to 1
//     ridges       far background, farthest first: {kind: peaks|hills|mesa, mrad: [low, high], color, snow}
//     clouds       {count, color, opacity}
//     trees, rocks, bushes, grass   how many to scatter; tree is the kind; treeFt, treeFromFt, clearFt limit where and how big
//     narrow       plant only about as wide as the screen shows, for close-up bays
//     hiddenMrad   nothing planted shows below this angle, because a berm covers it
//     air          'snow' or 'dust' drifting past

const sides = pairs => pairs.flatMap(([yd, x]) => [[yd, -x], [yd, x]]);
export const HILL_FLAGS = sides([200, 400, 600, 800, 1000, 1200].map(yd => [yd, 24 + yd * 0.025]));

const NOON = { color: '#fff4dc', power: 1.7, from: [450, 900, 300] };
const GOLDEN = { color: '#ffd9a8', power: 1.9, from: [-700, 380, 500] };
const OVERCAST = { color: '#e6ecf0', power: 0.8, from: [200, 900, 300] };
const FAIR = { count: 26, color: '#ffffff', opacity: 0.8 };
const DARK_WOOD = '#4a3a2a';

/** A pistol bay: gravel floor and a dirt berm with trees behind it. Its top stays at the same height on screen. */
const bay = (backYd, look, props, topMrad = 36) => {
  const d = backYd * 3, top = 5 + (d + 9) * topMrad / 1000;
  return {
    profile: [[0, 0], [backYd - 0.5, 0], [backYd + 3, top], [backYd + 6, top], [backYd + 12, 1], [400, 0]],
    roughFt: 0, flags: [], props,
    look: {
      low: '#85796a', high: '#978b78', cliff: '#6a5138', sky: ['#6fa0cf', '#c4d6e2'], sun: NOON, clouds: FAIR,
      trees: 170, treeFromFt: d + 110, treeToFt: d + 480, treeFt: [16, 34], narrow: true, rocks: 0, hiddenMrad: topMrad, ...look,
    },
  };
};

export const TERRAINS = {
  hillside: {
    profile: [[0, 0], [100, -4], [200, -2], [300, 8], [400, 21], [500, 37], [600, 54], [700, 69], [850, 104], [1000, 138], [1200, 150], [3000, 150]],
    roughFt: 1.2,
    look: { low: '#6d7347', high: '#8a7a55', sky: ['#7aa6d2', '#c3d5e2'], sun: NOON, clouds: FAIR, trees: 420, rocks: 160, grass: 1500 },
  },
  valley: {
    profile: [[0, 0], [8, 0], [50, -10], [150, -22], [350, -27], [450, -30], [600, -32], [650, -38], [700, -38], [750, -30], [900, -19],
      [1000, -4], [1200, 40], [1500, 125], [1800, 190], [3000, 210]],
    roughFt: 0.8,
    waterFt: -34,
    look: {
      low: '#5d7040', high: '#77754f', sky: ['#86aed2', '#cbd9e2'], haze: 0.7, sun: NOON, clouds: FAIR, trees: 520, rocks: 90, grass: 1500,
      ridges: [{ kind: 'peaks', mrad: [44, 62], color: '#8797a8', snow: true }],
    },
  },
  canyon: {
    profile: [[0, 0], [8, 0], [50, -8], [200, -14], [350, -20], [500, -22], [650, -8], [800, 40], [950, 110], [1150, 150], [3000, 170]],
    walls: { halfFt: 40, runFt: 110, riseFt: 130 },
    roughFt: 1.5,
    look: { low: '#a0693f', high: '#7e4630', strata: true, sky: ['#6ea3da', '#c2d8ea'], sun: NOON, trees: 60, rocks: 420, bushes: 160 },
  },

  // Long range
  ranch: {
    profile: [[0, 0], [8, 0], [60, -9], [200, -16], [300, -18], [400, -15], [500, -8], [650, 5], [800, 23], [1000, 49], [1200, 75], [1500, 112], [1900, 145], [3000, 150]],
    mounds: [{ yd: 408, xFt: -26, ft: 3, longFt: 70, wideFt: 60 }, { yd: 660, xFt: 25, ft: 4, longFt: 110, wideFt: 90 }, { yd: 1015, xFt: 126, ft: 5, longFt: 160, wideFt: 130 }],
    roughFt: 0.8,
    flags: sides([[200, 36], [500, 62], [800, 100]]),
    props: [
      { kind: 'barn', yd: 880, xFt: -165 }, { kind: 'silo', yd: 885, xFt: -205 },
      { kind: 'fence', yd: 240, xFt: -160, toYd: 240, toXFt: 160 }, { kind: 'fence', yd: 720, xFt: -260, toYd: 720, toXFt: 300 },
      { kind: 'bale', yd: 450, xFt: 95 }, { kind: 'bale', yd: 470, xFt: 70 }, { kind: 'bale', yd: 560, xFt: -120 }, { kind: 'bale', yd: 620, xFt: 130 },
    ],
    look: {
      low: '#577634', high: '#748040', haze: 0.7, sky: ['#5f9bd8', '#cfe2ee'], sun: NOON, clouds: { count: 34, color: '#ffffff', opacity: 0.95 },
      ridges: [{ kind: 'hills', mrad: [32, 43], color: '#6f8d9f' }], tree: 'round', trees: 260, treeFt: [14, 34], rocks: 30, bushes: 150, grass: 3500,
    },
  },
  desert: {
    profile: [[0, 0], [8, 0], [60, -9], [200, -15], [300, -13], [400, -5], [550, 5], [700, 21], [850, 38], [1000, 60], [1200, 92], [1500, 135], [1900, 175], [3000, 180]],
    mounds: [
      { yd: 304, xFt: -30, ft: 9, longFt: 45, wideFt: 60 }, { yd: 405, xFt: 30, ft: 11, longFt: 55, wideFt: 75 }, { yd: 556, xFt: -34, ft: 13, longFt: 65, wideFt: 90 },
      { yd: 706, xFt: 63, ft: 14, longFt: 80, wideFt: 110 }, { yd: 858, xFt: -115, ft: 16, longFt: 90, wideFt: 120 },
    ],
    roughFt: 1.8,
    flags: sides([[250, 50], [450, 62], [650, 100], [900, 90]]),
    look: {
      low: '#a98a63', high: '#8a6d52', cliff: '#6f5240', sky: ['#7f8fc0', '#f3c79c'], haze: 0.7, sun: GOLDEN, clouds: { count: 16, color: '#ffd9b8', opacity: 0.8 },
      ridges: [{ kind: 'mesa', mrad: [30, 47], color: '#a87870' }], tree: 'juniper', trees: 90, treeFt: [7, 13], rocks: 520, bushes: 700,
    },
  },
  lane: {
    profile: [[0, 0], [8, 0], [60, -5], [150, -8], [300, -7], [400, -1], [500, 8], [600, 19], [700, 32], [900, 60], [1200, 100], [1500, 142], [1900, 180], [3000, 190]],
    roughFt: 0.4,
    flags: sides([[200, 40], [400, 60], [600, 70], [800, 72]]),
    props: [{ kind: 'fence', yd: 130, xFt: 78, toYd: 720, toXFt: 78 }, { kind: 'fence', yd: 130, xFt: -78, toYd: 720, toXFt: -78 }],
    look: {
      low: '#547038', high: '#5f7340', lane: { halfFt: 74, color: '#6d8a43' }, sky: ['#93a3b0', '#cdd5d8'], haze: 0.8, sun: OVERCAST, ambient: 1.5, shadow: 0.15,
      clouds: { count: 60, color: '#e4e9ec', opacity: 0.7 }, trees: 1150, clearFt: 88, treeFt: [20, 44], rocks: 0, bushes: 200, grass: 1200,
    },
  },
  quarry: {
    profile: [[0, 0], [8, 0], [60, -6], [250, -10], [314, -10], [326, 12], [341, 13], [352, 27], [380, 28], [500, 44], [1000, 90], [1500, 137], [1900, 175], [3000, 180]],
    mounds: [{ yd: 270, xFt: -105, ft: 13, longFt: 45, wideFt: 45 }, { yd: 292, xFt: 105, ft: 10, longFt: 40, wideFt: 50 }],
    roughFt: 0.7,
    flags: sides([[150, 30], [292, 68]]),
    props: [{ kind: 'digger', yd: 285, xFt: 42 }, { kind: 'barrels', yd: 240, xFt: -52, count: 5 }],
    look: {
      low: '#978c7c', high: '#a39a88', cliff: '#4d4844', strata: true, sky: ['#7ea9cf', '#d9dfdf'], sun: NOON, clouds: FAIR,
      ridges: [{ kind: 'hills', mrad: [32, 42], color: '#8b99a0' }], tree: 'round', trees: 160, treeFromFt: 1180, treeFt: [10, 22], rocks: 420, bushes: 60,
    },
  },
  prairie: {
    profile: [[0, 0], [8, 0], [80, -9], [200, -15], [280, -10], [340, -17], [420, -8], [480, -14], [560, -2], [630, -8], [720, 7], [790, 1], [900, 18], [1000, 24], [1200, 50], [1500, 80], [1900, 105], [3000, 110]],
    roughFt: 1,
    flags: sides([[200, 38], [480, 76], [820, 110]]),
    look: {
      low: '#6d7a3a', high: '#8f8446', haze: 0.7, sky: ['#5b93cc', '#d8e3e4'], sun: { color: '#ffe6b8', power: 2, from: [-600, 600, 400] },
      clouds: { count: 44, color: '#ffffff', opacity: 1 }, ridges: [{ kind: 'hills', mrad: [24, 32], color: '#8fa0a0' }],
      tree: 'round', trees: 45, treeFt: [14, 28], rocks: 40, bushes: 260, grass: 5200,
    },
  },
  grassland: {
    profile: [[0, 0], [8, 0], [60, -7], [200, -12], [400, -11], [500, -7], [600, 0], [800, 14], [1000, 32], [1200, 52], [1500, 85], [1900, 115], [3000, 120]],
    roughFt: 0.9,
    flags: [...sides([[100, 21], [200, 36], [300, 48], [500, 70], [700, 85], [800, 130], [900, 110]]), [400, 8], [600, -38], [800, -10]],
    look: {
      low: '#94712f', high: '#ab8a46', haze: 0.7, sky: ['#7d97c4', '#f6d3a0'], sun: GOLDEN, clouds: { count: 24, color: '#ffe2c0', opacity: 0.85 },
      ridges: [{ kind: 'hills', mrad: [28, 40], color: '#a08c8c' }], tree: 'round', trees: 26, treeFt: [16, 30], rocks: 20, bushes: 90, grass: 7500, air: 'dust',
    },
  },
  basin: {
    profile: [[0, 0], [8, 0], [50, -14], [200, -50], [500, -76], [800, -76], [1000, -62], [1150, -46], [1300, -28], [1500, 4], [1800, 40], [2200, 60], [3000, 62]],
    mounds: [{ yd: 720, xFt: -190, ft: 30, longFt: 200, wideFt: 90 }, { yd: 900, xFt: 260, ft: 38, longFt: 220, wideFt: 110 }],
    roughFt: 2,
    flags: sides([[600, 80], [1000, 160], [1300, 130]]),
    look: {
      low: '#8f7753', high: '#775c43', cliff: '#6b4c38', strata: true, sky: ['#4f8bd0', '#d6e2ea'], haze: 0.45, sun: NOON, clouds: { count: 18, color: '#ffffff', opacity: 0.8 },
      ridges: [{ kind: 'peaks', mrad: [26, 50], color: '#74879f', snow: true }, { kind: 'mesa', mrad: [12, 25], color: '#a5796a' }],
      tree: 'juniper', trees: 120, treeFt: [8, 15], rocks: 420, bushes: 1100,
    },
  },
  snowfield: {
    profile: [[0, 0], [8, 0], [60, -6], [200, -10], [380, -10], [430, -9], [570, 4], [630, 5], [720, 16], [1000, 58], [1200, 88], [1500, 130], [1900, 170], [3000, 175]],
    roughFt: 0.5,
    flags: sides([[200, 36], [500, 56], [800, 90]]),
    look: {
      low: '#dfe6ec', high: '#cdd7e0', cliff: '#aab4bf', sky: ['#9fabb8', '#d9dfe4'], haze: 1.4, sun: OVERCAST, ambient: 1.3, shadow: 0.18,
      clouds: { count: 40, color: '#eef1f4', opacity: 0.6 }, ridges: [{ kind: 'peaks', mrad: [33, 56], color: '#8494a8', snow: true }],
      tree: 'snowpine', trees: 620, clearFt: 60, treeFt: [16, 38], rocks: 70, rock: '#77808a', bushes: 0, air: 'snow',
    },
  },

  // Rimfire
  farm: {
    profile: [[0, 0], [8, 0], [30, -1.6], [50, -2.2], [100, -3], [150, -2], [200, 1.5], [250, 6], [400, 24], [800, 62], [1500, 122], [1900, 150], [3000, 155]],
    roughFt: 0.4,
    flags: sides([[100, 21], [220, 50]]),
    props: [
      { kind: 'barn', yd: 330, xFt: -62 }, { kind: 'silo', yd: 335, xFt: -90 }, { kind: 'fence', yd: 70, xFt: 40, toYd: 285, toXFt: 62 }, { kind: 'fence', yd: 285, xFt: -120, toYd: 285, toXFt: 120 },
      { kind: 'bale', yd: 130, xFt: -27 }, { kind: 'bale', yd: 137, xFt: -21 }, { kind: 'bale', yd: 180, xFt: 38 }, { kind: 'bale', yd: 235, xFt: -34 }, { kind: 'bale', yd: 240, xFt: 52 },
    ],
    look: {
      low: '#64853a', high: '#8b9a4c', sky: ['#62a0dc', '#d2e4ee'], sun: NOON, clouds: { count: 30, color: '#ffffff', opacity: 0.95 }, ridges: [{ kind: 'hills', mrad: [32, 42], color: '#6f918c' }],
      tree: 'round', trees: 150, treeFromFt: 780, treeFt: [14, 30], rocks: 10, bushes: 120, grass: 4500,
    },
  },
  creek: {
    profile: [[0, 0], [8, 0], [30, -1.4], [48, -2.6], [53, -3.2], [57, -4.3], [67, -4.3], [71, -2.7], [75, -1.6], [100, 1], [125, 4], [150, 7.5], [200, 13], [300, 24], [800, 68], [1500, 130], [3000, 150]],
    roughFt: 0.4,
    waterFt: -3.05,
    flags: sides([[90, 20], [170, 38]]),
    look: {
      low: '#46602f', high: '#6b6a3f', sky: ['#8db0c2', '#dfe8dc'], haze: 2.6, sun: { color: '#fff0c4', power: 1.5, from: [500, 800, 200] }, clouds: FAIR,
      trees: 720, treeFromFt: 300, treeFt: [14, 40], rocks: 380, bushes: 420, grass: 3200,
    },
  },

  // Pistol
  plateBay: bay(22, { tree: 'round' }, [
    { kind: 'rack', yd: 15, xFt: 0, wideFt: 6, topFt: 4.86 }, { kind: 'logwall', yd: 21.2, xFt: 0, wideFt: 60, ft: 4.3 },
    { kind: 'barrels', yd: 18, xFt: -4.7, count: 1, high: 2 }, { kind: 'barrels', yd: 18.4, xFt: 4.9, count: 1, high: 2, color: '#a33b2e' },
  ]),
  gravelBay: bay(20, { low: '#8d8a84', high: '#9c988f', cliff: '#746452', sky: ['#93a3b0', '#cdd5d8'], sun: OVERCAST, ambient: 1.5, shadow: 0.15 }, [
    { kind: 'blocks', yd: 19, xFt: 0, wideFt: 60, ft: 4 }, { kind: 'barrels', yd: 15.5, xFt: -3.7, count: 1, high: 2, color: '#d08a2c' },
  ]),
  timberBay: bay(20, { cliff: '#7b5a3a', sky: ['#7d97c4', '#f6d3a0'], sun: GOLDEN, tree: 'round' }, [
    { kind: 'logwall', yd: 19.2, xFt: 0, wideFt: 60, ft: 5.2 }, { kind: 'barrels', yd: 16, xFt: 3.9, count: 1, high: 2, color: '#3c6b4a' }, { kind: 'tyres', yd: 15.8, xFt: -3.9, ft: 4.6 },
  ]),
  panelBay: bay(22, { cliff: '#75553c', trees: 240 }, [
    { kind: 'panel', yd: 20, xFt: -4.2, wideFt: 3, ft: 6.2 }, { kind: 'panel', yd: 20, xFt: 0, wideFt: 3, ft: 6.2 }, { kind: 'panel', yd: 20, xFt: 4.2, wideFt: 3, ft: 6.2 },
    { kind: 'barrels', yd: 18, xFt: -2, count: 1, high: 2 }, { kind: 'barrels', yd: 18, xFt: 2, count: 1, high: 2, color: '#a33b2e' },
  ]),
  street: {
    profile: [[0, 0], [66, 0], [90, 8], [200, 30], [400, 60], [3000, 62]],
    roughFt: 0, flags: [],
    props: [
      { kind: 'store', yd: 58, xFt: -15.5, wideFt: 11, ft: 12.5, color: '#7c5b43', sign: 'GENERAL STORE' }, { kind: 'store', yd: 58, xFt: -3.2, wideFt: 12.5, ft: 14.4, color: '#6d3f32', sign: 'SALOON' },
      { kind: 'store', yd: 58, xFt: 8.6, wideFt: 10, ft: 12, color: '#5d6256', sign: 'BANK' }, { kind: 'store', yd: 58, xFt: 19.4, wideFt: 10.5, ft: 13.4, color: '#75624a', sign: 'HOTEL' },
      { kind: 'barrels', yd: 54, xFt: -6.4, count: 2, color: DARK_WOOD }, { kind: 'barrels', yd: 53, xFt: 5.2, count: 1, color: DARK_WOOD }, { kind: 'trough', yd: 52, xFt: 0.6 },
    ],
    look: {
      low: '#b08a5c', high: '#c09a6a', sky: ['#7f93c4', '#f5caa0'], sun: GOLDEN, clouds: { count: 16, color: '#ffdcbc', opacity: 0.8 },
      tree: 'cactus', trees: 26, treeFromFt: 220, treeToFt: 1000, treeFt: [8, 14], rocks: 40, bushes: 60, ridges: [{ kind: 'mesa', mrad: [50, 80], color: '#a87568' }],
    },
  },

  // Plain on purpose, for precision work
  dotRange: { indoorYd: 12, profile: [[0, 0], [1, 0]], flags: [], props: [{ kind: 'board', yd: 5, xFt: 0, yFt: 5.08, wideFt: 2.75, ft: 1.02, color: '#3b3f44' }] },
  bullseyeRange: { indoorYd: 32, profile: [[0, 0], [1, 0]], flags: [], props: [] },
  plain: {
    profile: [[0, 0], [214, 0], [222, 11], [240, 13], [500, 32], [1000, 68], [1500, 104], [1900, 130], [3000, 135]],
    roughFt: 0, flags: sides([[100, 17], [200, 32]]),
    props: [],
    look: { low: '#6f8348', high: '#7a8a50', cliff: '#5b4733', sky: ['#7aa6d2', '#cfdde6'], sun: NOON, clouds: { count: 14, color: '#ffffff', opacity: 0.6 }, trees: 220, treeFromFt: 900, treeFt: [18, 34], rocks: 0 },
  },
};
TERRAINS.dotBoard = { ...TERRAINS.plain, props: [{ kind: 'board', yd: 100, xFt: 0, yFt: 1.9, wideFt: 7.4, ft: 2.3, color: '#33302b', posts: true }] };

/** Width and height that each kind of prop takes up at most, for the tests and for keeping trees off them. */
export const PROP_SIZES = {
  barn: () => [44, 34], silo: () => [14, 44], bale: () => [6, 5], digger: () => [30, 18], trough: () => [6, 2],
  barrels: p => [2 * p.count, 3 * (p.high || 1)], tyres: p => [2.6, p.ft], rack: p => [p.wideFt, p.topFt],
  logwall: p => [p.wideFt, p.ft], blocks: p => [p.wideFt, p.ft], panel: p => [p.wideFt, p.ft], store: p => [p.wideFt, p.ft], board: p => [p.wideFt, p.yFt + p.ft / 2],
};
