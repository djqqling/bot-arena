// BotArena app: Arena (live duel), Replay (step a finished duel from its
// seed), Leaderboard (round-robin), Version comparison (X vs Y on identical
// tasks) and Developer (bot interface, duel-log JSON export and import).

const params = new URLSearchParams(location.search);
const state = {
  botAId: params.get('a') || 'taktik',
  botBId: params.get('b') || 'marge',
  seed: params.get('seed') || '42',
  log: null,
  cursor: 0, // flat row index 0..59 across both legs
  playing: false,
  timer: null,
  compareX: 'taktik',
  compareY: 'taktik-v2',
};

const $ = (sel) => document.querySelector(sel);
const flatRows = () => state.log.legs.flatMap((leg) => leg.rows);
const botOptions = (selected) => ALL_BOTS.map((bot) =>
  `<option value="${bot.id}" ${bot.id === selected ? 'selected' : ''}>${botLabel(bot)}</option>`).join('');

function newDuel() {
  stopPlaying();
  state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
  state.cursor = 0;
  renderAll();
}

function totalsUpTo(cursor) {
  const totals = { [state.log.bots[0]]: 0, [state.log.bots[1]]: 0 };
  const wins = { [state.log.bots[0]]: 0, [state.log.bots[1]]: 0 };
  flatRows().slice(0, cursor + 1).forEach((row) => {
    if (row.winnerId) { totals[row.winnerId] += row.profit; wins[row.winnerId] += 1; }
  });
  return { totals, wins };
}

function capacityOf(botId, row) {
  const seat = row.seatBots.indexOf(botId);
  return seat === -1 ? START_CAPACITY : row.capacityAfter[seat];
}

function bidOf(botId, row) {
  const seat = row.seatBots.indexOf(botId);
  if (seat === -1 || row.bids[seat] === null) return 'pass';
  return row.valid[seat] ? String(row.bids[seat]) : `${row.bids[seat]} ✗`;
}

function seedHashBar(log) {
  return `<div class="seedhash">
    <div><div class="k">Seed</div><div class="v">${log.seed}</div></div>
    <div><div class="k">Duel-log hash</div><div class="v">${log.hash}</div></div>
    <div><div class="k">Deterministic</div><div class="big">same seed + same bots = same log, every replay</div></div>
  </div>`;
}

function botCard(botId, row, totals, wins, finished) {
  const bot = botById(botId);
  const capacity = capacityOf(botId, row);
  const isWinner = finished && state.log.winnerId === botId;
  return `<div class="botcard ${isWinner ? 'winner' : ''}">
    <div class="name">${botLabel(bot)} ${isWinner ? '🏆' : ''}</div>
    <div class="blurb">${bot.blurb}</div>
    <div class="score">${totals[botId]} <small>points · ${wins[botId]} orders won</small></div>
    <div class="capbar"><div class="capfill ${capacity <= 6 ? 'low' : ''}"
      style="width:${(capacity / START_CAPACITY) * 100}%"></div></div>
    <div class="muted">Capacity left this leg: <b>${capacity}</b> / ${START_CAPACITY}
      · bid on this order: <b>${bidOf(botId, row)}</b></div>
  </div>`;
}

function orderCard(row) {
  const winner = row.winnerId ? botLabel(botById(row.winnerId)) : 'nobody';
  return `<div class="ordercard">
    <h2>Leg ${row.leg} · Order ${row.index + 1} of 30 — winner: ${winner}${row.winnerId ? ` (+${row.profit})` : ''}</h2>
    <div class="ordergrid">
      <div><div class="num">${row.size}</div><div class="lab">capacity units</div></div>
      <div><div class="num">${row.ceiling}</div><div class="lab">price ceiling</div></div>
      <div><div class="num">${row.cost}</div><div class="lab">cost (3/unit)</div></div>
      <div><div class="num">${bidOf(state.log.bots[0], row)}</div><div class="lab">${botLabel(botById(state.log.bots[0]))} bid</div></div>
      <div><div class="num">${bidOf(state.log.bots[1], row)}</div><div class="lab">${botLabel(botById(state.log.bots[1]))} bid</div></div>
    </div>
    <div class="why"><b>Why:</b> ${row.why}</div>
  </div>`;
}

function orderTrack() {
  return `<div class="track">${flatRows().map((row, i) => {
    const cls = row.winnerId === state.log.bots[0] ? 'a' : row.winnerId === state.log.bots[1] ? 'b' : '';
    return `<div class="dot ${cls} ${i === state.cursor ? 'now' : ''}" data-jump="${i}"
      title="Leg ${row.leg} order ${row.index + 1}">${row.index + 1}</div>`;
  }).join('')}</div>
  <div class="muted">Orders 1–30 are leg 1, then the same 30 orders again with seats swapped.
  Blue = ${botLabel(botById(state.log.bots[0]))} won it, pink = ${botLabel(botById(state.log.bots[1]))}.</div>`;
}

function duelView() {
  const rows = flatRows();
  const row = rows[state.cursor];
  const { totals, wins } = totalsUpTo(state.cursor);
  const finished = state.cursor >= rows.length - 1;
  const verdict = finished
    ? (state.log.winnerId
      ? `🏆 ${botLabel(botById(state.log.winnerId))} wins the duel ${state.log.totals[state.log.bots[0]]}–${state.log.totals[state.log.bots[1]]}`
      : `Draw ${state.log.totals[state.log.bots[0]]}–${state.log.totals[state.log.bots[1]]}`)
    : `Order ${state.cursor + 1} of 60 (both legs)`;
  return `${seedHashBar(state.log)}
    <div class="versus">
      ${botCard(state.log.bots[0], row, totals, wins, finished)}
      <div class="vs">VS<div class="muted" style="font-size:15px">${verdict}</div></div>
      ${botCard(state.log.bots[1], row, totals, wins, finished)}
    </div>
    ${orderCard(row)}
    ${orderTrack()}`;
}

function transportButtons() {
  return `<button class="btn" data-act="restart">⏮ Restart</button>
    <button class="btn" data-act="back">◀ Step back</button>
    <button class="btn primary" data-act="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" data-act="forward">Step forward ▶</button>
    <button class="btn" data-act="end">⏭ Final order</button>`;
}

function renderArena() {
  $('#screen-arena').innerHTML = `
    <div class="controls">
      <label>Bot A<select id="botA">${botOptions(state.botAId)}</select></label>
      <label>Bot B<select id="botB">${botOptions(state.botBId)}</select></label>
      <label>Seed<input type="text" id="seedInput" value="${state.seed}" size="10"></label>
      <button class="btn primary" data-act="new">New duel</button>
      ${transportButtons()}
    </div>
    ${duelView()}`;
  $('#botA').onchange = (e) => { state.botAId = e.target.value; newDuel(); };
  $('#botB').onchange = (e) => { state.botBId = e.target.value; newDuel(); };
  $('#seedInput').onchange = (e) => { state.seed = e.target.value || '42'; newDuel(); };
}

function renderReplay() {
  const rows = flatRows();
  $('#screen-replay').innerHTML = `
    <div class="controls">
      <label>Replay seed<input type="text" id="replaySeed" value="${state.seed}" size="10"></label>
      <button class="btn primary" data-act="loadReplay">Load replay from seed</button>
      ${transportButtons()}
    </div>
    ${duelView()}
    <div class="panel"><h2>Step through the duel</h2>
      <input type="range" id="replaySlider" min="0" max="${rows.length - 1}" value="${state.cursor}">
      <div class="muted">Every order of both legs, with both hidden bids revealed.
      Click any row to jump to that order and read why it was won or lost.</div>
    </div>
    <table><thead><tr><th>Leg</th><th>Order</th><th class="num">Size</th><th class="num">Ceiling</th>
      <th class="num">${botLabel(botById(state.log.bots[0]))}</th>
      <th class="num">${botLabel(botById(state.log.bots[1]))}</th>
      <th>Winner</th><th class="num">Profit</th></tr></thead>
      <tbody>${rows.map((row, i) => `<tr data-jump="${i}" style="cursor:pointer;${i === state.cursor ? 'background:#2a2410;font-weight:800' : ''}">
        <td>${row.leg}</td><td>${row.index + 1}</td><td class="num">${row.size}</td>
        <td class="num">${row.ceiling}</td><td class="num">${bidOf(state.log.bots[0], row)}</td>
        <td class="num">${bidOf(state.log.bots[1], row)}</td>
        <td>${row.winnerId ? botLabel(botById(row.winnerId)) : '—'}</td>
        <td class="num">${row.winnerId ? '+' + row.profit : '0'}</td></tr>`).join('')}
      </tbody></table>`;
  $('#replaySlider').oninput = (e) => { state.cursor = Number(e.target.value); renderAll(); };
  $('#replaySeed').onchange = (e) => { state.seed = e.target.value || '42'; };
}

// Round-robin leaderboard: every pair of reference bots, both seat orders,
// on three fixed seeds. League points: 3 per win, 1 per draw.
function computeLeaderboard(seeds = ['11', '42', '97']) {
  const table = new Map(REFERENCE_BOTS.map((bot) => [bot.id,
    { bot, wins: 0, draws: 0, losses: 0, points: 0, score: 0, duels: 0 }]));
  for (let i = 0; i < REFERENCE_BOTS.length; i++) {
    for (let j = i + 1; j < REFERENCE_BOTS.length; j++) {
      for (const seed of seeds) {
        for (const [a, b] of [[REFERENCE_BOTS[i], REFERENCE_BOTS[j]],
                              [REFERENCE_BOTS[j], REFERENCE_BOTS[i]]]) {
          const log = runDuel(a, b, seed);
          for (const bot of [a, b]) {
            const row = table.get(bot.id);
            row.duels += 1;
            row.score += log.totals[bot.id];
            if (log.winnerId === bot.id) { row.wins += 1; row.points += 3; }
            else if (log.winnerId === null) { row.draws += 1; row.points += 1; }
            else row.losses += 1;
          }
        }
      }
    }
  }
  return [...table.values()].sort((x, y) =>
    y.points - x.points || y.score - x.score);
}

function renderLeaderboard() {
  const rows = computeLeaderboard();
  $('#screen-leaderboard').innerHTML = `
    <div class="panel"><h2>🏆 Leaderboard — round-robin of all built-in bots</h2>
    <p class="muted">Each pair plays both seat orders on seeds 11, 42 and 97
    (36 duels, every one replayable from its seed). League points: 3 per win, 1 per draw.</p>
    <table><thead><tr><th>#</th><th>Bot</th><th class="num">W</th><th class="num">D</th>
      <th class="num">L</th><th class="num">League points</th><th class="num">Avg score</th></tr></thead>
    <tbody>${rows.map((row, i) => `<tr class="${i === 0 ? 'champion' : ''}">
      <td>${i + 1}</td><td>${botLabel(row.bot)} <span class="muted">— ${row.bot.blurb}</span></td>
      <td class="num">${row.wins}</td><td class="num">${row.draws}</td><td class="num">${row.losses}</td>
      <td class="num">${row.points}</td><td class="num">${(row.score / row.duels).toFixed(1)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><h2>Developer — add your own bot</h2>
    <p class="muted">A bot is one JavaScript object whose <code>bid(state)</code> returns a hidden
    integer bid or <code>null</code> to pass. Add it to <code>ALL_BOTS</code> and it joins the
    arena, replay, leaderboard and version comparison. Full duel logs export and import as
    JSON on the Developer screen, hash-verified.</p>
    <pre>const myBot = { id: 'my-bot', name: 'MyBot', version: 'v1',
  bid(state) { // state.order {size, ceiling, cost}, ownCapacity, ordersLeft…
    if (state.ownCapacity &lt; state.order.size) return null;
    return state.order.cost + 2;
  } };</pre></div>`;
}

// Version comparison: X and Y face the same three opponents on the same
// seeds, so every difference is the version change, never the task.
function compareVersions(botX, botY, opponents, seeds = ['7', '42', '123']) {
  const matches = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(botX, opponent, seed);
      const logY = runDuel(botY, opponent, seed);
      matches.push({ opponent, seed, logX, logY,
        scoreX: logX.totals[botX.id], scoreY: logY.totals[botY.id] });
      logX.legs.forEach((leg, legIdx) => {
        leg.rows.forEach((rowX, rowIdx) => {
          const rowY = logY.legs[legIdx].rows[rowIdx];
          const winnerX = rowX.winnerId === botX.id ? 'X' : rowX.winnerId ? 'opp' : 'none';
          const winnerY = rowY.winnerId === botY.id ? 'Y' : rowY.winnerId ? 'opp' : 'none';
          if (winnerX !== winnerY || rowX.profit !== rowY.profit) {
            changedOrders.push({ opponent: opponent.id, seed, leg: rowX.leg,
              index: rowX.index, size: rowX.size, ceiling: rowX.ceiling,
              before: `${winnerX} +${rowX.profit}`, after: `${winnerY} +${rowY.profit}` });
          }
        });
      });
    }
  }
  return { matches, changedOrders };
}

function renderCompare() {
  const botX = botById(state.compareX);
  const botY = botById(state.compareY);
  const opponents = REFERENCE_BOTS.filter((bot) =>
    bot.id !== botX.id && bot.id !== botY.id).slice(0, 3);
  const { matches, changedOrders } = compareVersions(botX, botY, opponents);
  const totalX = matches.reduce((sum, m) => sum + m.scoreX, 0);
  const totalY = matches.reduce((sum, m) => sum + m.scoreY, 0);
  const diff = totalY - totalX;
  $('#screen-compare').innerHTML = `
    <div class="controls">
      <label>Version X<select id="compareX">${botOptions(state.compareX)}</select></label>
      <label>Version Y<select id="compareY">${botOptions(state.compareY)}</select></label>
      <div class="big">Same 3 opponents · same seeds 7, 42, 123 · identical tasks</div>
    </div>
    <div class="panel"><h2>${botLabel(botX)} → ${botLabel(botY)}:
      <span class="${diff >= 0 ? 'diffpos' : 'diffneg'}">${diff >= 0 ? '+' : ''}${diff} points</span>
      <span class="muted">(${totalX} → ${totalY} over ${matches.length} duels)</span></h2>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th class="num">${botLabel(botX)}</th>
      <th class="num">${botLabel(botY)}</th><th class="num">Difference</th></tr></thead>
    <tbody>${matches.map((m) => `<tr><td>${botLabel(m.opponent)}</td><td>${m.seed}</td>
      <td class="num">${m.scoreX}</td><td class="num">${m.scoreY}</td>
      <td class="num ${m.scoreY - m.scoreX >= 0 ? 'diffpos' : 'diffneg'}">
        ${m.scoreY - m.scoreX >= 0 ? '+' : ''}${m.scoreY - m.scoreX}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><h2>Orders where the result changed (${changedOrders.length})</h2>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th>
      <th class="num">Size</th><th class="num">Ceiling</th><th>With X</th><th>With Y</th></tr></thead>
    <tbody>${changedOrders.slice(0, 8).map((c) => `<tr><td>${c.opponent}</td><td>${c.seed}</td>
      <td>${c.leg}</td><td>${c.index + 1}</td><td class="num">${c.size}</td>
      <td class="num">${c.ceiling}</td><td>${c.before}</td><td>${c.after}</td></tr>`).join('')}
    </tbody></table>
    ${changedOrders.length > 8 ? `<p class="muted">…and ${changedOrders.length - 8} more changed orders.</p>` : ''}
    </div>`;
  $('#compareX').onchange = (e) => { state.compareX = e.target.value; renderCompare(); };
  $('#compareY').onchange = (e) => { state.compareY = e.target.value; renderCompare(); };
}

function renderDeveloper() {
  $('#screen-developer').innerHTML = `
    <div class="panel"><h2>Developer — the bot interface</h2>
    <p>A bot is a JavaScript object with a <code>bid(state)</code> function. It receives
    everything it may see and returns one hidden integer bid, or <code>null</code> to pass.
    A bid is valid only above the order's cost (3 points per capacity unit), at or under
    the price ceiling, with enough capacity left. Lowest valid bid wins; equal bids go to
    seat 1, and every duel swaps seats for the second leg.</p>
    <pre>const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  blurb: 'What my strategy does, in one line.',
  bid(state) {
    // state.order: { index, size, ceiling, cost }
    // state.ordersLeft, state.ownCapacity, state.opponentCapacity
    // state.ownScore, state.opponentScore, state.seat (0 = tie priority)
    // state.seed, state.leg, state.random (deterministic, in [0, 1))
    if (state.ownCapacity &lt; state.order.size) return null; // pass
    return state.order.cost + 2; // bid 2 points over cost
  },
};
// Add myBot to ALL_BOTS in src/reference-bots.js and it appears everywhere:
// arena, replay, leaderboard and version comparison.</pre></div>
    <div class="panel"><h2>Duel log — JSON export / import</h2>
    <p class="muted">The full log of the current duel (${botLabel(botById(state.log.bots[0]))}
    vs ${botLabel(botById(state.log.bots[1]))}, seed ${state.log.seed}, hash ${state.log.hash}).
    Import verifies the hash before replaying, so a tampered log is refused.</p>
    <textarea id="logText" placeholder="Export fills this box; paste a duel log here and import it."></textarea>
    <div class="row" style="margin-top:10px">
      <button class="btn primary" data-act="exportLog">Export current duel log</button>
      <button class="btn" data-act="importLog">Import &amp; replay</button>
      <span id="logStatus" class="muted"></span>
    </div></div>`;
}

function renderAll() {
  renderArena();
  renderReplay();
  renderLeaderboard();
  renderCompare();
  renderDeveloper();
}

function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((screen) =>
    screen.classList.toggle('active', screen.id === `screen-${name}`));
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
}

document.addEventListener('click', (event) => {
  const jump = event.target.closest('[data-jump]');
  if (jump) { stopPlaying(); state.cursor = Number(jump.dataset.jump); renderAll(); return; }
  const btn = event.target.closest('[data-act]');
  if (!btn) return;
  const last = flatRows().length - 1;
  const act = btn.dataset.act;
  if (act === 'new' || act === 'loadReplay') newDuel();
  else if (act === 'restart') { stopPlaying(); state.cursor = 0; renderAll(); }
  else if (act === 'back') { stopPlaying(); state.cursor = Math.max(0, state.cursor - 1); renderAll(); }
  else if (act === 'forward') { stopPlaying(); state.cursor = Math.min(last, state.cursor + 1); renderAll(); }
  else if (act === 'end') { stopPlaying(); state.cursor = last; renderAll(); }
  else if (act === 'play') {
    if (state.playing) { stopPlaying(); renderAll(); }
    else {
      if (state.cursor >= last) state.cursor = 0;
      state.playing = true;
      state.timer = setInterval(() => {
        if (state.cursor >= last) { stopPlaying(); }
        else state.cursor += 1;
        renderAll();
      }, 650);
      renderAll();
    }
  } else if (act === 'exportLog') {
    $('#logText').value = exportDuelLog(state.log);
    $('#logStatus').textContent = `Exported seed ${state.log.seed}, hash ${state.log.hash}.`;
  } else if (act === 'importLog') {
    try {
      const log = importDuelLog($('#logText').value);
      stopPlaying();
      state.log = log;
      state.seed = log.seed;
      state.botAId = log.bots[0];
      state.botBId = log.bots[1];
      state.cursor = 0;
      renderAll();
      showScreen('replay');
    } catch (err) {
      $('#logStatus').textContent = `Import refused: ${err.message}`;
    }
  }
});

$('#tabs').addEventListener('click', (event) => {
  const btn = event.target.closest('[data-screen]');
  if (btn) showScreen(btn.dataset.screen);
});

// Screenshot / deep-link mode: ?shot=arena|replay|leaderboard|compare&seed=42
state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
const shot = params.get('shot');
if (shot === 'arena') state.cursor = 8;
else if (shot === 'replay') state.cursor = 41;
renderAll();
if (shot) showScreen(shot);
