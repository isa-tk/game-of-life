(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LifePatterns = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PATTERNS = [
    {
      id: 'glider',
      key: '1',
      name: 'グライダー',
      en: 'Glider',
      tag: '移動体 (周期4)',
      desc: '4世代ごとに斜めへ1マス進む最小の移動物体。',
      cells: [
        [0, 1],
        [1, 2],
        [2, 0], [2, 1], [2, 2],
      ],
    },
    {
      id: 'lwss',
      key: '2',
      name: '軽量宇宙船',
      en: 'LWSS',
      tag: '宇宙船 (周期4)',
      desc: '水平方向に高速で航行する代表的な宇宙船パターン。',
      cells: [
        [0, 1], [0, 4],
        [1, 0],
        [2, 0], [2, 4],
        [3, 0], [3, 1], [3, 2], [3, 3],
      ],
    },
    {
      id: 'pulsar',
      key: '3',
      name: 'パルサー',
      en: 'Pulsar',
      tag: '振動子 (周期3)',
      desc: '48セルが美しい4回対称を保ちながら3世代周期で脈動します。',
      cells: [
        [0, 2], [0, 3], [0, 4], [0, 8], [0, 9], [0, 10],
        [2, 0], [3, 0], [4, 0], [2, 5], [3, 5], [4, 5],
        [2, 7], [3, 7], [4, 7], [2, 12], [3, 12], [4, 12],
        [5, 2], [5, 3], [5, 4], [5, 8], [5, 9], [5, 10],
        [7, 2], [7, 3], [7, 4], [7, 8], [7, 9], [7, 10],
        [8, 0], [9, 0], [10, 0], [8, 5], [9, 5], [10, 5],
        [8, 7], [9, 7], [10, 7], [8, 12], [9, 12], [10, 12],
        [12, 2], [12, 3], [12, 4], [12, 8], [12, 9], [12, 10],
      ],
    },
    {
      id: 'pentadecathlon',
      key: '4',
      name: 'ペンタデカスロン',
      en: 'Pentadecathlon',
      tag: '振動子 (周期15)',
      desc: 'わずか12セルから15世代もの長いリズムを刻む振動子。',
      cells: [
        [0, 2], [0, 7],
        [1, 0], [1, 1], [1, 3], [1, 4], [1, 5], [1, 6], [1, 8], [1, 9],
        [2, 2], [2, 7],
      ],
    },
    {
      id: 'gosper-gun',
      key: '5',
      name: 'グライダー銃',
      en: 'Gosper Glider Gun',
      tag: '無限成長 (周期30)',
      desc: '30世代ごとに新しいグライダーを発射し続ける歴史的パターン。',
      cells: [
        [4, 0], [4, 1], [5, 0], [5, 1],
        [2, 12], [2, 13], [3, 11], [3, 15], [4, 10], [4, 16],
        [5, 10], [5, 14], [5, 16], [5, 17], [6, 10], [6, 16],
        [7, 11], [7, 15], [8, 12], [8, 13],
        [0, 24], [1, 22], [1, 24], [2, 20], [2, 21],
        [3, 20], [3, 21], [4, 20], [4, 21], [5, 22], [5, 24], [6, 24],
        [2, 34], [2, 35], [3, 34], [3, 35],
      ],
    },
    {
      id: 'r-pentomino',
      key: '6',
      name: 'R-ペントミノ',
      en: 'R-pentomino',
      tag: '長寿カオス (1103世代)',
      desc: 'たった5セルからグライダーを放出しながら1103世代かけて安定します。',
      cells: [
        [0, 1], [0, 2],
        [1, 0], [1, 1],
        [2, 1],
      ],
    },
    {
      id: 'acorn',
      key: '7',
      name: 'どんぐり',
      en: 'Acorn',
      tag: '長寿カオス (5206世代)',
      desc: '7粒の種から5206世代にわたって633セルの森へ成長するメトセラ。',
      cells: [
        [0, 1],
        [1, 3],
        [2, 0], [2, 1], [2, 4], [2, 5], [2, 6],
      ],
    },
    {
      id: 'diehard',
      key: '8',
      name: 'ダイハード',
      en: 'Diehard',
      tag: '消滅劇 (130世代)',
      desc: '7セルから激しく展開したのち、130世代目に跡形もなく完全消滅します。',
      cells: [
        [0, 6],
        [1, 0], [1, 1],
        [2, 1], [2, 5], [2, 6], [2, 7],
      ],
    },
    {
      id: 'replicator',
      key: '9',
      name: '自己複製子',
      en: 'Replicator',
      tag: 'HighLife専用',
      desc: 'ルールを「HighLife (B36/S23)」にすると自分自身を次々と複製します。',
      recommendedRule: 'highlife',
      cells: [
        [0, 2], [0, 3], [0, 4],
        [1, 1], [1, 4],
        [2, 0], [2, 4],
        [3, 0], [3, 3],
        [4, 0], [4, 1], [4, 2],
      ],
    },
  ];

  const RULES = [
    {
      id: 'conway',
      name: "Conway's Life (B3/S23)",
      short: 'B3/S23',
      birth: [3],
      survive: [2, 3],
      desc: 'コンウェイの標準ルール。安定・振動・移動・カオスが絶妙に共存します。',
    },
    {
      id: 'highlife',
      name: 'HighLife (B36/S23)',
      short: 'B36/S23',
      birth: [3, 6],
      survive: [2, 3],
      desc: '周囲6セルでも誕生する拡張ルール。自己複製子（Replicator）が存在します。',
    },
    {
      id: 'daynight',
      name: 'Day & Night (B3678/S34678)',
      short: 'B3678/S34678',
      birth: [3, 6, 7, 8],
      survive: [3, 4, 6, 7, 8],
      desc: '生セルと死セルを反転しても同じ法則が成り立つ対称的な世界。',
    },
    {
      id: 'maze',
      name: 'Maze 迷路生成 (B3/S12345)',
      short: 'B3/S12345',
      birth: [3],
      survive: [1, 2, 3, 4, 5],
      desc: 'ランダムな種から有機的な迷路構造が自己組織化されます。',
    },
    {
      id: 'seeds',
      name: 'Seeds 爆発連鎖 (B2/S)',
      short: 'B2/S',
      birth: [2],
      survive: [],
      desc: '全セルが1世代で死ぬ一方、周囲2セルで次々と爆発的に連鎖誕生します。',
    },
  ];

  function normalizeCells(cells) {
    if (!cells.length) return { cells: [], rows: 0, cols: 0 };
    let minR = Infinity;
    let minC = Infinity;
    let maxR = -Infinity;
    let maxC = -Infinity;
    for (const [r, c] of cells) {
      if (r < minR) minR = r;
      if (c < minC) minC = c;
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    }
    const norm = cells.map(([r, c]) => [r - minR, c - minC]);
    return {
      cells: norm,
      rows: maxR - minR + 1,
      cols: maxC - minC + 1,
    };
  }

  function transformCells(cells, rotationSteps = 0, flipX = false) {
    let current = cells.map(([r, c]) => [r, c]);
    if (flipX) {
      current = current.map(([r, c]) => [r, -c]);
    }
    const rot = ((rotationSteps % 4) + 4) % 4;
    for (let i = 0; i < rot; i++) {
      current = current.map(([r, c]) => [c, -r]);
    }
    return normalizeCells(current);
  }

  return {
    PATTERNS,
    RULES,
    normalizeCells,
    transformCells,
  };
});
