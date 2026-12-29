(function () {
  'use strict';

  const { GameOfLifeEngine, TRAIL_MAX } = window.LifeEngine;
  const { PATTERNS, RULES, transformCells } = window.LifePatterns;
  const audio = new window.PixelAudio();

  // ピクセルテーマ定義
  const THEMES = {
    classic: {
      dead: '#05070c',
      boardBg: '#000000',
      grid: '#18202c',
      border: '#334155',
      alive: () => '#ffffff',
      trail: (t) => `rgba(56, 189, 248, ${(t / TRAIL_MAX) * 0.24})`,
      sparkLine: '#38bdf8',
      sparkFill: 'rgba(56, 189, 248, 0.18)',
    },
    bio: {
      dead: '#050811',
      boardBg: '#070b16',
      grid: '#151f32',
      border: '#2dd4bf',
      alive: (age) => {
        if (age <= 1) return '#67e8f9'; // 誕生直後: シアン
        if (age <= 5) return '#2dd4bf'; // 若年: ティール
        if (age <= 20) return '#facc15'; // 成熟: ゴールド
        return '#fb7185'; // 長寿安定: コーラル
      },
      trail: (t) => `rgba(45, 212, 191, ${(t / TRAIL_MAX) * 0.25})`,
      sparkLine: '#2dd4bf',
      sparkFill: 'rgba(45, 212, 191, 0.18)',
    },
    emerald: {
      dead: '#020b05',
      boardBg: '#031208',
      grid: '#0c2915',
      border: '#22c55e',
      alive: (age) => (age <= 1 ? '#bbf7d0' : '#4ade80'),
      trail: (t) => `rgba(34, 197, 94, ${(t / TRAIL_MAX) * 0.28})`,
      sparkLine: '#4ade80',
      sparkFill: 'rgba(74, 222, 128, 0.18)',
    },
    paper: {
      dead: '#e2e8f0',
      boardBg: '#ffffff',
      grid: '#e2e8f0',
      border: '#64748b',
      alive: (age) => (age <= 1 ? '#0d9488' : '#0f172a'),
      trail: (t) => `rgba(13, 148, 136, ${(t / TRAIL_MAX) * 0.2})`,
      sparkLine: '#0f766e',
      sparkFill: 'rgba(15, 118, 110, 0.15)',
    },
  };

  // --- アプリ状態 ---
  const engine = new GameOfLifeEngine(120, 80);
  const state = {
    running: false,
    speed: 18, // 世代/秒
    density: 0.24,
    theme: 'classic',
    showGrid: true,
    showTrail: true,
    tool: 'draw', // 'draw' | 'erase' | 'pan' | 'stamp'
    brush: '1', // '1' | '3' | 'spray'
    activePattern: null,
    stampRot: 0,
    stampFlip: false,
    cellPx: 10,
    offsetX: 0,
    offsetY: 0,
    hoverRow: -1,
    hoverCol: -1,
    pointerDown: false,
    dragButton: 0,
    lastCell: null,
    panStart: null,
    stepAccumulator: 0,
    lastFrameTime: performance.now(),
    measuredFps: 0,
  };

  // --- DOM 参照 ---
  const container = document.getElementById('canvasContainer');
  const canvas = document.getElementById('lifeCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const sparkCanvas = document.getElementById('sparkCanvas');
  const sparkCtx = sparkCanvas.getContext('2d');

  const statGen = document.getElementById('statGen');
  const statPop = document.getElementById('statPop');
  const statDelta = document.getElementById('statDelta');
  const statRule = document.getElementById('statRule');
  const coordText = document.getElementById('coordText');
  const toolHintText = document.getElementById('toolHintText');
  const fpsBadge = document.getElementById('fpsBadge');
  const densityBadge = document.getElementById('densityBadge');

  const playBtn = document.getElementById('playBtn');
  const stepBtn = document.getElementById('stepBtn');
  const rewindBtn = document.getElementById('rewindBtn');
  const randomBtn = document.getElementById('randomBtn');
  const undoBtn = document.getElementById('undoBtn');
  const clearBtn = document.getElementById('clearBtn');

  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomFitBtn = document.getElementById('zoomFitBtn');
  const gridToggleBtn = document.getElementById('gridToggleBtn');
  const trailToggleBtn = document.getElementById('trailToggleBtn');

  const speedSlider = document.getElementById('speedSlider');
  const speedValue = document.getElementById('speedValue');
  const densitySlider = document.getElementById('densitySlider');
  const densityValue = document.getElementById('densityValue');

  const stampBanner = document.getElementById('stampBanner');
  const stampName = document.getElementById('stampName');
  const rotateStampBtn = document.getElementById('rotateStampBtn');
  const flipStampBtn = document.getElementById('flipStampBtn');
  const cancelStampBtn = document.getElementById('cancelStampBtn');

  const patternGrid = document.getElementById('patternGrid');
  const themeSelect = document.getElementById('themeSelect');
  const sizeSelect = document.getElementById('sizeSelect');
  const ruleSelect = document.getElementById('ruleSelect');
  const ruleDesc = document.getElementById('ruleDesc');
  const birthBits = document.getElementById('birthBits');
  const surviveBits = document.getElementById('surviveBits');

  const audioBtn = document.getElementById('audioBtn');
  const helpBtn = document.getElementById('helpBtn');
  const helpModal = document.getElementById('helpModal');
  const closeHelpBtn = document.getElementById('closeHelpBtn');

  // --- キャンバスサイズ & フィット計算 ---
  function resizeCanvas(fitAfter = false) {
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (fitAfter) fitBoard();
  }

  function fitBoard() {
    const rect = container.getBoundingClientRect();
    const padX = 28;
    const padY = 68;
    const availW = Math.max(120, rect.width - padX);
    const availH = Math.max(120, rect.height - padY);
    const px = Math.max(3, Math.floor(Math.min(availW / engine.cols, availH / engine.rows)));
    state.cellPx = px;
    const boardW = engine.cols * px;
    const boardH = engine.rows * px;
    state.offsetX = Math.floor((rect.width - boardW) / 2);
    state.offsetY = Math.floor((rect.height - 36 - boardH) / 2);
  }

  function zoomAt(factor, centerX, centerY) {
    const rect = container.getBoundingClientRect();
    const cx = centerX !== undefined ? centerX : rect.width / 2;
    const cy = centerY !== undefined ? centerY : rect.height / 2;
    const prevPx = state.cellPx;
    let nextPx = factor > 1 ? Math.ceil(prevPx * factor) : Math.floor(prevPx * factor);
    if (nextPx === prevPx) nextPx += factor > 1 ? 1 : -1;
    nextPx = Math.max(2, Math.min(42, nextPx));
    if (nextPx === prevPx) return;

    const worldX = (cx - state.offsetX) / prevPx;
    const worldY = (cy - state.offsetY) / prevPx;
    state.cellPx = nextPx;
    state.offsetX = Math.round(cx - worldX * nextPx);
    state.offsetY = Math.round(cy - worldY * nextPx);
  }

  function screenToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const col = Math.floor((x - state.offsetX) / state.cellPx);
    const row = Math.floor((y - state.offsetY) / state.cellPx);
    return { row, col, x, y };
  }

  // --- 再生 / ステップ操作 ---
  function setRunning(next) {
    if (next && !state.running && engine.generation === 0 && engine.population > 0) {
      engine.saveCheckpoint();
    }
    state.running = next;
    state.stepAccumulator = 0;
    playBtn.classList.toggle('running', next);
    playBtn.innerHTML = next ? '⏸ <span>一時停止</span>' : '▶ <span>再生</span>';
    fpsBadge.textContent = next ? `${state.speed} 世代/秒` : '停止中';
    syncActionButtons();
  }

  function doSingleStep() {
    if (engine.generation === 0 && engine.population > 0 && !engine.hasCheckpoint()) {
      engine.saveCheckpoint();
    }
    const res = engine.step();
    audio.playStep({
      births: res.births,
      deaths: res.deaths,
      population: res.population,
      totalCells: engine.cols * engine.rows,
    });
    updateHud();
    drawSparkline();
  }

  function syncActionButtons() {
    undoBtn.disabled = engine.undoStack.length === 0;
    rewindBtn.disabled = !engine.hasCheckpoint() || engine.generation === 0;
  }

  function updateHud() {
    statGen.textContent = engine.generation.toLocaleString();
    statPop.textContent = engine.population.toLocaleString();
    statDelta.textContent = `+${engine.lastBirths} / -${engine.lastDeaths}`;
    statRule.textContent = engine.getRuleString();

    const total = engine.cols * engine.rows;
    const pct = total > 0 ? ((engine.population / total) * 100).toFixed(1) : '0.0';
    densityBadge.textContent = `密度 ${pct}%`;
    syncActionButtons();
  }

  // --- ブラシ描画 & ブレゼンハム補間 ---
  function applyBrushAt(row, col, alive) {
    if (state.brush === '1') {
      engine.setCell(row, col, alive);
    } else if (state.brush === '3') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          engine.setCell(row + dr, col + dc, alive);
        }
      }
    } else if (state.brush === 'spray') {
      for (let i = 0; i < 6; i++) {
        const dr = Math.floor(Math.random() * 7) - 3;
        const dc = Math.floor(Math.random() * 7) - 3;
        if (dr * dr + dc * dc <= 10) {
          engine.setCell(row + dr, col + dc, alive);
        }
      }
    }
  }

  function strokeLine(r0, c0, r1, c1, alive) {
    let y0 = r0;
    let x0 = c0;
    const dx = Math.abs(c1 - c0);
    const dy = Math.abs(r1 - r0);
    const sx = c0 < c1 ? 1 : -1;
    const sy = r0 < r1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      applyBrushAt(y0, x0, alive);
      if (x0 === c1 && y0 === r1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  // --- スタンプ & パターン操作 ---
  function getActiveStampCells() {
    if (!state.activePattern) return null;
    return transformCells(state.activePattern.cells, state.stampRot, state.stampFlip);
  }

  function selectStamp(pattern) {
    state.activePattern = pattern;
    state.tool = 'stamp';
    state.stampRot = 0;
    state.stampFlip = false;

    if (pattern.recommendedRule) {
      applyRulePreset(pattern.recommendedRule);
    }

    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.pattern-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.id === pattern.id);
    });
    stampName.textContent = `📌 ${pattern.name} (${pattern.en})`;
    stampBanner.classList.remove('hidden');
    toolHintText.textContent = `スタンプ: クリックで「${pattern.name}」を配置（Eで90°回転 / 右クリックで消去）`;
  }

  function setTool(toolName) {
    state.tool = toolName;
    if (toolName !== 'stamp') {
      state.activePattern = null;
      stampBanner.classList.add('hidden');
      document.querySelectorAll('.pattern-card').forEach((c) => c.classList.remove('selected'));
    }
    document.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });

    if (toolName === 'draw') {
      canvas.style.cursor = 'crosshair';
      toolHintText.textContent = '左ドラッグ: 生セルを描く / 右ドラッグ: 死セルにする';
    } else if (toolName === 'erase') {
      canvas.style.cursor = 'cell';
      toolHintText.textContent = 'ドラッグでセルを消去（死セルにする）';
    } else if (toolName === 'pan') {
      canvas.style.cursor = 'grab';
      toolHintText.textContent = 'ドラッグで視点を移動 / ホイールで拡大縮小';
    }
  }

  function placePatternAtCenter(pattern) {
    setRunning(false);
    if (pattern.recommendedRule) {
      applyRulePreset(pattern.recommendedRule);
    }
    engine.placePattern(
      pattern.cells,
      Math.floor(engine.rows / 2),
      Math.floor(engine.cols / 2),
      true,
      true
    );
    audio.playClick(587.33, 0.045);
    updateHud();
    drawSparkline();
  }

  // --- パターン図鑑のカード生成 ---
  function renderPatternLibrary() {
    patternGrid.innerHTML = '';
    for (const pat of PATTERNS) {
      const card = document.createElement('div');
      card.className = 'pattern-card';
      card.dataset.id = pat.id;
      card.title = pat.desc;

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'pattern-thumb-wrap';

      const keyLabel = document.createElement('span');
      keyLabel.className = 'pattern-key';
      keyLabel.textContent = pat.key;
      thumbWrap.appendChild(keyLabel);

      const mini = document.createElement('canvas');
      mini.width = 88;
      mini.height = 40;
      drawMiniPreview(mini, pat.cells);
      thumbWrap.appendChild(mini);

      const title = document.createElement('div');
      title.className = 'pattern-title';
      title.textContent = pat.name;

      const tag = document.createElement('div');
      tag.className = 'pattern-tag';
      tag.textContent = pat.tag;

      const centerBtn = document.createElement('button');
      centerBtn.type = 'button';
      centerBtn.className = 'pattern-center-btn';
      centerBtn.textContent = '中央に配置';
      centerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        placePatternAtCenter(pat);
      });

      card.addEventListener('click', () => {
        selectStamp(pat);
      });

      card.appendChild(thumbWrap);
      card.appendChild(title);
      card.appendChild(tag);
      card.appendChild(centerBtn);
      patternGrid.appendChild(card);
    }
  }

  function drawMiniPreview(miniCanvas, cells) {
    const mctx = miniCanvas.getContext('2d');
    const norm = transformCells(cells, 0, false);
    mctx.clearRect(0, 0, miniCanvas.width, miniCanvas.height);
    if (!norm.cells.length) return;

    const scale = Math.max(
      1,
      Math.min(
        6,
        Math.floor(
          Math.min((miniCanvas.width - 10) / norm.cols, (miniCanvas.height - 8) / norm.rows)
        )
      )
    );
    const ox = Math.floor((miniCanvas.width - norm.cols * scale) / 2);
    const oy = Math.floor((miniCanvas.height - norm.rows * scale) / 2);
    mctx.fillStyle = '#38bdf8';
    const gap = scale >= 4 ? 1 : 0;
    for (const [r, c] of norm.cells) {
      mctx.fillRect(ox + c * scale, oy + r * scale, scale - gap, scale - gap);
    }
  }

  // --- ルール UI 構築 ---
  function initRuleControls() {
    ruleSelect.innerHTML = '';
    for (const r of RULES) {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.name;
      ruleSelect.appendChild(opt);
    }
    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'カスタム法則 (下の B/S ボタンで自由設計)';
    ruleSelect.appendChild(customOpt);

    birthBits.innerHTML = '';
    surviveBits.innerHTML = '';
    for (let n = 0; n <= 8; n++) {
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = 'bit-btn';
      bBtn.textContent = String(n);
      bBtn.dataset.bit = String(n);
      bBtn.addEventListener('click', () => {
        engine.birthMask ^= 1 << n;
        syncRuleUiFromEngine();
      });
      birthBits.appendChild(bBtn);

      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'bit-btn';
      sBtn.textContent = String(n);
      sBtn.dataset.bit = String(n);
      sBtn.addEventListener('click', () => {
        engine.surviveMask ^= 1 << n;
        syncRuleUiFromEngine();
      });
      surviveBits.appendChild(sBtn);
    }

    ruleSelect.addEventListener('change', () => {
      if (ruleSelect.value !== 'custom') {
        applyRulePreset(ruleSelect.value);
      }
    });

    applyRulePreset('conway');
  }

  function applyRulePreset(ruleId) {
    const preset = RULES.find((r) => r.id === ruleId);
    if (!preset) return;
    engine.setRule(preset.birth, preset.survive);
    syncRuleUiFromEngine();
  }

  function syncRuleUiFromEngine() {
    birthBits.querySelectorAll('.bit-btn').forEach((btn) => {
      const bit = Number(btn.dataset.bit);
      btn.classList.toggle('on', (engine.birthMask & (1 << bit)) !== 0);
    });
    surviveBits.querySelectorAll('.bit-btn').forEach((btn) => {
      const bit = Number(btn.dataset.bit);
      btn.classList.toggle('on', (engine.surviveMask & (1 << bit)) !== 0);
    });

    const currentStr = engine.getRuleString();
    const matched = RULES.find((r) => r.short === currentStr);
    if (matched) {
      ruleSelect.value = matched.id;
      ruleDesc.textContent = matched.desc;
    } else {
      ruleSelect.value = 'custom';
      ruleDesc.textContent = `カスタム法則 ${currentStr} を適用中。新しい人工生命の振る舞いを観察できます。`;
    }
    updateHud();
  }

  // --- スパークライン描画 ---
  function drawSparkline() {
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    const theme = THEMES[state.theme];
    sparkCtx.clearRect(0, 0, w, h);

    const hist = engine.history;
    if (!hist || hist.length < 1) return;

    let maxPop = 10;
    for (let i = 0; i < hist.length; i++) {
      if (hist[i] > maxPop) maxPop = hist[i];
    }

    const pad = 6;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    sparkCtx.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const x = pad + (hist.length === 1 ? 0 : (i / (hist.length - 1)) * plotW);
      const y = pad + plotH - (hist[i] / maxPop) * plotH;
      if (i === 0) sparkCtx.moveTo(x, y);
      else sparkCtx.lineTo(x, y);
    }

    sparkCtx.strokeStyle = theme.sparkLine;
    sparkCtx.lineWidth = 2;
    sparkCtx.stroke();

    if (hist.length > 1) {
      sparkCtx.lineTo(pad + plotW, pad + plotH);
      sparkCtx.lineTo(pad, pad + plotH);
      sparkCtx.closePath();
      sparkCtx.fillStyle = theme.sparkFill;
      sparkCtx.fill();
    }
  }

  // --- メインピクセル盤面描画 ---
  function renderBoard() {
    const rect = container.getBoundingClientRect();
    const viewW = rect.width;
    const viewH = rect.height;
    const theme = THEMES[state.theme];

    ctx.fillStyle = theme.dead;
    ctx.fillRect(0, 0, viewW, viewH);

    const px = state.cellPx;
    const ox = state.offsetX;
    const oy = state.offsetY;
    const cols = engine.cols;
    const rows = engine.rows;
    const boardW = cols * px;
    const boardH = rows * px;

    // 盤面下地
    ctx.fillStyle = theme.boardBg;
    ctx.fillRect(ox, oy, boardW, boardH);

    // 可視範囲カリング
    const cStart = Math.max(0, Math.floor(-ox / px));
    const cEnd = Math.min(cols - 1, Math.ceil((viewW - ox) / px));
    const rStart = Math.max(0, Math.floor(-oy / px));
    const rEnd = Math.min(rows - 1, Math.ceil((viewH - oy) / px));

    const cells = engine.cells;
    const ages = engine.ages;
    const trails = engine.trails;
    const gap = state.showGrid && px >= 5 ? 1 : 0;
    const cellDraw = Math.max(1, px - gap);

    // グリッド線（セルが大きい時のみ高速一括描画）
    if (state.showGrid && px >= 5) {
      ctx.beginPath();
      for (let c = cStart; c <= cEnd + 1; c++) {
        const x = ox + c * px - 0.5;
        ctx.moveTo(x, oy + rStart * px);
        ctx.lineTo(x, oy + (rEnd + 1) * px);
      }
      for (let r = rStart; r <= rEnd + 1; r++) {
        const y = oy + r * px - 0.5;
        ctx.moveTo(ox + cStart * px, y);
        ctx.lineTo(ox + (cEnd + 1) * px, y);
      }
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 死滅セルの残像 & 生存ピクセル描画
    for (let r = rStart; r <= rEnd; r++) {
      const rowOff = r * cols;
      const py = oy + r * px;
      for (let c = cStart; c <= cEnd; c++) {
        const idx = rowOff + c;
        if (cells[idx] === 1) {
          ctx.fillStyle = theme.alive(ages[idx]);
          ctx.fillRect(ox + c * px, py, cellDraw, cellDraw);
        } else if (state.showTrail && trails[idx] > 0) {
          ctx.fillStyle = theme.trail(trails[idx]);
          ctx.fillRect(ox + c * px, py, cellDraw, cellDraw);
        }
      }
    }

    // 盤面外枠（ループ時は点線風、壁時は実線強調）
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = engine.wrap ? 1.2 : 2.4;
    if (engine.wrap) ctx.setLineDash([6, 4]);
    ctx.strokeRect(ox - 0.5, oy - 0.5, boardW + 1, boardH + 1);
    ctx.restore();

    // ホバー / スタンプのゴーストプレビュー
    if (state.hoverRow >= 0 && state.hoverRow < rows && state.hoverCol >= 0 && state.hoverCol < cols) {
      if (state.tool === 'stamp' && state.activePattern) {
        const stamp = getActiveStampCells();
        if (stamp && stamp.cells.length) {
          const startR = Math.floor(state.hoverRow - Math.floor((stamp.rows - 1) / 2));
          const startC = Math.floor(state.hoverCol - Math.floor((stamp.cols - 1) / 2));
          ctx.fillStyle = 'rgba(56, 189, 248, 0.58)';
          for (const [dr, dc] of stamp.cells) {
            let rr = startR + dr;
            let cc = startC + dc;
            if (engine.wrap) {
              rr = ((rr % rows) + rows) % rows;
              cc = ((cc % cols) + cols) % cols;
            } else if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) {
              continue;
            }
            ctx.fillRect(ox + cc * px, oy + rr * px, cellDraw, cellDraw);
          }
        }
      } else if (state.tool === 'draw' || state.tool === 'erase') {
        const radius = state.brush === '3' ? 1 : 0;
        const gx = ox + (state.hoverCol - radius) * px;
        const gy = oy + (state.hoverRow - radius) * px;
        const gw = (radius * 2 + 1) * px;
        ctx.strokeStyle = state.tool === 'erase' ? '#fb7185' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(gx, gy, gw, gw);
      }
    }
  }

  // --- ポインタ（マウス・タッチ共通）操作 ---
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const pos = screenToCell(e.clientX, e.clientY);
    state.pointerDown = true;
    state.dragButton = e.button;

    // 中クリックまたは視点移動モード
    if (e.button === 1 || state.tool === 'pan') {
      state.panStart = {
        x: e.clientX,
        y: e.clientY,
        ox: state.offsetX,
        oy: state.offsetY,
      };
      canvas.style.cursor = 'grabbing';
      return;
    }

    // 右クリックは常に消しゴムとして動作
    if (e.button === 2) {
      engine.pushUndo();
      applyBrushAt(pos.row, pos.col, 0);
      state.lastCell = { row: pos.row, col: pos.col };
      updateHud();
      return;
    }

    // スタンプ配置
    if (state.tool === 'stamp' && state.activePattern) {
      const stamp = getActiveStampCells();
      if (stamp) {
        engine.placePattern(stamp.cells, pos.row, pos.col, false, true);
        audio.playClick(659.25, 0.04);
        updateHud();
        drawSparkline();
      }
      state.pointerDown = false;
      return;
    }

    // 通常のペン描画 or 消しゴム
    const alive = state.tool === 'erase' ? 0 : 1;
    engine.pushUndo();
    applyBrushAt(pos.row, pos.col, alive);
    if (engine.generation === 0) engine.saveCheckpoint();
    state.lastCell = { row: pos.row, col: pos.col };
    updateHud();
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = screenToCell(e.clientX, e.clientY);
    state.hoverRow = pos.row;
    state.hoverCol = pos.col;

    if (pos.row >= 0 && pos.row < engine.rows && pos.col >= 0 && pos.col < engine.cols) {
      coordText.textContent = `座標: (${pos.col}, ${pos.row})`;
    } else {
      coordText.textContent = '座標: (—, —)';
    }

    if (!state.pointerDown) return;

    if (state.panStart) {
      state.offsetX = state.panStart.ox + (e.clientX - state.panStart.x);
      state.offsetY = state.panStart.oy + (e.clientY - state.panStart.y);
      return;
    }

    if (state.tool === 'stamp') return;

    const alive = state.dragButton === 2 || state.tool === 'erase' ? 0 : 1;
    if (state.lastCell) {
      strokeLine(state.lastCell.row, state.lastCell.col, pos.row, pos.col, alive);
    } else {
      applyBrushAt(pos.row, pos.col, alive);
    }
    if (engine.generation === 0) engine.saveCheckpoint();
    state.lastCell = { row: pos.row, col: pos.col };
    updateHud();
  });

  function endPointer() {
    state.pointerDown = false;
    state.lastCell = null;
    if (state.panStart) {
      state.panStart = null;
      canvas.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => {
    state.hoverRow = -1;
    state.hoverCol = -1;
    coordText.textContent = '座標: (—, —)';
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      zoomAt(e.deltaY < 0 ? 1.15 : 0.87, cx, cy);
    },
    { passive: false }
  );

  // --- UI イベント結線 ---
  playBtn.addEventListener('click', () => setRunning(!state.running));
  stepBtn.addEventListener('click', () => {
    setRunning(false);
    doSingleStep();
  });
  rewindBtn.addEventListener('click', () => {
    setRunning(false);
    if (engine.restoreCheckpoint()) {
      audio.playClick(440, 0.04);
      updateHud();
      drawSparkline();
    }
  });
  randomBtn.addEventListener('click', () => {
    engine.randomize(state.density, true);
    audio.playClick(523.25, 0.04);
    updateHud();
    drawSparkline();
  });
  undoBtn.addEventListener('click', () => {
    setRunning(false);
    if (engine.undo()) {
      updateHud();
      drawSparkline();
    }
  });
  clearBtn.addEventListener('click', () => {
    setRunning(false);
    engine.clear(true);
    audio.playClick(330, 0.04);
    updateHud();
    drawSparkline();
  });

  zoomInBtn.addEventListener('click', () => zoomAt(1.25));
  zoomOutBtn.addEventListener('click', () => zoomAt(0.8));
  zoomFitBtn.addEventListener('click', () => fitBoard());

  gridToggleBtn.addEventListener('click', () => {
    state.showGrid = !state.showGrid;
    gridToggleBtn.classList.toggle('active', state.showGrid);
  });

  trailToggleBtn.addEventListener('click', () => {
    state.showTrail = !state.showTrail;
    trailToggleBtn.classList.toggle('active', state.showTrail);
  });

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });

  document.querySelectorAll('#brushSizeGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.brush = btn.dataset.brush;
      document.querySelectorAll('#brushSizeGroup .seg-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

  rotateStampBtn.addEventListener('click', () => {
    state.stampRot = (state.stampRot + 1) % 4;
  });
  flipStampBtn.addEventListener('click', () => {
    state.stampFlip = !state.stampFlip;
  });
  cancelStampBtn.addEventListener('click', () => setTool('draw'));

  function setSpeed(val) {
    const s = Math.max(1, Math.min(60, Number(val)));
    state.speed = s;
    speedSlider.value = String(s);
    speedValue.textContent = `${s} 世代/秒`;
    if (state.running) fpsBadge.textContent = `${s} 世代/秒`;
    document.querySelectorAll('.chip-btn[data-speed]').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.speed) === s);
    });
  }

  speedSlider.addEventListener('input', () => setSpeed(speedSlider.value));
  document.querySelectorAll('.chip-btn[data-speed]').forEach((chip) => {
    chip.addEventListener('click', () => setSpeed(chip.dataset.speed));
  });

  densitySlider.addEventListener('input', () => {
    const pct = Number(densitySlider.value);
    state.density = pct / 100;
    densityValue.textContent = `${pct}%`;
  });

  themeSelect.addEventListener('change', () => {
    state.theme = themeSelect.value;
    document.body.dataset.theme = state.theme;
    drawSparkline();
  });

  sizeSelect.addEventListener('change', () => {
    const [w, h] = sizeSelect.value.split('x').map(Number);
    setRunning(false);
    engine.resize(w, h, true);
    fitBoard();
    updateHud();
    drawSparkline();
  });

  document.querySelectorAll('#boundaryGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.wrap = btn.dataset.wrap === 'true';
      document.querySelectorAll('#boundaryGroup .seg-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

  audioBtn.addEventListener('click', () => {
    const on = audio.toggle();
    audioBtn.classList.toggle('active', on);
    audioBtn.innerHTML = on
      ? '🔊 <span class="btn-label">音 ON</span>'
      : '🔇 <span class="btn-label">音 OFF</span>';
  });

  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.classList.add('hidden');
  });

  // --- キーボードショートカット ---
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      setRunning(false);
      if (engine.undo()) {
        updateHud();
        drawSparkline();
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      setRunning(!state.running);
    } else if (e.key === 'n' || e.key === 'N' || e.key === 'ArrowRight') {
      e.preventDefault();
      setRunning(false);
      doSingleStep();
    } else if (e.key === 't' || e.key === 'T') {
      setRunning(false);
      if (engine.restoreCheckpoint()) {
        updateHud();
        drawSparkline();
      }
    } else if (e.key === 'r' || e.key === 'R') {
      engine.randomize(state.density, true);
      updateHud();
      drawSparkline();
    } else if (e.key === 'c' || e.key === 'C') {
      setRunning(false);
      engine.clear(true);
      updateHud();
      drawSparkline();
    } else if (e.key === 'g' || e.key === 'G') {
      state.showGrid = !state.showGrid;
      gridToggleBtn.classList.toggle('active', state.showGrid);
    } else if (e.key === 'b' || e.key === 'B') {
      engine.wrap = !engine.wrap;
      document.querySelectorAll('#boundaryGroup .seg-btn').forEach((b) => {
        b.classList.toggle('active', (b.dataset.wrap === 'true') === engine.wrap);
      });
    } else if (e.key === 'e' || e.key === 'E') {
      if (state.tool === 'stamp') {
        state.stampRot = (state.stampRot + 1) % 4;
      }
    } else if (e.key === '0' || e.key === 'Escape') {
      helpModal.classList.add('hidden');
      setTool('draw');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSpeed(state.speed + 2);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSpeed(state.speed - 2);
    } else if (e.key >= '1' && e.key <= '9') {
      const pat = PATTERNS.find((p) => p.key === e.key);
      if (pat) {
        if (e.shiftKey) selectStamp(pat);
        else placePatternAtCenter(pat);
      }
    }
  });

  window.addEventListener('resize', () => resizeCanvas(true));

  // --- メインループ ---
  function loop(now) {
    const dt = Math.min(0.1, (now - state.lastFrameTime) / 1000);
    state.lastFrameTime = now;

    if (state.running) {
      state.stepAccumulator += dt * state.speed;
      const maxStepsPerFrame = 4;
      let steps = 0;
      while (state.stepAccumulator >= 1 && steps < maxStepsPerFrame) {
        doSingleStep();
        state.stepAccumulator -= 1;
        steps++;
      }
      if (state.stepAccumulator > 2) state.stepAccumulator = 0;
    }

    renderBoard();
    requestAnimationFrame(loop);
  }

  // --- 初期起動（最初から見応えのある「ゴスパーのグライダー銃」を配置してスタート！） ---
  function boot() {
    renderPatternLibrary();
    initRuleControls();
    resizeCanvas(true);

    const starter = PATTERNS.find((p) => p.id === 'gosper-gun') || PATTERNS[0];
    engine.placePattern(
      starter.cells,
      Math.floor(engine.rows * 0.36),
      Math.floor(engine.cols * 0.34),
      true,
      false
    );
    updateHud();
    drawSparkline();

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    requestAnimationFrame(loop);
  }

  boot();
})();
