'use strict';

const assert = require('assert');
const { GameOfLifeEngine } = require('../engine.js');
const { PATTERNS, RULES, transformCells } = require('../patterns.js');

function findById(id) {
  const p = PATTERNS.find((x) => x.id === id);
  assert(p, `Pattern not found: ${id}`);
  return p;
}

function snapshotCells(engine) {
  return Buffer.from(engine.cells).toString('hex');
}

// 1. Blinker (周期2振動子)
{
  const eng = new GameOfLifeEngine(15, 15);
  eng.placePattern([[0, 0], [0, 1], [0, 2]], 7, 7, true);
  assert.strictEqual(eng.population, 3);
  const s0 = snapshotCells(eng);
  eng.step();
  assert.strictEqual(eng.population, 3);
  assert.notStrictEqual(snapshotCells(eng), s0);
  eng.step();
  assert.strictEqual(snapshotCells(eng), s0, 'Blinker should return to initial state at gen 2');
}

// 2. Glider (4世代で (+1, +1) 平行移動 & トーラス境界ループ確認)
{
  const eng = new GameOfLifeEngine(10, 10);
  eng.wrap = true;
  const glider = findById('glider');
  eng.placePattern(glider.cells, 5, 5, true);
  const s0 = snapshotCells(eng);
  // 10x10 トーラス盤面では 4 * 10 = 40世代で元の座標に完全復帰する
  for (let i = 0; i < 40; i++) eng.step();
  assert.strictEqual(eng.population, 5);
  assert.strictEqual(snapshotCells(eng), s0, 'Glider on 10x10 torus must return after 40 gens');
}

// 3. Pulsar (48セル・厳密に周期3)
{
  const eng = new GameOfLifeEngine(30, 30);
  const pulsar = findById('pulsar');
  eng.placePattern(pulsar.cells, 15, 15, true);
  assert.strictEqual(eng.population, 48);
  const s0 = snapshotCells(eng);
  eng.step();
  assert.notStrictEqual(snapshotCells(eng), s0);
  eng.step();
  assert.notStrictEqual(snapshotCells(eng), s0);
  eng.step();
  assert.strictEqual(snapshotCells(eng), s0, 'Pulsar must have exact period 3');
}

// 4. Pentadecathlon (厳密に周期15)
{
  const eng = new GameOfLifeEngine(30, 30);
  const penta = findById('pentadecathlon');
  eng.placePattern(penta.cells, 15, 15, true);
  const s0 = snapshotCells(eng);
  for (let g = 1; g <= 15; g++) {
    eng.step();
    if (g < 15) {
      assert.notStrictEqual(snapshotCells(eng), s0, `Pentadecathlon should not repeat at gen ${g}`);
    }
  }
  assert.strictEqual(snapshotCells(eng), s0, 'Pentadecathlon must have exact period 15');
}

// 5. Gosper Glider Gun (30世代ごとにグライダー +5セル生成)
{
  const eng = new GameOfLifeEngine(120, 90);
  eng.wrap = false;
  const gun = findById('gosper-gun');
  eng.placePattern(gun.cells, 25, 35, true);
  assert.strictEqual(eng.population, 36);
  for (let i = 0; i < 30; i++) eng.step();
  const pop30 = eng.population;
  for (let i = 0; i < 30; i++) eng.step();
  const pop60 = eng.population;
  for (let i = 0; i < 30; i++) eng.step();
  const pop90 = eng.population;
  assert.strictEqual(pop60 - pop30, 5, 'Glider gun must emit 1 glider (+5 cells) between gen 30 and 60');
  assert.strictEqual(pop90 - pop60, 5, 'Glider gun must emit 1 glider (+5 cells) between gen 60 and 90');
}

// 6. Diehard (厳密に130世代目で生セル0になり完全消滅)
{
  const eng = new GameOfLifeEngine(80, 80);
  eng.wrap = false;
  const diehard = findById('diehard');
  eng.placePattern(diehard.cells, 40, 40, true);
  assert.strictEqual(eng.population, 7);
  for (let g = 1; g <= 129; g++) {
    eng.step();
    assert(eng.population > 0, `Diehard must still be alive at gen ${g}`);
  }
  eng.step(); // gen 130
  assert.strictEqual(eng.population, 0, 'Diehard must vanish completely at exact gen 130');
}

// 7. HighLife Replicator (HighLife B36/S23 で複製増殖)
{
  const eng = new GameOfLifeEngine(80, 80);
  const hl = RULES.find((r) => r.id === 'highlife');
  eng.setRule(hl.birth, hl.survive);
  const rep = findById('replicator');
  eng.placePattern(rep.cells, 40, 40, true);
  assert.strictEqual(eng.population, 12);
  for (let i = 0; i < 12; i++) eng.step();
  assert.strictEqual(eng.population, 24, 'HighLife Replicator must double to 24 cells after 12 gens');
}

// 8. Checkpoint (Rewind) & Undo & Stamp Rotation
{
  const eng = new GameOfLifeEngine(20, 20);
  const glider = findById('glider');
  eng.placePattern(glider.cells, 10, 10, true);
  const s0 = snapshotCells(eng);
  eng.saveCheckpoint();
  for (let i = 0; i < 7; i++) eng.step();
  assert.notStrictEqual(snapshotCells(eng), s0);
  assert(eng.restoreCheckpoint());
  assert.strictEqual(eng.generation, 0);
  assert.strictEqual(snapshotCells(eng), s0);

  const r4 = transformCells(glider.cells, 4, false);
  const r0 = transformCells(glider.cells, 0, false);
  assert.strictEqual(r4.cells.length, r0.cells.length);
}

console.log('ALL 8 CELLULAR AUTOMATON TESTS PASSED!');
