// ===========================
// ARCADIA — 8×8 Board Game
// ===========================

(function () {
    'use strict';

    // ── CONSTANTS ──────────────────────────────────────────────

    const COLORS = ['red', 'blue', 'green', 'yellow'];
    const PLAYER_NAMES = ['Player 1 (Yellow)', 'Player 2 (Red)', 'Player 3 (Blue)', 'Player 4 (Green)'];
    const PLAYER_MAIN_COLORS = ['yellow', 'red', 'blue', 'green']; // Turn order

    // Kill priority: red=3, blue=2, green=1, yellow=0
    const PRIORITY = { red: 3, blue: 2, green: 1, yellow: 0 };

    // Unlock patterns (3-bit binary)
    // yellow: always unlocked
    // red: 100 = 4
    // blue: 010 = 2
    // green: 001 = 1
    const UNLOCK_PATTERN = { red: 4, blue: 2, green: 1 };

    // ── ZONE POSITIONS ─────────────────────────────────────────

    const KILL_ZONES = [[0, 2], [5, 0], [2, 7], [7, 5]];

    const REVIVAL_ORANGE = [[1, 1], [1, 6], [6, 1], [6, 6]]; // revive ALL killed teammates

    // Color-specific revival: landing here revives killed pawns of THAT color
    const REVIVAL_COLOR = {
        red: [2, 2],
        blue: [2, 5],
        green: [5, 2],
        yellow: [5, 5]
    };

    // Win assembly positions
    const WIN_POS = {
        red: [3, 3],
        blue: [3, 4],
        green: [4, 3],
        yellow: [4, 4]
    };

    // Houses (corner areas — 2×2 blocks for each player)
    const HOUSES = {
        yellow: [[0, 0], [0, 1], [1, 0]], // top-left
        blue: [[0, 6], [0, 7], [1, 7]],   // top-right
        green: [[6, 0], [7, 0], [7, 1]],  // bottom-left
        red: [[6, 7], [7, 6], [7, 7]]     // bottom-right
    };

    // Starting position on the outer ring for each player color
    const START_POS = {
        yellow: [0, 1],
        red: [7, 6],
        blue: [0, 6],
        green: [7, 1]
    };

    // ── PATH DEFINITIONS ───────────────────────────────────────
    // Each player's pawn follows a path from their start through concentric rings to the center.
    // Level 0 (Outer): perimeter of 8×8
    // Level 1 (Inner 1): perimeter of 6×6 (rows/cols 1-6)
    // Level 2 (Inner 2): perimeter of 4×4 (rows/cols 2-5)
    // Level 3 (Final): 2×2 center (rows/cols 3-4)

    function generateRingPath(minR, maxR, minC, maxC) {
        // Clockwise: top row L→R, right col T→B, bottom row R→L, left col B→T
        const path = [];
        for (let c = minC; c <= maxC; c++) path.push([minR, c]); // top
        for (let r = minR + 1; r <= maxR; r++) path.push([r, maxC]); // right
        for (let c = maxC - 1; c >= minC; c--) path.push([maxR, c]); // bottom
        for (let r = maxR - 1; r > minR; r--) path.push([r, minC]); // left
        return path;
    }

    const RING_0 = generateRingPath(0, 7, 0, 7); // 28 cells
    const RING_1 = generateRingPath(1, 6, 1, 6); // 20 cells
    const RING_2 = generateRingPath(2, 5, 2, 5); // 12 cells
    const RING_3 = [[3, 3], [3, 4], [4, 4], [4, 3]]; // 4 cells (clockwise)

    function posKey(r, c) { return r + ',' + c; }

    function findInRing(ring, r, c) {
        for (let i = 0; i < ring.length; i++) {
            if (ring[i][0] === r && ring[i][1] === c) return i;
        }
        return -1;
    }

    // Build full path for a player color: starts from their start pos on ring 0,
    // goes clockwise, then transitions inward at a fixed entry point.
    // The entry to next ring is the cell closest to the player's start on that ring.
    function buildPlayerPath(color) {
        const [sr, sc] = START_POS[color];
        const path = [];

        // Ring 0
        const idx0 = findInRing(RING_0, sr, sc);
        for (let i = 0; i < RING_0.length; i++) {
            const pos = RING_0[(idx0 + i) % RING_0.length];
            path.push({ r: pos[0], c: pos[1], level: 0 });
        }

        // Entry to Ring 1: find closest cell on ring 1 to start pos
        const entry1 = findClosestOnRing(RING_1, sr, sc);
        const idx1 = findInRing(RING_1, entry1[0], entry1[1]);
        for (let i = 0; i < RING_1.length; i++) {
            const pos = RING_1[(idx1 + i) % RING_1.length];
            path.push({ r: pos[0], c: pos[1], level: 1 });
        }

        // Entry to Ring 2
        const entry2 = findClosestOnRing(RING_2, entry1[0], entry1[1]);
        const idx2 = findInRing(RING_2, entry2[0], entry2[1]);
        for (let i = 0; i < RING_2.length; i++) {
            const pos = RING_2[(idx2 + i) % RING_2.length];
            path.push({ r: pos[0], c: pos[1], level: 2 });
        }

        // Final: target cell for each color
        const [wr, wc] = WIN_POS[color];
        // Add all 4 center cells, starting from the color's win cell
        const idx3 = findInRing(RING_3, wr, wc);
        for (let i = 0; i < RING_3.length; i++) {
            const pos = RING_3[(idx3 + i) % RING_3.length];
            path.push({ r: pos[0], c: pos[1], level: 3 });
        }

        return path;
    }

    function findClosestOnRing(ring, r, c) {
        let best = ring[0], bestDist = Infinity;
        for (const pos of ring) {
            const d = Math.abs(pos[0] - r) + Math.abs(pos[1] - c);
            if (d < bestDist) { bestDist = d; best = pos; }
        }
        return best;
    }

    // Pre-compute paths for each color
    const PATHS = {};
    for (const color of COLORS) {
        PATHS[color] = buildPlayerPath(color);
    }

    // ── SAFE ZONE LOOKUP ───────────────────────────────────────
    const SAFE_SET = new Set();
    // Revival orange
    for (const [r, c] of REVIVAL_ORANGE) SAFE_SET.add(posKey(r, c));
    // Color revivals
    for (const color of COLORS) {
        const [r, c] = REVIVAL_COLOR[color];
        SAFE_SET.add(posKey(r, c));
    }
    // Houses
    for (const color of COLORS) {
        for (const [r, c] of HOUSES[color]) SAFE_SET.add(posKey(r, c));
    }
    // Final 2×2
    for (const color of COLORS) {
        const [r, c] = WIN_POS[color];
        SAFE_SET.add(posKey(r, c));
    }

    function isSafe(r, c) { return SAFE_SET.has(posKey(r, c)); }

    // ── GAME STATE ─────────────────────────────────────────────

    /*
        Player order: 0=Yellow, 1=Red, 2=Blue, 3=Green
        Each player has 4 pawns, one of each color: red, blue, green, yellow
        Pawn states: 'locked', 'alive', 'dead', 'won'
    */

    const state = {
        players: [], // [{ mainColor, eliminated, won, pawns: { red:[], blue:[], green:[], yellow:[] } }]
        currentPlayer: 0,
        coins: [0, 0, 0],
        coinFlipped: false,
        turnPhase: 'flip', // 'flip' | 'select-pawn' | 'select-dest' | 'done'
        selectedPawn: null,
        validTargets: [],
        log: []
    };

    function initPlayers() {
        state.players = [];
        const playerMainColors = PLAYER_MAIN_COLORS;
        for (let p = 0; p < 4; p++) {
            const mc = playerMainColors[p];
            const pawns = {};
            for (const color of COLORS) {
                pawns[color] = [];
                for (let i = 0; i < 1; i++) { // Each player has 1 pawn per color = 4 pawns
                    const [hr, hc] = HOUSES[mc][0]; // house start position
                    pawns[color].push({
                        id: `${p}-${color}-${i}`,
                        color: color,
                        player: p,
                        state: color === 'yellow' ? 'alive' : 'locked',
                        r: hr,
                        c: hc,
                        pathIndex: -1, // not on path yet
                        level: -1, // in house
                        killedAtLevel: -1,
                    });
                }
            }
            state.players.push({
                mainColor: mc,
                name: PLAYER_NAMES[p],
                eliminated: false,
                won: false,
                pawns: pawns
            });
        }
    }

    function getAllPawns(playerIdx) {
        const p = state.players[playerIdx];
        const all = [];
        for (const color of COLORS) {
            all.push(...p.pawns[color]);
        }
        return all;
    }

    function getAllAlivePawns(playerIdx) {
        return getAllPawns(playerIdx).filter(p => p.state === 'alive');
    }

    function getAllPawnsOnBoard() {
        const all = [];
        for (let i = 0; i < 4; i++) {
            all.push(...getAllPawns(i));
        }
        return all;
    }

    // ── COIN FLIP ──────────────────────────────────────────────

    function flipCoins() {
        state.coins = [
            Math.random() < 0.5 ? 1 : 0,
            Math.random() < 0.5 ? 1 : 0,
            Math.random() < 0.5 ? 1 : 0
        ];
        state.coinFlipped = true;
        return state.coins;
    }

    function coinValue() {
        return state.coins[0] * 4 + state.coins[1] * 2 + state.coins[2];
    }

    function coinPatternString() {
        return state.coins.join('');
    }

    // ── UNLOCK LOGIC ───────────────────────────────────────────

    function tryUnlockPawns(playerIdx) {
        const val = coinValue();
        const p = state.players[playerIdx];
        const unlocked = [];

        for (const color of COLORS) {
            if (color === 'yellow') continue;
            if (UNLOCK_PATTERN[color] === val) {
                for (const pawn of p.pawns[color]) {
                    if (pawn.state === 'locked') {
                        pawn.state = 'alive';
                        // Place at house start
                        const [hr, hc] = HOUSES[p.mainColor][0];
                        pawn.r = hr;
                        pawn.c = hc;
                        pawn.pathIndex = -1;
                        pawn.level = -1;
                        unlocked.push(pawn);
                    }
                }
            }
        }
        return unlocked;
    }

    // ── MOVEMENT LOGIC ─────────────────────────────────────────

    function getPawnPath(pawn, playerIdx) {
        // The path depends on the pawn's color for the destination,
        // but the starting house depends on the player's mainColor.
        // Let's use a unified approach: each pawn follows the path for its own color.
        return PATHS[pawn.color];
    }

    function getMovableSteps(pawn, playerIdx) {
        const steps = coinValue();
        if (steps === 0) return [];

        if (pawn.color === 'red') {
            // Red can choose any steps from 1 to outcome value
            const options = [];
            for (let s = 1; s <= steps; s++) options.push(s);
            return options;
        } else {
            return [steps]; // Must move exactly the outcome
        }
    }

    function getDestination(pawn, playerIdx, steps) {
        const path = getPawnPath(pawn, playerIdx);

        if (pawn.pathIndex < 0) {
            // Pawn is in house, first move puts it at the start of the path
            // Find the start of the path for this player
            const mc = state.players[playerIdx].mainColor;
            const [sr, sc] = START_POS[mc];
            let startIdx = -1;
            for (let i = 0; i < path.length; i++) {
                if (path[i].r === sr && path[i].c === sc) {
                    startIdx = i;
                    break;
                }
            }
            if (startIdx < 0) startIdx = 0;

            const targetIdx = startIdx + steps - 1;
            if (targetIdx >= path.length) return null; // overshoot
            return { r: path[targetIdx].r, c: path[targetIdx].c, pathIndex: targetIdx, level: path[targetIdx].level };
        } else {
            const targetIdx = pawn.pathIndex + steps;
            if (targetIdx >= path.length) return null; // overshoot
            return { r: path[targetIdx].r, c: path[targetIdx].c, pathIndex: targetIdx, level: path[targetIdx].level };
        }
    }

    function getValidDestinations(pawn, playerIdx) {
        const stepOptions = getMovableSteps(pawn, playerIdx);
        const destinations = [];
        for (const s of stepOptions) {
            const dest = getDestination(pawn, playerIdx, s);
            if (dest) {
                destinations.push({ ...dest, steps: s });
            }
        }
        return destinations;
    }

    // ── LANDING EFFECTS ────────────────────────────────────────

    function processLanding(pawn, playerIdx) {
        const events = [];
        const r = pawn.r, c = pawn.c;
        const key = posKey(r, c);

        // Check Kill Zone
        for (const [kr, kc] of KILL_ZONES) {
            if (kr === r && kc === c) {
                killPawn(pawn, playerIdx);
                events.push({ type: 'kill-zone', pawn, msg: `${pawn.color} pawn entered a kill zone! 💀` });
                return events;
            }
        }

        // Check Win Position
        const [wr, wc] = WIN_POS[pawn.color];
        if (r === wr && c === wc) {
            pawn.state = 'won';
            events.push({ type: 'win-cell', pawn, msg: `${pawn.color} pawn reached its destination! 🏆` });
            // Check if all pawns of this player have won
            if (checkPlayerWin(playerIdx)) {
                events.push({ type: 'player-win', player: playerIdx, msg: `${state.players[playerIdx].name} wins! 🎉` });
            }
            return events;
        }

        // Check Priority Kill (other pawns at this cell)
        const allPawns = getAllPawnsOnBoard();
        for (const other of allPawns) {
            if (other === pawn) continue;
            if (other.state !== 'alive') continue;
            if (other.r !== r || other.c !== c) continue;
            if (other.player === playerIdx) continue; // Don't auto-kill own pawns on same cell (same player)

            // Check if current pawn can kill the other
            if (PRIORITY[pawn.color] >= PRIORITY[other.color]) {
                // Kill the other pawn
                killPawn(other, other.player);
                events.push({ type: 'kill-priority', pawn, victim: other, msg: `${pawn.color} pawn kills ${other.color} pawn of ${state.players[other.player].name}! ⚔️` });
            } else if (PRIORITY[other.color] > PRIORITY[pawn.color]) {
                // This pawn gets killed by the existing pawn
                killPawn(pawn, playerIdx);
                events.push({ type: 'killed-by-priority', pawn, killer: other, msg: `${pawn.color} pawn killed by ${other.color} pawn of ${state.players[other.player].name}! 💀` });
                return events;
            }
        }

        // Check Revival Orange
        for (const [rr, rc] of REVIVAL_ORANGE) {
            if (rr === r && rc === c) {
                const revived = reviveAllKilled(playerIdx);
                if (revived.length > 0) {
                    events.push({ type: 'revival-all', revived, msg: `All killed pawns revived! 🔥 (${revived.length} pawns)` });
                }
                return events;
            }
        }

        // Check Color Revival
        for (const color of COLORS) {
            const [cr, cc] = REVIVAL_COLOR[color];
            if (cr === r && cc === c) {
                const revived = reviveColorPawns(playerIdx, color);
                if (revived.length > 0) {
                    events.push({ type: 'revival-color', color, revived, msg: `${color} pawns revived! ✨` });
                }
                return events;
            }
        }

        return events;
    }

    function killPawn(pawn, playerIdx) {
        pawn.killedAtLevel = pawn.level >= 0 ? pawn.level : 0;
        pawn.state = 'dead';
        const mc = state.players[playerIdx].mainColor;
        const [hr, hc] = HOUSES[mc][0];
        pawn.r = hr;
        pawn.c = hc;
        pawn.pathIndex = -1;
        pawn.level = -1;

        // Check if all pawns are dead → elimination
        const alive = getAllPawns(playerIdx).filter(p => p.state === 'alive' || p.state === 'locked' || p.state === 'won');
        if (alive.length === 0) {
            state.players[playerIdx].eliminated = true;
        }
    }

    function reviveAllKilled(playerIdx) {
        const revived = [];
        const p = state.players[playerIdx];
        for (const color of COLORS) {
            for (const pawn of p.pawns[color]) {
                if (pawn.state === 'dead') {
                    revivePawn(pawn, playerIdx);
                    revived.push(pawn);
                }
            }
        }
        return revived;
    }

    function reviveColorPawns(playerIdx, color) {
        const revived = [];
        const p = state.players[playerIdx];
        if (p.pawns[color]) {
            for (const pawn of p.pawns[color]) {
                if (pawn.state === 'dead') {
                    revivePawn(pawn, playerIdx);
                    revived.push(pawn);
                }
            }
        }
        return revived;
    }

    function revivePawn(pawn, playerIdx) {
        pawn.state = 'alive';
        const mc = state.players[playerIdx].mainColor;
        // Revive at the start of the level where it was killed
        const level = pawn.killedAtLevel >= 0 ? pawn.killedAtLevel : 0;
        const path = getPawnPath(pawn, playerIdx);

        // Find first cell in path at the killed level
        // BUT we need to find the right starting position for this player
        if (level === 0) {
            // Back to house
            const [hr, hc] = HOUSES[mc][0];
            pawn.r = hr;
            pawn.c = hc;
            pawn.pathIndex = -1;
            pawn.level = -1;
        } else {
            // Find start of that level on the path
            for (let i = 0; i < path.length; i++) {
                if (path[i].level === level) {
                    pawn.r = path[i].r;
                    pawn.c = path[i].c;
                    pawn.pathIndex = i;
                    pawn.level = level;
                    break;
                }
            }
        }
        pawn.killedAtLevel = -1;
    }

    function checkPlayerWin(playerIdx) {
        const all = getAllPawns(playerIdx);
        return all.every(p => p.state === 'won');
    }

    function checkElimination(playerIdx) {
        const all = getAllPawns(playerIdx);
        const notDead = all.filter(p => p.state !== 'dead');
        return notDead.length === 0;
    }

    // ── TURN MANAGEMENT ────────────────────────────────────────

    function nextPlayer() {
        let next = (state.currentPlayer + 1) % 4;
        let attempts = 0;
        while ((state.players[next].eliminated || state.players[next].won) && attempts < 4) {
            next = (next + 1) % 4;
            attempts++;
        }
        state.currentPlayer = next;
        state.turnPhase = 'flip';
        state.coinFlipped = false;
        state.selectedPawn = null;
        state.validTargets = [];

        // Check if game over (1 or 0 active players)
        const active = state.players.filter(p => !p.eliminated && !p.won);
        if (active.length <= 1) {
            if (active.length === 1) {
                showModal(`Game Over`, `${active[0].name} is the last player standing!`);
                addLog(`🏁 Game Over! ${active[0].name} is the last standing.`);
            } else {
                showModal(`Game Over`, `All players have finished!`);
            }
            return false;
        }
        return true;
    }

    // ── UI RENDERING ───────────────────────────────────────────

    const boardEl = document.getElementById('board');
    const coinEls = [document.getElementById('coin-0'), document.getElementById('coin-1'), document.getElementById('coin-2')];
    const flipBtn = document.getElementById('flip-btn');
    const coinResultEl = document.getElementById('coin-result');
    const turnInfoEl = document.getElementById('turn-info');
    const playerCardsEl = document.getElementById('player-cards');
    const logEl = document.getElementById('game-log');
    const endTurnBtn = document.getElementById('btn-end-turn');
    const modalOverlay = document.getElementById('modal-overlay');
    const modalTitle = document.getElementById('modal-title');
    const modalText = document.getElementById('modal-text');
    const modalClose = document.getElementById('modal-close');

    // Cell elements grid
    const cellEls = [];

    function createBoard() {
        boardEl.innerHTML = '';
        cellEls.length = 0;

        for (let r = 0; r < 8; r++) {
            const row = [];
            for (let c = 0; c < 8; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.r = r;
                cell.dataset.c = c;
                cell.id = `cell-${r}-${c}`;

                // Add coordinate label
                const coord = document.createElement('span');
                coord.className = 'cell-coord';
                coord.textContent = `${r},${c}`;
                cell.appendChild(coord);

                // Apply zone classes
                applyZoneClass(cell, r, c);

                cell.addEventListener('click', () => onCellClick(r, c));
                boardEl.appendChild(cell);
                row.push(cell);
            }
            cellEls.push(row);
        }
    }

    function applyZoneClass(cell, r, c) {
        // Kill zones
        for (const [kr, kc] of KILL_ZONES) {
            if (kr === r && kc === c) { cell.classList.add('kill-zone'); return; }
        }

        // Revival orange
        for (const [rr, rc] of REVIVAL_ORANGE) {
            if (rr === r && rc === c) { cell.classList.add('revival-orange'); return; }
        }

        // Color revival
        for (const color of COLORS) {
            const [cr, cc] = REVIVAL_COLOR[color];
            if (cr === r && cc === c) { cell.classList.add(`revival-${color}`); return; }
        }

        // Win positions
        for (const color of COLORS) {
            const [wr, wc] = WIN_POS[color];
            if (wr === r && wc === c) { cell.classList.add(`win-${color}`); return; }
        }

        // Houses
        for (const color of COLORS) {
            for (const [hr, hc] of HOUSES[color]) {
                if (hr === r && hc === c) { cell.classList.add(`house-${color}`); return; }
            }
        }
    }

    function renderPawns() {
        // Remove all existing pawn elements
        document.querySelectorAll('.pawn').forEach(el => el.remove());

        // Group pawns by cell for stacking
        const cellPawns = {};
        for (let p = 0; p < 4; p++) {
            for (const pawn of getAllPawns(p)) {
                if (pawn.state === 'dead' || pawn.state === 'won') continue;
                if (pawn.state === 'locked') continue;
                const key = posKey(pawn.r, pawn.c);
                if (!cellPawns[key]) cellPawns[key] = [];
                cellPawns[key].push(pawn);
            }
        }

        for (const key of Object.keys(cellPawns)) {
            const pawns = cellPawns[key];
            const [r, c] = key.split(',').map(Number);
            const cell = cellEls[r][c];

            pawns.forEach((pawn, idx) => {
                const el = document.createElement('div');
                el.className = `pawn pawn-${pawn.color}`;
                el.dataset.id = pawn.id;
                el.dataset.stack = Math.min(idx, 3);
                el.textContent = pawn.color[0].toUpperCase();
                el.title = `${state.players[pawn.player].name}'s ${pawn.color} pawn`;

                // Check if selectable
                if (state.turnPhase === 'select-pawn' && pawn.player === state.currentPlayer && pawn.state === 'alive') {
                    const dests = getValidDestinations(pawn, pawn.player);
                    if (dests.length > 0) {
                        el.classList.add('selectable');
                    }
                }

                if (state.selectedPawn && state.selectedPawn.id === pawn.id) {
                    el.classList.add('selected');
                }

                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    onPawnClick(pawn);
                });

                cell.appendChild(el);
            });
        }

        // Also show locked/dead pawns in house as faded
        for (let p = 0; p < 4; p++) {
            const mc = state.players[p].mainColor;
            const housePawns = getAllPawns(p).filter(pw => pw.state === 'dead' || pw.state === 'locked');
            const [hr, hc] = HOUSES[mc][0];
            const cell = cellEls[hr][hc];

            housePawns.forEach((pawn, idx) => {
                const existing = cell.querySelectorAll('.pawn').length;
                const el = document.createElement('div');
                el.className = `pawn pawn-${pawn.color}`;
                el.dataset.stack = Math.min(existing + idx, 3);
                el.style.opacity = pawn.state === 'dead' ? '0.4' : '0.3';
                el.textContent = pawn.color[0].toUpperCase();
                el.title = `${pawn.state}: ${state.players[pawn.player].name}'s ${pawn.color}`;
                cell.appendChild(el);
            });
        }
    }

    function renderPlayerCards() {
        playerCardsEl.innerHTML = '';
        for (let p = 0; p < 4; p++) {
            const player = state.players[p];
            const card = document.createElement('div');
            card.className = 'player-card';
            if (p === state.currentPlayer) card.classList.add('active');
            if (player.eliminated) card.classList.add('eliminated');
            if (player.won) card.classList.add('eliminated'); // same styling

            const colorVar = `--${player.mainColor}`;
            const glowVar = `--${player.mainColor}-glow`;
            card.style.setProperty('--player-color', `var(${colorVar})`);
            card.style.setProperty('--player-glow', `var(${glowVar})`);

            const header = document.createElement('div');
            header.className = 'player-card-header';

            const dot = document.createElement('span');
            dot.className = 'player-dot';
            header.appendChild(dot);

            const name = document.createElement('span');
            name.className = 'player-name';
            name.textContent = player.name;
            if (player.eliminated) name.textContent += ' ❌';
            if (player.won) name.textContent += ' 🏆';
            header.appendChild(name);

            card.appendChild(header);

            const pawnsDiv = document.createElement('div');
            pawnsDiv.className = 'player-pawns';
            for (const color of COLORS) {
                for (const pawn of player.pawns[color]) {
                    const badge = document.createElement('span');
                    badge.className = `pawn-status ${pawn.state === 'alive' ? 'alive' : pawn.state === 'won' ? 'won' : pawn.state === 'dead' ? 'dead' : 'locked'}`;
                    badge.textContent = `${color[0].toUpperCase()}:${pawn.state === 'alive' ? '✓' : pawn.state === 'won' ? '★' : pawn.state === 'dead' ? '✗' : '🔒'}`;
                    pawnsDiv.appendChild(badge);
                }
            }
            card.appendChild(pawnsDiv);

            playerCardsEl.appendChild(card);
        }
    }

    function renderCoins() {
        for (let i = 0; i < 3; i++) {
            const el = coinEls[i];
            const face = el.querySelector('.coin-face');
            el.className = 'coin';
            if (state.coinFlipped) {
                el.classList.add(`flipped-${state.coins[i]}`);
                face.textContent = state.coins[i];
            } else {
                face.textContent = '?';
            }
        }

        if (state.coinFlipped) {
            coinResultEl.textContent = `${coinPatternString()} = ${coinValue()} steps`;
        } else {
            coinResultEl.textContent = '';
        }
    }

    function highlightValidTargets() {
        // Clear old highlights
        document.querySelectorAll('.cell.valid-target').forEach(el => el.classList.remove('valid-target'));

        for (const dest of state.validTargets) {
            cellEls[dest.r][dest.c].classList.add('valid-target');
        }
    }

    function updateTurnInfo(msg) {
        turnInfoEl.textContent = msg;
    }

    function addLog(msg) {
        state.log.unshift(msg);
        if (state.log.length > 50) state.log.pop();

        const entry = document.createElement('div');
        entry.className = 'log-entry';
        entry.innerHTML = msg;
        logEl.insertBefore(entry, logEl.firstChild);
    }

    function renderAll() {
        renderPawns();
        renderPlayerCards();
        renderCoins();
        highlightValidTargets();

        const cp = state.players[state.currentPlayer];
        flipBtn.disabled = state.turnPhase !== 'flip';

        if (state.turnPhase === 'flip') {
            updateTurnInfo(`${cp.name}'s turn — flip the coins!`);
        } else if (state.turnPhase === 'select-pawn') {
            updateTurnInfo(`${cp.name} — select a pawn to move (${coinValue()} steps)`);
        } else if (state.turnPhase === 'select-dest') {
            updateTurnInfo(`${cp.name} — select a destination cell`);
        }

        endTurnBtn.style.display = (state.turnPhase === 'select-pawn' || state.turnPhase === 'done') ? 'inline-block' : 'none';
    }

    // ── EVENT HANDLERS ─────────────────────────────────────────

    flipBtn.addEventListener('click', () => {
        if (state.turnPhase !== 'flip') return;

        // Animate coins
        coinEls.forEach(el => {
            el.classList.add('flipping');
            setTimeout(() => el.classList.remove('flipping'), 600);
        });

        setTimeout(() => {
            flipCoins();
            const cp = state.currentPlayer;
            const val = coinValue();
            const pattern = coinPatternString();

            addLog(`<span class="log-player" style="color:var(--${state.players[cp].mainColor})">${state.players[cp].name}</span> flipped: ${pattern} = ${val} steps`);

            // Try unlock
            const unlocked = tryUnlockPawns(cp);
            for (const pawn of unlocked) {
                addLog(`🔓 ${pawn.color} pawn unlocked!`);
            }

            // Check if any pawn can move
            const alivePawns = getAllAlivePawns(cp);
            let canMove = false;
            for (const pawn of alivePawns) {
                if (getValidDestinations(pawn, cp).length > 0) {
                    canMove = true;
                    break;
                }
            }

            if (val === 0 || !canMove) {
                addLog(`⏭ No valid moves, turn skipped.`);
                state.turnPhase = 'done';
                setTimeout(() => {
                    nextPlayer();
                    renderAll();
                }, 1000);
            } else {
                state.turnPhase = 'select-pawn';
            }

            renderAll();
        }, 650);
    });

    function onPawnClick(pawn) {
        if (state.turnPhase !== 'select-pawn' && state.turnPhase !== 'select-dest') return;
        if (pawn.player !== state.currentPlayer) return;
        if (pawn.state !== 'alive') return;

        const dests = getValidDestinations(pawn, pawn.player);
        if (dests.length === 0) return;

        state.selectedPawn = pawn;
        state.validTargets = dests;
        state.turnPhase = 'select-dest';
        renderAll();
    }

    function onCellClick(r, c) {
        if (state.turnPhase !== 'select-dest') return;
        if (!state.selectedPawn) return;

        // Check if this cell is a valid target
        const dest = state.validTargets.find(d => d.r === r && d.c === c);
        if (!dest) return;

        // Move the pawn
        const pawn = state.selectedPawn;
        pawn.r = dest.r;
        pawn.c = dest.c;
        pawn.pathIndex = dest.pathIndex;
        pawn.level = dest.level;

        addLog(`<span class="log-player" style="color:var(--${state.players[pawn.player].mainColor})">${state.players[pawn.player].name}</span> moved ${pawn.color} pawn to (${r},${c})`);

        // Process landing effects
        const events = processLanding(pawn, pawn.player);
        for (const evt of events) {
            addLog(evt.msg);
        }

        // Clear selection
        state.selectedPawn = null;
        state.validTargets = [];
        state.turnPhase = 'done';

        renderAll();

        // Check for game-over events
        const winEvent = events.find(e => e.type === 'player-win');
        if (winEvent) {
            state.players[winEvent.player].won = true;
            showModal('🏆 Victory!', `${state.players[winEvent.player].name} has assembled all pawns!`);
        }

        // Check eliminations
        for (let p = 0; p < 4; p++) {
            if (!state.players[p].eliminated && checkElimination(p)) {
                state.players[p].eliminated = true;
                addLog(`❌ ${state.players[p].name} has been eliminated!`);
            }
        }

        // Auto advance turn
        setTimeout(() => {
            if (nextPlayer()) {
                renderAll();
            }
        }, 1200);
    }

    endTurnBtn.addEventListener('click', () => {
        state.selectedPawn = null;
        state.validTargets = [];
        if (nextPlayer()) {
            renderAll();
        }
    });

    // ── MODAL ──────────────────────────────────────────────────

    function showModal(title, text) {
        modalTitle.textContent = title;
        modalText.textContent = text;
        modalOverlay.classList.add('show');
    }

    modalClose.addEventListener('click', () => {
        modalOverlay.classList.remove('show');
    });

    // ── INIT ───────────────────────────────────────────────────

    function init() {
        initPlayers();
        createBoard();
        renderAll();
        addLog('🎮 Game started! Yellow pawns are unlocked for all players.');
        addLog('Flip coins to unlock pawns: 100=Red, 010=Blue, 001=Green');
    }

    init();
})();
