export const MAIN_TRACK = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0]
];

export const SAFE_INDICES = [0, 8, 13, 21, 26, 34, 39, 47];

export const PLAYER_CONFIGS = [
  {
    id: 0,
    name: 'You (Red)',
    bg: 'bg-red-500',
    text: 'text-red-400',
    startIdx: 0,
    homeStretch: [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
    yard: [[2,2],[2,3],[3,2],[3,3]]
  },
  {
    id: 1,
    name: 'Chinedu_Boss',
    bg: 'bg-yellow-400',
    text: 'text-yellow-300',
    startIdx: 26,
    homeStretch: [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
    yard: [[11,11],[11,12],[12,11],[12,12]]
  },
  {
    id: 2,
    name: 'Tunde_King',
    bg: 'bg-emerald-500',
    text: 'text-emerald-400',
    startIdx: 13,
    homeStretch: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
    yard: [[2,11],[2,12],[3,11],[3,12]]
  },
  {
    id: 3,
    name: 'Zainab_Vibes',
    bg: 'bg-blue-500',
    text: 'text-blue-400',
    startIdx: 39,
    homeStretch: [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
    yard: [[11,2],[11,3],[12,2],[12,3]]
  }
];

export const NAIJA_BANTER = {
  roll6: [
    'Oya! Six don land, make we scatter yard!',
    'Double trouble! Who dey near my lane?',
    'Sharp guy! Seed don enter battlefield!'
  ],
  capture: [
    'WOTOWOTO!! Go back to your village yard!',
    'E shock you?! Nobody safe for Smart Ludo!',
    'Omo I don chop your seed! Clean sweep!'
  ],
  aiTurn: [
    'Make I calculate this angle well well...',
    'Abeg no cut me o, I dey manage this seed!',
    'Watch how Naija Ludo pro dey move!'
  ],
  aiWin: [
    'GG! Smart Ludo champion of Lagos!',
    'Too easy! Run am back if you get mind!'
  ]
};

export const PIP_PATTERNS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};
