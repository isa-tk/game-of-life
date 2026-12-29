(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LifeEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TRAIL_MAX = 6;
  const HISTORY_LIMIT = 180;
  const UNDO_LIMIT = 25;

  function listToMask(list) {
    let mask = 0;
    for (const n of list) {
      if (n >= 0 && n <= 8) mask |= 1 << n;
    }
    return mask;
  }

  function maskToList(mask) {
    const out = [];
    for (let i = 0; i <= 8; i++) {
      if (mask & (1 << i)) out.push(i);
    }
    return out;
  }

  function formatRuleString(birthMask, surviveMask) {
    return `B${maskToList(birthMask).join('')}/S${maskToList(surviveMask).join('')}`;
  }

  class GameOfLifeEngine {
    constructor(cols = 120, rows = 80) {
      this.birthMask = 1 << 3; // B3
      this.surviveMask = (1 << 2) | (1 << 3); // S23
      this.wrap = true;
      this.undoStack = [];
      this.checkpoint = null;
      this.resize(cols, rows, false);
    }

    resize(cols, rows, preserveCenter = true) {
      const nextCols = Math.max(10, Math.floor(cols));
      const nextRows = Math.max(10, Math.floor(rows));
      const prevCols = this.cols || 0;
      const prevRows = this.rows || 0;
      const prevCells = this.cells;
      const prevAges = this.ages;

      this.cols = nextCols;
      this.rows = nextRows;
      const size = nextCols * nextRows;

      this.cells = new Uint8Array(size);
      this.nextCells = new Uint8Array(size);
      this.ages = new Uint16Array(size);
      this.nextAges = new Uint16Array(size);
      this.trails = new Uint8Array(size);

      if (preserveCenter && prevCells && prevCols > 0 && prevRows > 0) {
        const rowOffset = Math.floor((nextRows - prevRows) / 2);
        const colOffset = Math.floor((nextCols - prevCols) / 2);
        for (let r = 0; r < prevRows; r++) {
          const nr = r + rowOffset;
          if (nr < 0 || nr >= nextRows) continue;
          for (let c = 0; c < prevCols; c++) {
            const nc = c + colOffset;
            if (nc < 0 || nc >= nextCols) continue;
            const oldIdx = r * prevCols + c;
            if (prevCells[oldIdx]) {
              const newIdx = nr * nextCols + nc;
              this.cells[newIdx] = 1;
              this.ages[newIdx] = prevAges ? prevAges[oldIdx] || 1 : 1;
            }
          }
        }
      }

      this.generation = 0;
      this.lastBirths = 0;
      this.lastDeaths = 0;
      this.undoStack = [];
      this.checkpoint = null;
      this.recount();
      this.resetHistory();
    }

    setRule(birthList, surviveList) {
      this.birthMask = listToMask(birthList);
      this.surviveMask = listToMask(surviveList);
    }

    setRuleMasks(birthMask, surviveMask) {
      this.birthMask = birthMask & 0x1ff;
      this.surviveMask = surviveMask & 0x1ff;
    }

    getRuleString() {
      return formatRuleString(this.birthMask, this.surviveMask);
    }

    recount() {
      let pop = 0;
      for (let i = 0; i < this.cells.length; i++) {
        pop += this.cells[i];
      }
      this.population = pop;
      return pop;
    }

    resetHistory() {
      this.history = [this.population];
    }

    pushHistory(pop) {
      this.history.push(pop);
      if (this.history.length > HISTORY_LIMIT) {
        this.history.shift();
      }
    }

    pushUndo() {
      this.undoStack.push({
        cells: new Uint8Array(this.cells),
        ages: new Uint16Array(this.ages),
        trails: new Uint8Array(this.trails),
        generation: this.generation,
      });
      if (this.undoStack.length > UNDO_LIMIT) {
        this.undoStack.shift();
      }
    }

    undo() {
      if (!this.undoStack.length) return false;
      const snap = this.undoStack.pop();
      if (snap.cells.length !== this.cells.length) return false;
      this.cells.set(snap.cells);
      this.ages.set(snap.ages);
      this.trails.set(snap.trails);
      this.generation = snap.generation;
      this.lastBirths = 0;
      this.lastDeaths = 0;
      this.recount();
      this.resetHistory();
      return true;
    }

    saveCheckpoint() {
      this.checkpoint = {
        cols: this.cols,
        rows: this.rows,
        cells: new Uint8Array(this.cells),
        ages: new Uint16Array(this.ages),
      };
    }

    hasCheckpoint() {
      return Boolean(
        this.checkpoint &&
          this.checkpoint.cols === this.cols &&
          this.checkpoint.rows === this.rows
      );
    }

    restoreCheckpoint() {
      if (!this.hasCheckpoint()) return false;
      this.cells.set(this.checkpoint.cells);
      this.ages.set(this.checkpoint.ages);
      this.trails.fill(0);
      this.generation = 0;
      this.lastBirths = 0;
      this.lastDeaths = 0;
      this.recount();
      this.resetHistory();
      return true;
    }

    clear(recordUndo = true) {
      if (recordUndo && this.population > 0) this.pushUndo();
      this.cells.fill(0);
      this.ages.fill(0);
      this.trails.fill(0);
      this.generation = 0;
      this.population = 0;
      this.lastBirths = 0;
      this.lastDeaths = 0;
      this.checkpoint = null;
      this.resetHistory();
    }

    randomize(density = 0.24, recordUndo = true, rng = Math.random) {
      if (recordUndo) this.pushUndo();
      const p = Math.max(0.01, Math.min(0.95, density));
      let pop = 0;
      for (let i = 0; i < this.cells.length; i++) {
        const alive = rng() < p ? 1 : 0;
        this.cells[i] = alive;
        this.ages[i] = alive ? 1 : 0;
        this.trails[i] = 0;
        pop += alive;
      }
      this.generation = 0;
      this.population = pop;
      this.lastBirths = 0;
      this.lastDeaths = 0;
      this.saveCheckpoint();
      this.resetHistory();
    }

    setCell(row, col, alive) {
      let r = row;
      let c = col;
      if (this.wrap) {
        r = ((r % this.rows) + this.rows) % this.rows;
        c = ((c % this.cols) + this.cols) % this.cols;
      } else if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
        return false;
      }

      const idx = r * this.cols + c;
      const val = alive ? 1 : 0;
      if (this.cells[idx] === val) return false;

      if (val === 1) {
        this.cells[idx] = 1;
        this.ages[idx] = 1;
        this.trails[idx] = 0;
        this.population++;
      } else {
        this.cells[idx] = 0;
        this.ages[idx] = 0;
        this.trails[idx] = TRAIL_MAX;
        this.population--;
      }
      return true;
    }

    getCell(row, col) {
      if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return 0;
      return this.cells[row * this.cols + col];
    }

    placePattern(cellsList, centerRow, centerCol, clearFirst = false, recordUndo = true) {
      if (!cellsList || !cellsList.length) return 0;
      if (recordUndo) this.pushUndo();

      if (clearFirst) {
        this.cells.fill(0);
        this.ages.fill(0);
        this.trails.fill(0);
        this.generation = 0;
        this.population = 0;
      }

      let maxR = 0;
      let maxC = 0;
      for (const [r, c] of cellsList) {
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      }
      const startR = Math.floor(centerRow - Math.floor(maxR / 2));
      const startC = Math.floor(centerCol - Math.floor(maxC / 2));

      let placed = 0;
      for (const [dr, dc] of cellsList) {
        if (this.setCell(startR + dr, startC + dc, 1)) {
          placed++;
        }
      }

      if (clearFirst || this.generation === 0) {
        this.saveCheckpoint();
      }
      this.resetHistory();
      return placed;
    }

    step() {
      const cols = this.cols;
      const rows = this.rows;
      const src = this.cells;
      const dst = this.nextCells;
      const ages = this.ages;
      const dstAges = this.nextAges;
      const trails = this.trails;
      const birthMask = this.birthMask;
      const surviveMask = this.surviveMask;
      const wrap = this.wrap;

      let pop = 0;
      let births = 0;
      let deaths = 0;

      for (let r = 0; r < rows; r++) {
        const rUp = r === 0 ? (wrap ? rows - 1 : -1) : r - 1;
        const rDn = r === rows - 1 ? (wrap ? 0 : -1) : r + 1;

        const rowOff = r * cols;
        const upOff = rUp >= 0 ? rUp * cols : -1;
        const dnOff = rDn >= 0 ? rDn * cols : -1;

        for (let c = 0; c < cols; c++) {
          const cLt = c === 0 ? (wrap ? cols - 1 : -1) : c - 1;
          const cRt = c === cols - 1 ? (wrap ? 0 : -1) : c + 1;

          let n = 0;
          if (upOff >= 0) {
            if (cLt >= 0) n += src[upOff + cLt];
            n += src[upOff + c];
            if (cRt >= 0) n += src[upOff + cRt];
          }
          if (cLt >= 0) n += src[rowOff + cLt];
          if (cRt >= 0) n += src[rowOff + cRt];
          if (dnOff >= 0) {
            if (cLt >= 0) n += src[dnOff + cLt];
            n += src[dnOff + c];
            if (cRt >= 0) n += src[dnOff + cRt];
          }

          const idx = rowOff + c;
          const cur = src[idx];
          let next = 0;
          if (cur === 1) {
            next = (surviveMask & (1 << n)) !== 0 ? 1 : 0;
          } else {
            next = (birthMask & (1 << n)) !== 0 ? 1 : 0;
          }

          dst[idx] = next;
          if (next === 1) {
            pop++;
            if (cur === 1) {
              const nextAge = ages[idx] + 1;
              dstAges[idx] = nextAge > 65534 ? 65534 : nextAge;
            } else {
              dstAges[idx] = 1;
              births++;
            }
            trails[idx] = 0;
          } else {
            dstAges[idx] = 0;
            if (cur === 1) {
              deaths++;
              trails[idx] = TRAIL_MAX;
            } else if (trails[idx] > 0) {
              trails[idx]--;
            }
          }
        }
      }

      this.cells = dst;
      this.nextCells = src;
      this.ages = dstAges;
      this.nextAges = ages;

      this.generation++;
      this.population = pop;
      this.lastBirths = births;
      this.lastDeaths = deaths;
      this.pushHistory(pop);

      return {
        generation: this.generation,
        population: pop,
        births,
        deaths,
      };
    }
  }

  return {
    GameOfLifeEngine,
    TRAIL_MAX,
    listToMask,
    maskToList,
    formatRuleString,
  };
});
