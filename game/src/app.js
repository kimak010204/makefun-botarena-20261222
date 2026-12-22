// BotArena app: Arena live duel, Replay from seed, Leaderboard round-robin,
// Version comparison, Developer page (bot interface + log export/import).
import { BUILT_IN_BOTS, botById } from './bots.js';
import { runDuel } from './duel-engine.js';
import { BOT_INTERFACE_DOC, PASS } from './bot-interface.js';
import { createReplay, openReplayFromSeed, replaySeek } from './replay.js';
import { runRoundRobinLeaderboard } from './leaderboard.js';
import { COMPARE_SEEDS, compareBotVersions } from './compare.js';
import { downloadDuelLogJSON, exportDuelLogJSON, importDuelLogJSON } from './log-export-import.js';

const screenEl = document.getElementById('screen');
const seedbarEl = document.getElementById('seedbar');
const rulesEl = document.getElementById('rulesline');
const RULES = '<b>Rules:</b> 30 orders (size 1–5, ceiling 8–28) · each bot starts with <b>24 capacity</b> · sealed integer bid or pass · '
  + 'valid bid <b>&gt; cost (3/unit)</b> and <b>≤ ceiling</b> · <b>lowest valid bid wins</b> · tie → <b>Seat 1 priority</b> · '
  + 'winner earns bid − cost · same orders replayed with <b>seats swapped</b> · higher total wins, equal = draw';
rulesEl.innerHTML = RULES;

const state = {
  screen: 'arena',
  arena: { a: 'taktik-v2', b: 'marge', seed: '17', log: null, step: 0, timer: null },
  replay: { a: 'taktik-v1', b: 'taktik-v2', seed: '28', replay: null },
  compare: { x: 'taktik-v1', y: 'taktik-v2' },
  leaderboard: null,
  devMessage: '',
};
state.arena.log = runDuel(botById(state.arena.a), botById(state.arena.b), state.arena.seed);
state.replay.replay = openReplayFromSeed(botById(state.replay.a), botById(state.replay.b), state.replay.seed);

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function botOptions(selected) {
  return BUILT_IN_BOTS.map((b) => `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}
function seedBar(log, note) {
  seedbarEl.innerHTML = `<div class="seedbar">
    <div><div class="k">SEED</div><div class="v">${esc(log.seed)}</div></div>
    <div><div class="k">DUEL-LOG HASH</div><div class="v hash">#${esc(log.hash)}</div></div>
    <div class="note">${note}</div></div>`;
}
function bigBar(leftK, leftV, rightK, rightV, note) {
  seedbarEl.innerHTML = `<div class="seedbar">
    <div><div class="k">${leftK}</div><div class="v">${leftV}</div></div>
    <div><div class="k">${rightK}</div><div class="v hash">${rightV}</div></div>
    <div class="note">${note}</div></div>`;
}

// Cumulative score and current-playing capacity for one bot after `step` rounds.
function botProgress(log, botId, step) {
  let score = 0, capacity = 24, won = 0;
  for (let i = 0; i < step; i++) {
    const r = log.rounds[i];
    if (r.winnerId === botId) { score += r.profit; won++; }
    const seat = r.seatBotIds.indexOf(botId);
    capacity = r.capacityAfter[seat];
  }
  return { score, capacity, won };
}

function botCard(log, bot, step, side) {
  const round = step > 0 ? log.rounds[step - 1] : null;
  const seat = round ? round.seatBotIds.indexOf(bot.id) : (side === 'left' ? 0 : 1);
  const prog = botProgress(log, bot.id, step);
  const isWinner = round && round.winnerId === bot.id;
  const bid = round ? round.bids[seat] : null;
  const bidText = !round ? 'SEALED' : bid === PASS ? 'PASS' : String(bid);
  const bidPct = round && Number.isInteger(bid) ? Math.min(100, (bid / 28) * 100) : 0;
  const bidNote = !round ? 'bids are hidden until the order is revealed'
    : round.valid[seat] ? (isWinner ? `valid · wins · +${round.profit} pts` : 'valid bid')
    : `no valid bid — ${esc(round.reasons[seat])}`;
  const pips = Array.from({ length: 24 }, (_, i) =>
    `<span class="pip ${i < prog.capacity ? 'full' : 'spent'}"></span>`).join('');
  return `<div class="botcard ${round ? (isWinner ? 'winner' : 'loser') : ''}">
    <div class="bothead">
      <div class="avatar" style="background:${bot.color}">${esc(bot.name[0])}</div>
      <div><div class="botname">${esc(bot.name)}</div><div class="bottag">${esc(bot.tagline)}</div></div>
      <div class="seat"><b>SEAT ${seat + 1}</b>${seat === 0 ? 'tie priority' : 'no tie priority'}<br>${prog.won} orders won</div>
    </div>
    <div class="score"><span class="n">${prog.score}</span><span class="l">pts total<br>both playings</span>
      ${isWinner ? `<span class="delta">+${round.profit}</span>` : ''}</div>
    <div class="caplabel">CAPACITY LEFT THIS PLAYING — ${prog.capacity} / 24</div>
    <div class="pips">${pips}</div>
    <div class="bidbox"><div class="l">SEALED BID THIS ORDER</div>
      <div class="bidrow"><span class="bidnum">${bidText}</span>
      <span class="bidbar"><span class="bidfill" style="display:block;width:${bidPct}%;background:${bot.color}"></span></span></div>
      <div class="bidnote">${bidNote}</div></div>
  </div>`;
}

function orderCard(log, step) {
  const round = step > 0 ? log.rounds[step - 1] : null;
  const next = step < 60 ? log.rounds[step] : null;
  const shown = round || next;
  const winner = round && round.winnerId ? botById(round.winnerId) : null;
  const blocks = Array.from({ length: shown.size }, () => '<span class="block">▣</span>').join('');
  return `<div class="ordercard">
    <div class="k">${round ? `PLAYING ${round.playing} OF 2 · SEATS ${round.playing === 1 ? 'AS DRAWN' : 'SWAPPED'}` : 'NEXT ORDER'}</div>
    <div class="big">Order ${shown.orderIndex} / 30</div>
    <div class="blocks">${blocks}</div>
    <div class="ordergrid">
      <div><div class="l">SIZE</div><div class="n">${shown.size}</div></div>
      <div><div class="l">CEILING</div><div class="n">${shown.ceiling}</div></div>
      <div><div class="l">COST 3×${shown.size}</div><div class="n">${shown.cost}</div></div>
    </div>
    <div class="winnerline">${!round ? 'Place your sealed bids…' : winner ? `🏆 ${esc(winner.name)} takes it` : 'No valid bid — nobody scores'}</div>
  </div>`;
}

function timeline(log, step, seekAttr) {
  const botA = botById(log.botA), botB = botById(log.botB);
  const row = (playing) => {
    const cells = log.rounds.filter((r) => r.playing === playing).map((r) => {
      const idx = (playing - 1) * 30 + r.orderIndex;
      const revealed = idx <= step;
      const color = !revealed ? '#232a4d' : r.winnerId === botA.id ? botA.color
        : r.winnerId === botB.id ? botB.color : '#4a4f6e';
      const ink = revealed && r.winnerId ? '#0b0e1a' : '#cdd6ff';
      return `<span class="cell ${idx === step ? 'cur' : ''}" data-${seekAttr}="${idx}" title="Order ${r.orderIndex}: size ${r.size}, ceiling ${r.ceiling}" style="background:${color};color:${ink}">${r.size}</span>`;
    }).join('');
    return `<div class="tl-row"><span class="l">PLAYING ${playing}${playing === 2 ? ' · SWAPPED' : ''}</span><span class="tl-cells">${cells}</span></div>`;
  };
  return `<div class="timeline">${row(1)}${row(2)}
    <div class="tl-row"><span class="l"></span><span style="color:var(--muted);font-size:13px">
    cell = order size · colour = winner (<span style="color:${botA.color}">■ ${esc(botA.name)}</span>
    <span style="color:${botB.color}">■ ${esc(botB.name)}</span> ■ nobody) · click a cell to jump</span></div></div>`;
}

function finalBanner(log, step) {
  if (step < 60) return '';
  const a = botById(log.botA), b = botById(log.botB);
  const text = log.draw
    ? `DRAW — ${esc(a.name)} ${log.totals[a.id]} : ${log.totals[b.id]} ${esc(b.name)}`
    : `🏆 ${esc(botById(log.winnerId).name)} WINS THE DUEL — ${esc(a.name)} ${log.totals[a.id]} : ${log.totals[b.id]} ${esc(b.name)}`;
  return `<div class="finalbanner">${text}</div>`;
}

function stepControls(prefix, step, playing) {
  return `<button class="btn" id="${prefix}-back" ${step === 0 ? 'disabled' : ''}>◀ Step back</button>
    <button class="btn primary" id="${prefix}-play">${playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="${prefix}-fwd" ${step >= 60 ? 'disabled' : ''}>Step forward ▶</button>
    <input type="range" id="${prefix}-range" min="0" max="60" value="${step}" aria-label="Order step">
    <span class="progress">Order ${step} / 60</span>`;
}

// ---------- Screen 1: Arena / live duel ----------
function renderArenaScreen() {
  const s = state.arena, log = s.log;
  seedBar(log, 'Same seed + same bots = identical duel log, every time. Hash covers seed, orders, all 60 bids and scores.');
  screenEl.innerHTML = `
    <div class="controls">
      <label>Bot A</label><select id="arena-a">${botOptions(s.a)}</select>
      <span class="vs">VS</span>
      <label>Bot B</label><select id="arena-b">${botOptions(s.b)}</select>
      <label>Seed</label><input type="text" id="arena-seed" value="${esc(s.seed)}">
      <button class="btn" id="arena-new">↻ New duel</button>
      ${stepControls('arena', s.step, !!s.timer)}
    </div>
    <div class="arena">${botCard(log, botById(log.botA), s.step, 'left')}${orderCard(log, s.step)}${botCard(log, botById(log.botB), s.step, 'right')}</div>
    ${s.step > 0 ? `<div class="why"><b>Why:</b> ${esc(log.rounds[s.step - 1].why)}</div>` : ''}
    ${finalBanner(log, s.step)}
    ${timeline(log, s.step, 'arena-seek')}`;
  const restart = () => {
    stopArenaTimer();
    s.a = document.getElementById('arena-a').value;
    s.b = document.getElementById('arena-b').value;
    s.seed = document.getElementById('arena-seed').value.trim() || '42';
    s.log = runDuel(botById(s.a), botById(s.b), s.seed);
    s.step = 0;
    renderArenaScreen();
  };
  document.getElementById('arena-new').onclick = restart;
  document.getElementById('arena-a').onchange = restart;
  document.getElementById('arena-b').onchange = restart;
  document.getElementById('arena-back').onclick = () => { s.step = Math.max(0, s.step - 1); renderArenaScreen(); };
  document.getElementById('arena-fwd').onclick = () => { s.step = Math.min(60, s.step + 1); renderArenaScreen(); };
  document.getElementById('arena-range').oninput = (e) => { s.step = Number(e.target.value); renderArenaScreen(); };
  document.getElementById('arena-play').onclick = () => {
    if (s.timer) { stopArenaTimer(); renderArenaScreen(); return; }
    if (s.step >= 60) s.step = 0;
    s.timer = setInterval(() => {
      s.step = Math.min(60, s.step + 1);
      if (s.step >= 60) stopArenaTimer();
      if (state.screen === 'arena') renderArenaScreen();
    }, 850);
    renderArenaScreen();
  };
  screenEl.querySelectorAll('[data-arena-seek]').forEach((el) => {
    el.onclick = () => { s.step = Number(el.dataset.arenaSeek); renderArenaScreen(); };
  });
}
function stopArenaTimer() {
  if (state.arena.timer) { clearInterval(state.arena.timer); state.arena.timer = null; }
}

// ---------- Screen 2: Replay from seed ----------
function renderReplayScreen() {
  const s = state.replay, replay = s.replay, log = replay.log, step = replay.step;
  seedBar(log, 'Replay is rebuilt from the seed alone — identical hash proves the same duel. Step through all 60 orders.');
  const round = step > 0 ? log.rounds[step - 1] : null;
  const windowRows = log.rounds.slice(Math.max(0, step - 3), Math.min(60, step + 2)).map((r) => {
    const idx = (r.playing - 1) * 30 + r.orderIndex;
    const bid = (seat) => (r.bids[seat] === PASS ? 'pass' : r.bids[seat]);
    return `<tr${idx === step ? ' style="background:#232b55"' : ''}>
      <td class="num">${idx}</td><td>P${r.playing} · #${r.orderIndex}</td>
      <td class="num">${r.size}</td><td class="num">${r.ceiling}</td>
      <td>${esc(botById(r.seatBotIds[0]).name)} <b>${bid(0)}</b> vs ${esc(botById(r.seatBotIds[1]).name)} <b>${bid(1)}</b></td>
      <td>${r.winnerId ? `🏆 ${esc(botById(r.winnerId).name)} +${r.profit}` : 'nobody'}</td></tr>`;
  }).join('');
  screenEl.innerHTML = `
    <div class="controls">
      <label>Bot A</label><select id="replay-a">${botOptions(s.a)}</select>
      <span class="vs">VS</span>
      <label>Bot B</label><select id="replay-b">${botOptions(s.b)}</select>
      <label>Seed</label><input type="text" id="replay-seed" value="${esc(s.seed)}">
      <button class="btn primary" id="replay-load">Open replay from seed</button>
      ${stepControls('replay', step, false)}
    </div>
    <div class="arena">${botCard(log, botById(log.botA), step, 'left')}${orderCard(log, step)}${botCard(log, botById(log.botB), step, 'right')}</div>
    <div class="why"><b>Why this order was ${round && round.winnerId ? 'won' : 'lost'}:</b>
      ${round ? esc(round.why) : 'Step forward to reveal the first order.'}</div>
    ${finalBanner(log, step)}
    <table style="margin-top:12px"><tr><th class="num">Step</th><th>Order</th><th class="num">Size</th>
      <th class="num">Ceiling</th><th>Sealed bids revealed</th><th>Result</th></tr>${windowRows}</table>`;
  const load = () => {
    s.a = document.getElementById('replay-a').value;
    s.b = document.getElementById('replay-b').value;
    s.seed = document.getElementById('replay-seed').value.trim() || '42';
    s.replay = openReplayFromSeed(botById(s.a), botById(s.b), s.seed);
    renderReplayScreen();
  };
  document.getElementById('replay-load').onclick = load;
  document.getElementById('replay-back').onclick = () => { replaySeek(replay, step - 1); renderReplayScreen(); };
  document.getElementById('replay-fwd').onclick = () => { replaySeek(replay, step + 1); renderReplayScreen(); };
  document.getElementById('replay-range').oninput = (e) => { replaySeek(replay, Number(e.target.value)); renderReplayScreen(); };
  document.getElementById('replay-play').onclick = () => { replaySeek(replay, step >= 60 ? 0 : 60); renderReplayScreen(); };
  document.getElementById('replay-play').textContent = step >= 60 ? '↺ Restart' : '⏭ Jump to end';
}

// ---------- Screen 3: Leaderboard ----------
function renderLeaderboardScreen() {
  if (!state.leaderboard) state.leaderboard = runRoundRobinLeaderboard(BUILT_IN_BOTS);
  const lb = state.leaderboard;
  bigBar('ROUND-ROBIN', `${lb.duelCount} DUELS`, 'SEEDS', lb.seeds.join(' · '),
    'Every pair, both seat orders, same seeds. League points: 3 per win, 1 per draw.');
  const rows = lb.rows.map((r, i) => `<tr>
    <td class="rank">${i + 1}</td>
    <td><span class="dot" style="background:${r.bot.color}"></span><b>${esc(r.bot.name)}</b>
      <span style="color:var(--muted)">— ${esc(r.bot.tagline)}</span></td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td>
    <td class="num">${r.losses}</td><td class="num" style="color:var(--gold);font-size:20px">${r.points}</td>
    <td class="num">${r.avgScore.toFixed(1)}</td>
    <td class="num ${r.diff >= 0 ? 'pos' : 'neg'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td></tr>`).join('');
  screenEl.innerHTML = `
    <h2>Leaderboard — round-robin of all built-in bots</h2>
    <div class="sub">${BUILT_IN_BOTS.length} bots · each pair plays both seat orders on seeds ${lb.seeds.join(', ')} ·
      every duel is 30 orders twice with seats swapped · deterministic: rerunning gives this exact table.</div>
    <table><tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">W</th><th class="num">D</th>
      <th class="num">L</th><th class="num">League pts</th><th class="num">Avg score</th><th class="num">Score diff</th></tr>${rows}</table>
    <div class="devstrip">
      <div class="panel"><b>Developer: the bot interface</b>
        <pre style="margin-top:8px">${esc(BOT_INTERFACE_DOC)}</pre></div>
      <div class="panel"><b>Duel-log JSON</b>
        <p style="color:var(--muted);margin:8px 0">Export the full log of the current arena duel
        (seed ${esc(state.arena.log.seed)}, hash #${esc(state.arena.log.hash)}), or import a log and replay it.</p>
        <button class="btn primary" id="lb-export">⬇ Export duel log JSON</button>
        <button class="btn" id="lb-import">⬆ Import log…</button>
        <p style="color:var(--muted);margin-top:10px">Full docs on the <b>Developer</b> tab.</p></div>
    </div>`;
  document.getElementById('lb-export').onclick = () => downloadDuelLogJSON(state.arena.log);
  document.getElementById('lb-import').onclick = () => showScreen('developer');
}

// ---------- Screen 4: Version comparison ----------
function renderCompareScreen() {
  const { x, y } = state.compare;
  const opponents = BUILT_IN_BOTS.filter((b) => b.id !== x && b.id !== y).slice(0, 3);
  const cmp = compareBotVersions(botById(x), botById(y), opponents, COMPARE_SEEDS);
  bigBar('VERSION X → Y', `${cmp.totalX} → ${cmp.totalY}`,
    'DIFFERENCE', `${cmp.totalDiff >= 0 ? '+' : ''}${cmp.totalDiff} PTS`,
    `Same 3 opponents, same seeds (${COMPARE_SEEDS.join(', ')}): ${cmp.duelCount} duels per version.`);
  const matchRows = cmp.matches.map((m) => `<tr>
    <td><span class="dot" style="background:${m.opponent.color}"></span><b>${esc(m.opponent.name)}</b></td>
    <td class="num">${m.scoreX} <span style="color:var(--muted)">(opp ${m.oppVsX})</span></td>
    <td class="num">${m.scoreY} <span style="color:var(--muted)">(opp ${m.oppVsY})</span></td>
    <td class="num ${m.diff >= 0 ? 'pos' : 'neg'}">${m.diff >= 0 ? '+' : ''}${m.diff}</td></tr>`).join('');
  const outcome = (o, profit) => (o === 'version' ? `won +${profit}` : o === 'opponent' ? 'lost' : 'nobody');
  const changedRows = cmp.changedOrders.slice(0, 40).map((c) => `<tr>
    <td>${esc(c.opponent)}</td><td class="num">${esc(c.seed)}</td>
    <td class="num">P${c.playing} #${c.orderIndex}</td>
    <td class="num">${c.size} / ${c.ceiling}</td>
    <td class="num">${c.xBid === PASS ? 'pass' : c.xBid} → ${outcome(c.xOutcome, c.xProfit)}</td>
    <td class="num">${c.yBid === PASS ? 'pass' : c.yBid} → ${outcome(c.yOutcome, c.yProfit)}</td></tr>`).join('');
  screenEl.innerHTML = `
    <div class="controls">
      <label>Version X</label><select id="cmp-x">${botOptions(x)}</select>
      <span class="vs">→</span>
      <label>Version Y</label><select id="cmp-y">${botOptions(y)}</select>
      <span style="color:var(--muted);font-weight:700">vs ${opponents.map((o) => esc(o.name)).join(', ')} · seeds ${COMPARE_SEEDS.join(', ')}</span>
      <span class="progress">${cmp.changedOrders.length} orders changed result</span>
    </div>
    <div class="cols">
      <div>
        <table><tr><th>Opponent</th><th class="num">${esc(cmp.versionX.name)} score</th>
          <th class="num">${esc(cmp.versionY.name)} score</th><th class="num">Diff Y−X</th></tr>${matchRows}
          <tr><td><b>Total (${cmp.duelCount} duels each)</b></td><td class="num"><b>${cmp.totalX}</b></td>
          <td class="num"><b>${cmp.totalY}</b></td>
          <td class="num ${cmp.totalDiff >= 0 ? 'pos' : 'neg'}"><b>${cmp.totalDiff >= 0 ? '+' : ''}${cmp.totalDiff}</b></td></tr></table>
        <div class="why" style="margin-top:12px"><b>Verdict:</b> ${esc(cmp.versionY.name)} scores
          ${Math.abs(cmp.totalDiff)} pts ${cmp.totalDiff >= 0 ? 'more' : 'less'} than ${esc(cmp.versionX.name)}
          on identical tasks (${cmp.winsY} vs ${cmp.winsX} duel wins).</div>
      </div>
      <div>
        <b>Orders where the result changed</b>
        <span style="color:var(--muted)">(first ${Math.min(40, cmp.changedOrders.length)} of ${cmp.changedOrders.length})</span>
        <div class="changed" style="margin-top:8px"><table>
          <tr><th>Opponent</th><th class="num">Seed</th><th class="num">Order</th><th class="num">Size/Ceil</th>
          <th class="num">${esc(cmp.versionX.name)}</th><th class="num">${esc(cmp.versionY.name)}</th></tr>
          ${changedRows || '<tr><td colspan="6">No order changed — versions behave identically here.</td></tr>'}
        </table></div>
      </div>
    </div>`;
  document.getElementById('cmp-x').onchange = (e) => { state.compare.x = e.target.value; renderCompareScreen(); };
  document.getElementById('cmp-y').onchange = (e) => { state.compare.y = e.target.value; renderCompareScreen(); };
}

// ---------- Screen 5: Developer ----------
function renderDeveloperScreen() {
  const log = state.arena.log;
  bigBar('BOT INTERFACE', 'bid(state)', 'CURRENT DUEL', `#${log.hash}`,
    `Arena duel seed ${log.seed}: ${botById(log.botA).name} vs ${botById(log.botB).name}. Export or import its full log below.`);
  screenEl.innerHTML = `
    <div class="cols">
      <div class="panel">
        <h2>Write a bot</h2>
        <p class="sub">A bot is a JavaScript function that receives the <b>visible state</b> and returns an
        integer bid or <b>PASS</b>. It never sees the opponent's hidden bid or capacity.</p>
        <pre>${esc(BOT_INTERFACE_DOC)}</pre>
        <p style="margin-top:12px;color:var(--muted)"><b style="color:var(--ink)">state</b> =
          order {index, size, ceiling, cost}, playing (1|2), seat (0|1), ownCapacity, ownScore,
          ordersLeft, history (revealed past orders), rng() — a seeded random source, so even
          random bots replay identically.<br><br>
          <b style="color:var(--ink)">Add your bot:</b> define it in <code>src/bots.js</code> with
          <code>defineBot(...)</code>, add it to <code>BUILT_IN_BOTS</code>, reload — it appears in
          Arena, Replay, Leaderboard and Compare automatically.</p>
      </div>
      <div class="panel">
        <h2>Duel-log JSON export / import</h2>
        <p class="sub">The full log: seed, 30 orders, all 60 rounds (bids, validity, winner,
        capacity, scores), totals and hash. Import verifies the hash before replaying.</p>
        <textarea id="dev-json" placeholder="Export fills this box — or paste a duel log here and import it."></textarea>
        <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap">
          <button class="btn primary" id="dev-export">Export current duel log</button>
          <button class="btn" id="dev-download">⬇ Download .json</button>
          <button class="btn" id="dev-import">⬆ Import &amp; open replay</button>
        </div>
        <div class="msg" id="dev-msg">${esc(state.devMessage)}</div>
      </div>
    </div>`;
  document.getElementById('dev-export').onclick = () => {
    document.getElementById('dev-json').value = exportDuelLogJSON(state.arena.log);
    state.devMessage = `Exported seed ${log.seed} duel, hash #${log.hash}.`;
    document.getElementById('dev-msg').textContent = state.devMessage;
  };
  document.getElementById('dev-download').onclick = () => downloadDuelLogJSON(state.arena.log);
  document.getElementById('dev-import').onclick = () => {
    try {
      const imported = importDuelLogJSON(document.getElementById('dev-json').value);
      state.replay = { a: imported.botA, b: imported.botB, seed: imported.seed, replay: createReplay(imported) };
      state.devMessage = `Imported seed ${imported.seed}, hash #${imported.hash} verified.`;
      showScreen('replay');
    } catch (err) {
      state.devMessage = `Import failed: ${err.message}`;
      document.getElementById('dev-msg').textContent = state.devMessage;
    }
  };
}

const RENDERERS = {
  arena: renderArenaScreen, replay: renderReplayScreen,
  leaderboard: renderLeaderboardScreen, compare: renderCompareScreen,
  developer: renderDeveloperScreen,
};
function showScreen(name) {
  if (name !== 'arena') stopArenaTimer();
  state.screen = name;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  RENDERERS[name]();
}
document.querySelectorAll('#nav button').forEach((b) => { b.onclick = () => showScreen(b.dataset.screen); });

// Deep links, e.g. #arena?seed=42&a=taktik-v2&b=sprint&step=17
//                   #replay?seed=42&a=taktik-v2&b=marge&step=23
//                   #leaderboard   #compare?x=taktik-v1&y=taktik-v2   #developer
function applyDeepLink() {
  const raw = location.hash.replace(/^#/, '');
  const [name, query] = raw.split('?');
  const params = new URLSearchParams(query || '');
  if (name === 'arena' || name === 'replay') {
    const target = state[name];
    if (params.get('a')) target.a = params.get('a');
    if (params.get('b')) target.b = params.get('b');
    if (params.get('seed')) target.seed = params.get('seed');
    if (name === 'arena') {
      target.log = runDuel(botById(target.a), botById(target.b), target.seed);
      target.step = Math.max(0, Math.min(60, Number(params.get('step')) || 0));
    } else {
      target.replay = openReplayFromSeed(botById(target.a), botById(target.b), target.seed);
      replaySeek(target.replay, Number(params.get('step')) || 0);
    }
  }
  if (name === 'compare') {
    if (params.get('x')) state.compare.x = params.get('x');
    if (params.get('y')) state.compare.y = params.get('y');
  }
  showScreen(RENDERERS[name] ? name : 'arena');
}
applyDeepLink();
