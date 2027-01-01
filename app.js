import { renderCardPilePreview } from './vendor/games-chest-ui/card-pile.js?v=1.51.2-02b19e0e5213';
import { bindGamePageFullscreen, bindGamePageOrientation } from './vendor/games-chest-ui/game-page.js?v=1.51.2-02b19e0e5213';
import { bindSettingsInfo, mountSettingsDialog } from './vendor/games-chest-ui/shared-settings.js?v=1.51.2-02b19e0e5213';
(() => {
  const boardView = GamesChestSolitaireBoard;
  let backupRecoveryFailed = false;
  try { GaribaldkaBackup.recover(localStorage); } catch { backupRecoveryFailed = true; }
  const engine = GaribaldkaEngine;
  const i18n = DominoI18n;
  const get = id => document.getElementById(id);
  const gameNames = {
    pl: 'Garibaldka', en: 'Russian Bank', fr: 'Crapette', de: 'Streitpatience',
    es: 'Crapé', it: 'Crapette', ar: 'طنج', uk: 'Гарібальдка',
    'zh-Hans': '双人接龙', hi: 'दो खिलाड़ियों का सॉलिटेयर'
  };
  const resultsKey = 'garibaldka.results.v1';
  const gameKey = 'garibaldka.game.v1';
  const prefsKey = 'garibaldka.preferences.v1';
  const winsKey = 'garibaldka.achievements.v1';
  const themes = { classic: 'Classic', garden: 'Garden', tropics: 'Tropics', beach: 'Beach', porcelain: 'Porcelain', ink: 'Ink & paper', sage: 'Sage', studio: 'Studio', aurora: 'Aurora',
    forma: 'Forma', energy: 'Energy', tangerine: 'Tangerine', ukraine: 'Ukraine',
    copper: 'Copper & Patina', 'night-sky': 'Navy', 'starry-sky': 'Night sky', 'orange-grove': 'Orange Grove' };
  const featuredThemes = ['classic', 'porcelain', 'ink', 'ukraine'];
  const { rewards, retiredFreeThemes } = GaribaldkaBackup;
  const paletteFor = id => ({ garden: 'sage', 'orange-grove': 'tangerine', 'starry-sky': 'night-sky' })[id] ?? id;
  const gallery = get('theme-gallery');
  const winsLabels = { pl: 'wygranych', en: 'wins', de: 'Siege', es: 'victorias', fr: 'victoires',
    it: 'vittorie', uk: 'перемог', ar: 'انتصارات', hi: 'जीत', 'zh-Hans': '胜场' };
  const themeName = id => GamesChestThemeGallery.catalogue.name(id === 'night-sky' ? 'navy' : id, prefs.language);
  function applyTheme(value) {
    prefs.theme = value;
    save();
    render();
  }
  function openGallery() {
    clearTimeout(computerTimer);
    const winsLabel = winsLabels[prefs.language] ?? winsLabels.en;
    GamesChestThemeGallery.open(gallery, {
      entries: Object.keys(themes).map(id => ({
        id, label: themeName(id), available: !locked(id),
        reward: rewards[id] ? { goal: rewards[id], count: wins, description: winsLabel } : undefined
      })),
      featured: featuredThemes, current: prefs.theme, trigger: get('theme'),
      preview: ({ id, label }) => GamesChestThemeGallery.frame(`theme-preview.html?theme=${id}&v=1.24.1`, label),
      choose: applyTheme, onClose: scheduleComputer
    });
  }

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  const prefs = { language: 'pl', theme: 'classic', contrast: false, large: false,
    strict: true, reservePriority: false, stopWindow: "unlimited", difficulty: "medium", falseStopPenalty: false, kingsOnly: true, showUndo: false, showCounts: false, showMoveLog: false, showTargets: false, lockDrawn: true, distinguishDecks: true, animationSpeed: "normal", ...read(prefsKey) };
  if (!prefs.themeGallery) {
    if (prefs.theme === 'tangerine-grove') prefs.theme = 'orange-grove';
    if (prefs.theme === 'night-sky') prefs.theme = 'starry-sky';
    prefs.themeGallery = true;
  }
  let wins = read(winsKey) ?? 0;
  const savedGame = read(gameKey);
  let state = savedGame?.state ?? savedGame ?? engine.deal(prefs);
  // Earlier saves kept the timer and penalty only in the preferences.
  const ruleKeys = ['strict', 'kingsOnly', 'reservePriority', 'falseStopPenalty', 'stopWindow'];
  const rulesOf = options => Object.fromEntries(ruleKeys.map(name => [name, options[name]]));
  let activeRules = rulesOf({ ...prefs, ...state, ...savedGame?.activeRules });
  const difficulties = ['easy', 'medium', 'high', 'expert'];
  if (!difficulties.includes(prefs.difficulty)) prefs.difficulty = 'medium';
  let activeDifficulty = difficulties.includes(savedGame?.activeDifficulty) ? savedGame.activeDifficulty : prefs.difficulty;
  const history = savedGame?.history ?? [];
  const future = savedGame?.future ?? [];
  let lastWinner = savedGame?.lastWinner ?? null;
  const results = read(resultsKey) ?? {};
  let started = savedGame?.started ?? Boolean(savedGame && (
    history.length || future.length || state.moveLog?.length || state.pending ||
    state.goals.some(pile => pile.length) || state.players.some(player =>
      player.drawn.length || player.waste.length || player.stock.length !== 35 || player.reserve.length !== 13)));
  // Older saves retain only the last 40 snapshots. Never replay a mid-game position.
  function openingOf(candidate) {
    if (!candidate || candidate.moveLog?.length || candidate.pending || candidate.winner != null ||
        candidate.stalled || candidate.abandoned || candidate.rows?.length !== 8 ||
        !candidate.rows.every(row => row.length === 1) || !candidate.goals?.every(goal => !goal.length) ||
        candidate.players?.length !== 2 || !candidate.players.every(player =>
          player.reserve.length === 13 && player.stock.length === 35 && !player.waste.length && !player.drawn.length)) return null;
    return structuredClone(candidate);
  }
  let openingState = openingOf(savedGame?.openingState ?? history[0] ?? state);
  let pendingResult = savedGame?.pendingResult ?? null;
  function newGameId() {
    return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  }
  let gameId = savedGame?.gameId ?? newGameId();
  let rewarded = savedGame?.rewarded ?? (engine.resultWinner(state) === 0);
  let selected;
  let saved = !backupRecoveryFailed;
  let computerTimer;
  let computerFlight;
  let stopReady = false;
  const speedFactors = { slow: 1.6, normal: 1, fast: 0.6 };
  const motionTime = ms => ms * (speedFactors[prefs.animationSpeed] ?? 1);
  const overlooksOpportunity = () => Math.random() < ({ easy: .25, medium: .10 }[activeDifficulty] ?? 0);
  const overlooksRow = () => Math.random() < ({ easy: .08, medium: .03 }[activeDifficulty] ?? 0);
  const human = 0;
  const computer = 1;
  const finished = () => state.winner !== null || state.stalled || state.abandoned;
  const waitingForStopAcknowledgment = () => state.stopBy === computer &&
    (state.turn === computer || state.pending?.required.length > 0) && !finished();
  const pendingCorrectionIndex = () => engine.preferredFoundationIndex(state, state.pending.required);
  const humanCanPlay = () => state.turn === human && !state.pending && !finished();
  const messages = () => opponentStrings[prefs.language] ?? opponentStrings.en;
  const ref = (group, index) => ({ group, index });
  const key = pile => pile.group + pile.index + (pile.count > 1 ? '-' + pile.count : '');
  const label = index => (garibaldkaStrings[prefs.language] ?? garibaldkaStrings.en)[index];
  const tr = text => i18n.text(text, prefs.language);
  const stopActionLabel = () => (settingsGroupStrings[prefs.language] ?? settingsGroupStrings.en).stop;
  const face = boardView.cardName;
  let unlockedThemes = read('garibaldka.unlocks.v1') ?? [];
  if (retiredFreeThemes.includes(prefs.theme) && !unlockedThemes.includes(prefs.theme)) {
    unlockedThemes = [...unlockedThemes, prefs.theme];
  }
  const locked = theme => !unlockedThemes.includes(theme) && wins < (rewards[theme] ?? 0);

  document.addEventListener('visibilitychange', scheduleComputer);

  function save() {
    try {
      if (backupRecoveryFailed) throw Error('Recovery required');
      localStorage.setItem('garibaldka.unlocks.v1', JSON.stringify(earnedThemes()));
      localStorage.setItem(gameKey, JSON.stringify({ state, openingState, history, future, rewarded, lastWinner, gameId, started, pendingResult, activeDifficulty, activeRules }));
      localStorage.setItem(prefsKey, JSON.stringify(prefs));
      localStorage.setItem(winsKey, JSON.stringify(wins));
      saved = true;
    } catch { saved = false; }
  }

  function recordResult(outcome, reason = 'natural') {
    if (backupRecoveryFailed) return false;
    Object.assign(results, read(resultsKey));
    if (Object.hasOwn(results, gameId)) return true;
    const entry = { outcome, reason, endedAt: Date.now() };
    try {
      localStorage.setItem(resultsKey, JSON.stringify({ ...results, [gameId]: entry }));
      results[gameId] = entry;
      return true;
    } catch { saved = false; return false; }
  }

  function update(run, { computerMove, selectDrawn = false, record = false, origins, mode } = {}) {
    computerFlight = undefined;
    motion.cancel();
    stopReady = false;
    stack.reset();
    const previouslyFinished = finished();
    const oldWinner = engine.resultWinner(state);
    const wasWaitingForStop = waitingForStopAcknowledgment();
    const previous = record ? structuredClone(state) : null;
    const result = run();
    const winner = engine.resultWinner(state);
    if (record && (result === 'played' || result === 'challenge')) {
      delete state.stopBy;
      delete state.falseStop;
    }
    if (previous && result !== 'invalid' && result !== 'blocked' && result !== false) {
      history.push(previous);
      if (history.length > 40) history.shift();
      future.length = 0;
    }
    selected = selectDrawn && (result === 'played' || result === true) ? ref('drawn', human) : undefined;
    if (mode && humanCanPlay() && state.players[human].drawn.length) selected = ref('drawn', human);
    if (!rewarded && oldWinner === null && winner === human) {
      wins++;
      rewarded = true;
    }
    if (!previouslyFinished && finished() && !state.abandoned) {
      pendingResult = winner === human ? 'win' : winner === computer ? 'loss' : 'draw';
      if (mode !== 'undo' && mode !== 'redo') {
        window.GamesChestCoins?.submit(openingState ? JSON.stringify(openingState) : gameId, {result:'natural',won:winner===human});
      }
    }
    save();
    if (saved && pendingResult && recordResult(pendingResult)) {
      pendingResult = null;
      save();
    }
    const before = !reduced.matches && mode !== 'deal' && get('tableau').childElementCount
      ? captureBoard() : null;
    render();
    const flight = mode === 'deal' ? showDeal() : before && showChanges(before, origins, mode, computerMove);
    if (oldWinner === null && winner === human) GameVictory(true, winnerLabel(), get('tableau'));
    if (computerMove) markComputerTarget(computerMove);
    // A pending play is already on screen. Accepting it must not replay it.
    if (flight && (mode === 'deal' || (computerMove && state.pending))) {
      computerFlight = flight;
      flight.then(() => {
        if (computerFlight !== flight) return;
        computerFlight = undefined;
        scheduleComputer();
      });
    }
    if (!wasWaitingForStop && waitingForStopAcknowledgment()) get('acknowledge-stop').focus({ preventScroll: true });
    scheduleComputer();
  }

  function applyAction(action, run = () => engine.play(state, action), stopBy, falseStop = false) {
    const player = state.turn;
    const card = action.type === 'move' ? pileCards(action.from).at(-1)
      : state.players[player].drawn.at(-1);
    const result = run();
    if (result === 'challenge') started = true;
    if (result === 'played' || result === true) {
      started = true;
      const entries = state.moveLog ??= [];
      if (stopBy === human) state.stopBy = stopBy;
      entries.push({ ...action, player, stopBy, falseStop, card: action.type === 'draw'
        ? state.players[player].drawn.at(-1) : card });
      if (entries.length > 40) entries.shift();
    }
    return result;
  }

  function cardAt(id) {
    return document.querySelector('[data-focus="' + id + '"]');
  }

  const table = get('tableau').closest('.gc-solitaire-panel');
  const motion = GamesChestCardMotion.mount(table);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const backAt = (node, id) => motion.captureBack(node, { secondary: prefs.distinguishDecks && id >= 52 });
  const coveredReserveCards = new WeakMap();

  // Compare the visible piles, including previews awaiting "Stop!". The engine
  // intentionally keeps a different position until the opponent responds.
  function visibleCards() {
    const cards = new Map();
    for (const node of table.querySelectorAll('[data-motion-id]')) {
      const row = node.closest('.card-row');
      const top = row?.lastElementChild ?? node;
      cards.set(Number(node.dataset.motionId), { node, pile: top.dataset.focus });
    }
    return cards;
  }

  function captureBoard() {
    const cards = visibleCards();
    const piles = new Map();
    for (const card of cards.values()) {
      card.from = motion.capture(card.node);
      if (card.node.dataset.focus) piles.set(card.node.dataset.focus, card.from);
    }
    for (const node of table.querySelectorAll('.playing-card.empty[data-focus]')) {
      piles.set(node.dataset.focus, motion.capture(node));
    }
    const covered = new Set([human, computer].flatMap(index => coveredReserveCards.get(cardAt('reserve' + index)) ?? []));
    return { cards, piles, covered };
  }

  function showChanges(before, origins, mode, computerMove) {
    const cards = visibleCards();
    const moves = [];
    const reveals = [];
    for (const [id, { node, pile }] of cards) {
      const old = before.cards.get(id);
      if (old?.pile === pile) continue;
      if (!old) {
        if (pile.startsWith('drawn') || (pile.startsWith('reserve') && !before.covered.has(id))) {
          reveals.push({ from: backAt(node, id), to: node, flip: true });
        }
        continue;
      }
      const previous = before.piles.get(pile);
      const under = pile.startsWith('goals') || pile.startsWith('waste') || previous?.slot ? previous : null;
      if (under) before.piles.delete(pile);
      moves.push({ from: origins?.get(id) ?? old.from, to: node, under });
    }
    for (const [id, old] of before.cards) {
      if (old.pile.startsWith('drawn') && !cards.has(id)) {
        const to = cardAt('draw' + old.pile.at(-1));
        if (to) moves.push({ from: old.from, to, flip: true });
      }
    }
    if (!reveals.length && !moves.length) return;
    const kind = mode ?? (moves.length ? 'move' : 'flip');
    const durationMs = computerMove ? motionTime(kind === 'flip' ? 240 : 360) : undefined;
    // The newly exposed reserve turns beneath the departing card.
    return motion.play([...reveals, ...moves], kind, { durationMs });
  }

  function showDeal() {
    if (reduced.matches) return;
    const moves = [];
    for (const [id, { node }] of visibleCards()) {
      moves.push({ from: backAt(cardAt('draw' + Math.floor(id / 52)), id), to: node, flip: true });
    }
    return motion.play(moves, 'deal');
  }

  function playComputerMove(action, run, stopBy) {
    const to = action.type === 'move' ? key(action.to) : action.type === 'draw' ? 'drawn' + computer
      : state.players[computer].drawn.length ? 'waste' + computer : null;
    update(() => applyAction(action, run, stopBy), { computerMove: to });
  }

  function markComputerTarget(to) {
    const target = cardAt(to);
    if (!target) return;
    target.classList.add('computer-move-target');
    setTimeout(() => target.classList.remove('computer-move-target'), motionTime(520));
  }

  const opensStopWindow = action => action?.type === 'move' && ['rows', 'reserve'].includes(action.to.group);

  const waitsForContinue = () => activeRules.stopWindow === 'unlimited';
  const canChallengeComputerMove = action => state.strict && opensStopWindow(action);
  const reviewsComputerMove = action => canChallengeComputerMove(action) ||
    (waitsForContinue() && (action?.type === 'move' ||
      (action?.type === 'end' && state.players[computer].drawn.length > 0)));

  function acceptComputerMove() {
    if (state.turn !== computer || !state.pending) return;
    update(() => applyAction(state.pending.action, () => engine.resolveChallenge(state, human)));
  }

  function callStop() {
    if (!stopReady || state.turn !== computer || !canChallengeComputerMove(state.pending?.action)) return;
    if (!state.pending.required.length) {
      update(() => {
        if (activeRules.falseStopPenalty) state.skipHumanTurn = true;
        state.falseStop = activeRules.falseStopPenalty ? 'penalty' : 'valid';
        return applyAction(state.pending.action, () => engine.resolveChallenge(state, human), undefined, true);
      }, { record: true });
      return;
    }
    const index = engine.preferredFoundationIndex(state, state.pending.required);
    update(() => applyAction(state.pending.required[index],
      () => engine.resolveChallenge(state, human, index), human), { record: true });
  }

  document.addEventListener('gc-welcome-open', () => clearTimeout(computerTimer));
  document.addEventListener('gc-welcome-close', scheduleComputer);
  function scheduleComputer() {
    clearTimeout(computerTimer);
    stopReady = false;
    if (document.hidden || computerFlight || get('gc-welcome')?.open || gallery.open || get('settings').open || get('statistics').open || finished() || waitingForStopAcknowledgment() || get('confirm-game').open) return;
    if (state.pending) {
      if (state.turn === human) {
        computerTimer = setTimeout(() => {
          if (overlooksOpportunity()) {
            const { action } = state.pending;
            update(() => applyAction(action, () => engine.resolveChallenge(state, computer)),
              { selectDrawn: action.type === 'draw' });
            return;
          }
          update(() => { state.stopBy = computer; });
        }, motionTime(650));
      } else if (!reviewsComputerMove(state.pending.action)) {
        computerTimer = setTimeout(acceptComputerMove, 0);
      } else {
        stopReady = true;
        const stop = cardAt('stop');
        if (stop) {
          stop.disabled = !canChallengeComputerMove(state.pending.action);
          if (!stop.disabled) get('instruction').textContent = messages()[7];
        }
        const proceed = cardAt('allow');
        if (proceed) proceed.disabled = false;
        if (!waitsForContinue()) computerTimer = setTimeout(acceptComputerMove, Number(activeRules.stopWindow));
      }
      return;
    }
    if (state.turn === computer) {
      computerTimer = setTimeout(() => {
        const { continuation, ...action } = engine.computerAction(
          state, state.computerContinuation, overlooksOpportunity(), activeDifficulty, overlooksOpportunity, overlooksRow);
        playComputerMove(action, () => {
          state.computerContinuation = continuation;
          return engine.play(state, action, reviewsComputerMove(action));
        });
      }, motionTime(550));
    }
  }

  function button(text, run, id) {
    const node = document.createElement('button');
    node.textContent = text;
    node.onclick = run;
    node.dataset.focus = id;
    return node;
  }

  function pileCards(pile) {
    return ['rows','goals'].includes(pile.group)
      ? state[pile.group][pile.index] : state.players[pile.index][pile.group];
  }

  function restoreFoundationOrder() {
    const order = state.goalOrder;
    if (!order) return;
    state.goals = order.map(index => state.goals[index]);
    if (state.pending) {
      for (const { to } of [state.pending.action, ...state.pending.required]) {
        if (to?.group === 'goals') to.index = order.indexOf(to.index);
      }
    }
    delete state.goalOrder;
    delete state.goalSuits;
  }

  function canDiscard(from, to) {
    return from.group === 'drawn' && from.index === human && state.players[human].drawn.length > 0
      && to.group === 'waste' && to.index === human;
  }

  function canDrop(from, to) {
    if (!humanCanPlay() || to.count) return false;
    if (from.count > 1) return engine.rowTransfer(state, from, to).length > 0;
    return canDiscard(from, to) || engine.canMove(state, from, to);
  }

  function applyStopPreference() {
    const keepReview = state.turn === computer && waitsForContinue();
    if (!activeRules.strict && state.pending && !keepReview) {
      if (state.turn === human && state.stopBy === computer) delete state.stopBy;
      return applyAction(state.pending.action, () => engine.setStrict(state, false));
    }
    engine.setStrict(state, activeRules.strict, keepReview);
    engine.setReservePriority(state, activeRules.reservePriority);
    if (state.pending && state.turn === human && !state.pending.required.length) {
      if (state.stopBy === computer) delete state.stopBy;
      return applyAction(state.pending.action, () => engine.resolveChallenge(state, computer));
    }
  }

  function stepHistory(from, to) {
    if (!prefs.showUndo || !from.length) return;
    GameVictory(false);
    update(() => {
      to.push(state);
      state = from.pop();
      engine.setKingsOnly(state, activeRules.kingsOnly);
      applyStopPreference();
    }, { mode: from === history ? 'undo' : 'redo' });
  }

  const stack = GamesChestCardStack.mount(table.querySelector('.gc-solitaire-panel__play'), {
    key, motion, canDrop, touchTarget: 'card',
    onSelect(next, pile) {
      if (!humanCanPlay()) return;
      if (state.players[human].drawn.length && (pile.group !== 'drawn' || prefs.lockDrawn)) return;
      selected = next;
      render();
    },
    onDoubleTap(pile) {
      if (!humanCanPlay()) return false;
      const to = engine.quickFoundation(state, pile);
      if (!to) return false;
      update(() => applyAction({ type: 'move', from: pile, to }), { record: true });
      return true;
    },
    onMove(from, to, positions) {
      if (!humanCanPlay() || to.count) return false;
      const ids = pileCards(from).slice(-(from.count ?? 1));
      const origins = positions && new Map(ids.map((id, i) => [id, positions[i]]));
      if (from.count > 1) {
        const plan = engine.rowTransfer(state, from, to);
        if (!plan.length) return false;
        update(() => {
          for (const step of plan) applyAction(step);
          return 'played';
        }, { record: true, origins });
      } else if (canDiscard(from, to)) {
        update(() => applyAction({ type: 'end' }), { record: true, origins });
      } else if (engine.canMove(state, from, to)) {
        update(() => applyAction({ type: 'move', from, to }), { record: true, origins });
      } else return false;
      return true;
    }
  });

  function cardNode(card, name, pile) {
    const pending = state.turn === computer ? state.pending?.action : null;
    const attempt = pending?.type === 'end' && state.players[computer].drawn.length
      ? { type: 'move', from: ref('drawn', computer), to: ref('waste', computer) } : pending;
    const preview = pile && attempt?.type === 'move' && key(pile) === key(attempt.to);
    const source = pile && attempt?.type === 'move' && key(pile) === key(attempt.from);
    if (preview) card = pileCards(attempt.from).at(-1);
    if (source) {
      card = pile.group === 'reserve' ? engine.visibleReserve(state, pile.index).at(-2) : undefined;
    }
    const control = pile ? button('', null, key(pile)) : undefined;
    const node = boardView.card(card, control);
    if (card !== undefined) node.dataset.motionId = card;
    node.classList.toggle('stop-preview', Boolean(preview));
    node.classList.toggle('stop-preview-source', Boolean(source));
    if (pile) {
      node.setAttribute('aria-label', name + ' · ' + (card === undefined ? label(6) : face(card)));
      const own = pile.index === human && ['reserve', 'drawn'].includes(pile.group);
      stack.bind(node, {
        ref: pile, selected, value: card, count: pile.count ?? 1, showTargets: prefs.showTargets,
        legal: !!selected && canDrop(selected, pile),
        movable: humanCanPlay() && card !== undefined && (own || pile.group === 'rows')
          && (!state.players[human].drawn.length || pile.group === 'drawn')
      });
      node.disabled = !humanCanPlay();
    }
    return node;
  }

  function board() {
    const pending = state.turn === computer ? state.pending?.action : null;
    const incomingRow = pending?.type === 'move' && pending.to.group === 'rows' ? pending.to.index : -1;
    const movable = state.rows.map((_, i) => humanCanPlay() && !state.players[human].drawn.length
      ? engine.sequenceLength(state, i) : 1);
    boardView.tableau(get('tableau'), { rows: state.rows, goals: state.goals, incomingRow }, (card, target, covered) => {
      if (covered && (target.count < 2 || target.count > movable[target.index])) return cardNode(card);
      const name = label(target.group === 'rows' ? 4 : 5) + ' ' + (target.index + 1);
      return cardNode(card, covered ? name + ' · ×' + target.count : name, target);
    });
  }

  function personal(target, index, acknowledge) {
    const player = state.players[index];
    const active = state.turn === index;
    const blocked = !humanCanPlay();
    target.setAttribute('aria-current', active && !finished() && !state.pending);
    const piles = [['reserve', 1], ['stock', 2], ['waste', 3]].map(([group, text]) => {
      const count = player[group].length + (group === 'stock' ? player.drawn.length : 0);
      const caption = label(text) + (prefs.showCounts ? ' · ' + count : '');
      let node;
      let reserveFan;
      let stockBelow;
      if (group === 'stock' && !player.drawn.length) {
        const nextCard = player.stock.at(-1);
        node = button('·', () => update(() => applyAction({ type: 'draw' }), { selectDrawn: true, record: true }), 'draw' + index);
        boardView.stockFace(node, { available: nextCard !== undefined, secondary: prefs.distinguishDecks && nextCard >= 52 });
        node.disabled = !active || blocked || (nextCard === undefined && !player.waste.length);
        node.setAttribute('aria-label', label(7) + ' · ' + caption);
      } else {
        const actual = group === 'stock' ? 'drawn' : group;
        node = cardNode(player[actual].at(-1), caption, ref(actual, index));
        const previewSource = node.classList.contains('stop-preview-source');
        const visible = actual === 'reserve' ? engine.visibleReserve(state, index) : [];
        if (actual === 'drawn' || (actual === 'reserve' && previewSource && visible.length < 2)) {
          const nextCard = actual === 'drawn' ? player.stock.at(-1) : player.reserve.at(-2);
          const secondary = prefs.distinguishDecks && nextCard >= 52;
          node.classList.toggle('second-deck-back', secondary);
          if (actual === 'drawn' && !previewSource && nextCard !== undefined) {
            stockBelow = { count: player.stock.length, secondary };
          }
          if (previewSource && nextCard !== undefined) {
            node.classList.remove('empty');
            node.classList.add('stock-card', 'has-stock');
            node.setAttribute('aria-label', caption);
          }
        }
        const coveredFaces = node.classList.contains('stop-preview') ? visible : visible.slice(0, previewSource ? -2 : -1);
        if (coveredFaces.length) {
          coveredReserveCards.set(node, coveredFaces);
          if (index === human) {
            const expanded = selected?.group === 'reserve' && selected.index === human;
            node.setAttribute('aria-expanded', expanded);
            if (expanded) {
              reserveFan = document.createElement('div');
              reserveFan.id = 'reserve-fan';
              reserveFan.className = 'reserve-fan';
              reserveFan.tabIndex = 0;
              reserveFan.setAttribute('role', 'group');
              reserveFan.setAttribute('aria-label', caption);
              node.setAttribute('aria-controls', reserveFan.id);
              renderCardPilePreview(reserveFan, coveredFaces.map(boardView.cardData));
            }
          }
        }
      }
      const size = count + Number(node.classList.contains('stop-preview')) - Number(node.classList.contains('stop-preview-source'));
      return { element: node, caption: label(text), size, count: prefs.showCounts ? count : null, covered: reserveFan, stockBelow };
    });
    boardView.playerPiles(target, messages()[index], piles);
    if (index !== human) return;
    const actions = get('turn-actions');
    actions.replaceChildren();
    if (active && !finished() && acknowledge.hidden) {
      const end = button(label(8), () => update(() => applyAction({ type: 'end' }), { record: true }), 'end');
      end.disabled = blocked || (!player.drawn.length && Boolean(player.stock.length || player.waste.length));
      actions.append(end);
    }
    const review = !finished() && state.turn === computer ? state.pending?.action : null;
    if (review && reviewsComputerMove(review)) {
      const proceed = button(continueStopLabels[prefs.language] ?? continueStopLabels.en, acceptComputerMove, 'allow');
      proceed.disabled = !stopReady;
      actions.append(proceed);
    }
    actions.firstElementChild?.classList.add('primary');
  }

  function turnHint() {
    const hints = turnHints[prefs.language] ?? turnHints.en;
    const player = state.players[human];
    if (player.drawn.length) return hints[1];
    if (selected) return hints[2];
    return player.stock.length || player.waste.length ? hints[0] : hints[3];
  }

  function challenge() {
    const area = get('challenge');
    area.replaceChildren();
    if (finished()) return;
    const action = state.turn === computer ? state.pending?.action : null;
    if (state.strict && (!action || canChallengeComputerMove(action))) {
      const stop = button(stopActionLabel(), callStop, 'stop');
      stop.className = 'primary stop-call';
      stop.disabled = !stopReady || !canChallengeComputerMove(action);
      area.append(stop);
    }
  }

  function renderMoveLog() {
    const [counts, countsNote, showLog, logNote, title] = panelStrings[prefs.language] ?? panelStrings.en;
    for (const [id, text] of [['showCounts-label', counts], ['showCounts-note', countsNote],
      ['showMoveLog-label', showLog], ['showMoveLog-note', logNote], ['move-log-title', title]]) {
      get(id).textContent = text;
    }
    get('move-log').hidden = !prefs.showMoveLog;
    get('move-log').querySelector('summary').title = title;
    if (!prefs.showMoveLog) return;
    const pileName = ({ group, index }) => group === 'rows' ? label(4) + ' ' + (index + 1)
      : group === 'goals' ? label(5) + ' ' + (index + 1)
      : label({ reserve: 1, drawn: 2, waste: 3 }[group]) + ' (' + messages()[index] + ')';
    const entries = [...(state.moveLog ?? [])].reverse();
    get('move-log-empty').hidden = entries.length > 0;
    get('move-log-empty').textContent = label(6);
    get('move-log-list').replaceChildren(...entries.map(entry => {
      const item = document.createElement('li');
      const card = entry.card === undefined ? '' : face(entry.card);
      const action = entry.type === 'move' ? pileName(entry.from) + ' → ' + pileName(entry.to)
        : entry.type === 'draw' ? label(7) : card ? label(2) + ' → ' + label(3) : label(8);
      if (entry.falseStop) item.append((difficultyStrings[prefs.language] ?? difficultyStrings.en)[8] + ' · ');
      if (entry.stopBy !== undefined) {
        const heading = document.createElement('strong');
        heading.textContent = (stopStrings[prefs.language] ?? stopStrings.en)[entry.stopBy] + ' · ';
        item.append(heading);
      }
      item.append([messages()[entry.player], card, action].filter(Boolean).join(' · '));
      return item;
    }));
  }

  const winnerLabel = () => messages()[engine.resultWinner(state) === human ? 4 : 5];

  const endingLabels = () => endingStrings[prefs.language] ?? endingStrings.en;
  const settlementLabels = () => settlementStrings[prefs.language] ?? settlementStrings.en;
  const remainingCounts = () => state.players.map((player, index) =>
    messages()[index] + ' ' + engine.cardsRemaining(player)).join(' / ');

  function clashLabel() {
    const winner = engine.resultWinner(state);
    const result = winner === null ? (drawResultLabels[prefs.language] ?? drawResultLabels.en) : winnerLabel();
    const reason = state.negotiated ? settlementLabels()[5] : state.repeated
      ? endingLabels()[4] : stallLabels[prefs.language] ?? stallLabels.en;
    return reason + ' ' + result + ' · ' + remainingCounts();
  }
  const newGameLabel = () => prefs.language === 'pl' ? 'Nowa gra' : tr('New game');
  const updateNewGame = GamesChestNewGame.mount(get('new-game-controls'), {
    startId: 'new-game', optionsId: 'new-options', dialog: get('confirm-game')
  });
  const refreshToolbar = GamesChestToolbar.mount(document.querySelector('.game-toolbar'));

  function setToolbarLabel(control, text) {
    control.querySelector('[data-gc-toolbar-label]').textContent = text;
    control.setAttribute('aria-label', text);
    control.title = text;
  }

  const backupSchema = {game:'garibaldka',languages:i18n.languages,options:{},validProgress:GaribaldkaBackup.validProgress};
  for(const name of ['strict','reservePriority','falseStopPenalty','kingsOnly','showUndo','showCounts','showMoveLog','showTargets','lockDrawn','distinguishDecks'])backupSchema.options[name]=v=>typeof v==='boolean';
  backupSchema.options.stopWindow=v=>['unlimited','2000','4000','7000'].includes(v);
  backupSchema.options.difficulty=v=>difficulties.includes(v);
  backupSchema.options.animationSpeed=v=>['slow','normal','fast'].includes(v);
  function earnedThemes(){return GaribaldkaBackup.rewardIds.filter(id=>unlockedThemes.includes(id)||wins>=(rewards[id]??0));}
  const currentProgress=()=>({wins,records:{...results,...read(resultsKey)},unlockedThemes:earnedThemes()});
  let backupStatus='',backupCandidate;
  const backupCopy=()=>progressTransferStrings[prefs.language]??progressTransferStrings.en;
  function renderBackup(){const c=backupCopy();get('preferences-file-heading').textContent=c[0];get('export-preferences').textContent=c[1];get('import-preferences').textContent=c[2];get('preferences-file-scope').textContent=c[3];get('preferences-status').textContent=backupStatus;get('retry-preferences').hidden=true;}
  function backupError(code){const indexes={invalid:8,game:9,version:10,read:11,write:12,export:13};backupStatus=(preferencesTransferStrings[prefs.language]??preferencesTransferStrings.en)[indexes[code]??8];renderBackup();}
  get('export-preferences').onclick=()=>{try{const text=GamesChestBackup.stringify(prefs,currentProgress(),backupSchema);const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='garibaldka-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{backupError('export');}};
  get('import-preferences').onclick=()=>get('preferences-file').click();
  const backupDialog = get('confirm-progress');
  const openBackupConfirmation = GamesChestDialogWindow.mountConfirmation(backupDialog, {
    beforeConfirm: restoreBackup,
  });
  get('preferences-file').onchange = async () => {
    const input = get('preferences-file');
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > GamesChestBackup.maxBytes) throw Error('invalid');
      const source = await file.text().catch(() => { throw Object.assign(Error(), { code: 'read' }); });
      if (!get('settings').open || backupDialog.open) return;
      backupCandidate = GamesChestBackup.parse(source, backupSchema);
      const copy = backupCopy();
      const merged = GaribaldkaBackup.merge(currentProgress(), backupCandidate.progress);
      const losses = records => Object.values(records).filter(record => record.outcome === 'loss').length;
      get('progress-import-description').textContent = copy[6];
      get('progress-import-stats').textContent = copy[12] + ': ' + [
        copy[9] + ' ' + wins + ' / ' + merged.wins,
        copy[10] + ' ' + losses(results) + ' / ' + losses(merged.records),
        copy[11] + ' ' + earnedThemes().length + ' / ' + merged.unlockedThemes.length,
      ].join(' · ');
      get('progress-import-note').textContent = copy[14];
      get('cancel-progress').textContent = copy[7];
      get('restore-progress').textContent = copy[8];
      get('progress-import-error').hidden = true;
      openBackupConfirmation({ opener: get('import-preferences'), heading: copy[5], closeLabel: tr('Close') });
    } catch (error) {
      backupCandidate = undefined;
      backupError(error.code ?? 'invalid');
    }
  };
  function restoreBackup() {
    if (!backupCandidate) return false;
    try {
      if (backupRecoveryFailed) {
        GaribaldkaBackup.recover(localStorage);
        backupRecoveryFailed = false;
      }
      const incoming = backupCandidate.progress;
      const previouslyFree = backupCandidate.preferences.theme;
      const restored = retiredFreeThemes.includes(previouslyFree)
        ? { ...incoming, unlockedThemes: [...new Set([...incoming.unlockedThemes, previouslyFree])] }
        : incoming;
      const merged = GaribaldkaBackup.merge(currentProgress(), restored);
      const imported = GamesChestPreferences.resolveTheme(backupCandidate.preferences, prefs.theme,
        id => Object.hasOwn(themes, id), id => merged.unlockedThemes.includes(id) || !rewards[id]);
      const nextPrefs = { ...prefs, ...imported.preferences };
      GaribaldkaBackup.commit(localStorage, {
        [prefsKey]: JSON.stringify(nextPrefs),
        [winsKey]: JSON.stringify(merged.wins),
        [resultsKey]: JSON.stringify(merged.records),
        'garibaldka.unlocks.v1': JSON.stringify(merged.unlockedThemes),
      });
      Object.assign(prefs, nextPrefs);
      Object.assign(results, merged.records);
      wins = merged.wins;
      unlockedThemes = merged.unlockedThemes;
      for (const name of Object.keys(backupSchema.options)) {
        if (name === 'difficulty' || ruleKeys.includes(name)) continue;
        const control = get(name);
        if (control.type === 'checkbox') control.checked = prefs[name];
        else control.value = prefs[name];
      }
      get('language').value = prefs.language;
      get('large').checked = prefs.large;
      const messages = preferencesTransferStrings[prefs.language] ?? preferencesTransferStrings.en;
      backupStatus = [backupCopy()[4], imported.skipped && messages[imported.skipped === 'locked' ? 6 : 7]]
        .filter(Boolean).join(' ');
      return true;
    } catch {
      backupRecoveryFailed = Boolean(localStorage.getItem('garibaldka.backup-transaction.v1'));
      const error = get('progress-import-error');
      error.textContent = (preferencesTransferStrings[prefs.language] ?? preferencesTransferStrings.en)[12];
      error.hidden = false;
      error.scrollIntoView({ block: 'nearest' });
      return false;
    }
  }
  backupDialog.addEventListener('close', () => {
    backupCandidate = undefined;
    if (backupDialog.returnValue === 'confirm') render();
  });

  function renderSettings() {
    gameSettings.render(prefs.language);
    renderBackup();
    const copy = settingsDialogStrings[prefs.language] ?? settingsDialogStrings.en;
    get('settings-title').textContent = tr('Settings');
    get('settings-autosave').textContent = copy.autosave;
    const error = get('settings-save-error');
    if (error.hidden && !saved && get('settings').open) {
      get('settings').querySelector('.settings-body').scrollTop = 0;
    }
    error.hidden = saved;
    get('settings-save-error-text').textContent = copy.error;
    get('settings-save-retry').textContent = copy.retry;
    for (const timing of get('settings').querySelectorAll('[data-setting-applies]')) {
      timing.textContent = copy.now;
    }
    for (const button of get('settings').querySelectorAll('.setting-info[aria-labelledby], .setting-info[data-option-label]')) {
      const label = get(button.getAttribute('aria-labelledby'));
      button.removeAttribute('aria-labelledby');
      button.dataset.optionLabel ??= label?.id;
      button.setAttribute('aria-label', copy.about + get(button.dataset.optionLabel).textContent);
    }
  }

  const statistics = get('statistics');
  const paintProgress = GamesChestProgressOverview.mount({
    trigger: get('my-progress'),
    dialog: statistics,
    metricsList: get('statistics-metrics'),
    onOpen: scheduleComputer,
    onClose: scheduleComputer,
  });
  const statisticsReset = createStatisticsReset('garibaldka-statistics-baseline-v1', '#statistics .gc-progress-overview__body',
    () => ({ wins, ids: Object.keys({ ...results, ...read(resultsKey) }) }), renderProgressBar);

  function renderProgressBar() {
    const rewardIds = GaribaldkaBackup.rewardIds;
    const next = rewardIds.filter(locked).sort((a, b) => rewards[a] - rewards[b])[0];
    paintProgress({
      solitaire: renderStatistics,
      language: prefs.language,
      primary: { kind: 'wins', count: statisticsReset.count('wins', wins) },
      rewards: {
        unlocked: earnedThemes().length,
        total: rewardIds.length,
        next: next && { name: themeName(next), goal: rewards[next], count: wins, detail: tr('Games won') },
      },
    });
  }

  function render() {
    renderProgressBar();
    const groups = settingsGroupStrings[prefs.language] ?? settingsGroupStrings.en;
    for (const group of ['play', 'controls', 'display']) get('settings-group-' + group).textContent = groups[group];
    motion.cancel();
    const [deckLabel, deckNote] = deckBackStrings[prefs.language] ?? deckBackStrings.en;
    get('distinguishDecks-label').textContent = deckLabel;
    get('distinguishDecks-note').textContent = deckNote;
    if (prefs.lockDrawn && humanCanPlay() && state.players[human].drawn.length) {
      selected = ref('drawn', human);
    }
    const [lockLabel, lockNote] = lockDrawnStrings[prefs.language] ?? lockDrawnStrings.en;
    get('lockDrawn-label').textContent = lockLabel;
    get('lockDrawn-note').textContent = lockNote;
    const [undo, redo, historyLabel, historyNote] = historyStrings[prefs.language] ?? historyStrings.en;
    get('showUndo-label').textContent = historyLabel;
    get('showUndo-note').textContent = historyNote;
    for (const [id, text, entries] of [['undo', undo, history], ['redo', redo, future]]) {
      const control = get(id);
      setToolbarLabel(control, text);
      control.hidden = !prefs.showUndo;
      control.disabled = !prefs.showUndo || !entries.length;
    }
    const [speedLabel, speedNote, ...speedNames] = animationStrings[prefs.language] ?? animationStrings.en;
    get('animationSpeed-label').textContent = speedLabel;
    get('animationSpeed-note').textContent = speedNote;
    [...get('animationSpeed').options].forEach((option, index) => { option.textContent = speedNames[index]; });
    const [targetsLabel, targetsNote] = targetStrings[prefs.language] ?? targetStrings.en;
    get('showTargets-label').textContent = targetsLabel;
    get('showTargets-note').textContent = targetsNote;
    const levels = difficultyStrings[prefs.language] ?? difficultyStrings.en;
    get('falseStopPenalty-label').textContent = levels[6];
    get('falseStopPenalty-note').textContent = levels[7];
    const stopLabels = stopStrings[prefs.language] ?? stopStrings.en;
    get('stopWindow-label').textContent = stopLabels[2];
    const [unlimitedLabel, unlimitedNote] = unlimitedStopStrings[prefs.language] ?? unlimitedStopStrings.en;
    get('stopWindow-unlimited').textContent = unlimitedLabel;
    get('stopWindow-note').textContent = levels[11] + ' ' + unlimitedNote;
    const acknowledge = get('acknowledge-stop');
    acknowledge.hidden = !waitingForStopAcknowledgment();
    acknowledge.textContent = continueStopLabels[prefs.language] ?? continueStopLabels.en;
    const notice = get('stop-notice');
    notice.hidden = finished() || (state.stopBy === undefined && !state.falseStop);
    const stopText = state.falseStop ? levels[state.falseStop === 'penalty' ? 10 : 9] : stopLabels[state.stopBy] ?? '';
    if (notice.textContent !== stopText) notice.textContent = stopText;
    const oldFocus = document.activeElement?.dataset.focus;
    const garden = prefs.theme === 'garden' && !prefs.contrast;
    const grove = prefs.theme === 'orange-grove' && !prefs.contrast;
    document.documentElement.dataset.theme = prefs.contrast ? 'contrast' : paletteFor(prefs.theme);
    document.documentElement.dataset.gcPalette = prefs.contrast ? 'contrast' : prefs.theme === 'night-sky' ? 'navy' : prefs.theme;
    if (!prefs.contrast && GaribaldkaBackup.rewardIds.includes(prefs.theme)) {
      document.documentElement.dataset.scenicReward = prefs.theme;
    } else {
      delete document.documentElement.dataset.scenicReward;
    }
    document.documentElement.classList.toggle('garden-theme', garden);
    document.documentElement.classList.toggle('tangerine-grove-theme', grove);
    document.body.classList.toggle('large', prefs.large);
    get('contrast').textContent = prefs.language === 'pl' ? 'Kontrast' : tr('◐ Contrast').replace(/^◐\s*/u, '');
    get('contrast').setAttribute('aria-label', tr('High contrast'));
    get('contrast').setAttribute('aria-pressed', prefs.contrast);
    get('large-label').textContent = 'A+';
    get('large').setAttribute('aria-label', tr('Larger text'));
    get('language-label').textContent = tr('Language');
    get('theme-label').textContent = tr('Appearance');
    updateThemeTrigger(themeName(prefs.theme), tr('Appearance'));
    for (const [id, index] of Object.entries({'kingsOnly-label':13,'kingsOnly-note':14,
      'strict-note':15})) get(id).textContent = label(index);
    GaribaldkaHelp.render(prefs.language, get('help-content'));
    get('strict-label').textContent = stopActionLabel();
    const [priorityLabel, priorityNote] = reservePriorityStrings[prefs.language] ?? reservePriorityStrings.en;
    get('reservePriority-label').textContent = priorityLabel;
    get('reservePriority-note').textContent = priorityNote;
    const full = document.body.classList.contains('table-only');
    get('fullscreen').setAttribute('aria-pressed', full);
    get('fullscreen').setAttribute('aria-label', label(full ? 19 : 18));
    get('fullscreen-label').textContent = label(full ? 19 : 18);
    const gameName = gameNames[prefs.language] ?? gameNames.en;
    document.title = get('game-name').textContent = gameName;
    const helpLabel = prefs.language === 'pl' ? 'Jak grać?' : tr('How to play');
    setToolbarLabel(get('help-button'), helpLabel);
    setToolbarLabel(get('settings-button'), tr('Settings'));
    updateNewGame({
      label: newGameLabel(),
      optionsLabel: [newGameLabel(), groups.play].join(' · '),
      confirmStart: started && !finished()
    });
    renderHelp({ heading: helpLabel, closeLabel: tr('Close') });
    board();
    personal(get('opponent'), 1);
    personal(get('supply'), 0, acknowledge);
    if (waitingForStopAcknowledgment() && state.turn === human) {
      const correction = state.pending.required[pendingCorrectionIndex()];
      cardAt(key(correction.from))?.classList.add('stop-required-card');
    }
    challenge();
    renderMoveLog();
    const status = get('instruction');
    const settlement = engine.settlementAvailability(state);
    const proposal = get('propose-settlement');
    proposal.hidden = !settlement;
    proposal.textContent = settlementLabels()[settlement === 'computer' ? 1 : 0];
    const terms = state.negotiation;
    const refused = !finished() && terms?.refusedAt !== undefined && terms.quietTurns < terms.refusedAt + 2;
    get('settlement-notice').hidden = !refused;
    get('settlement-notice').textContent = refused ? settlementLabels()[4] : '';
    const text = state.abandoned ? endingLabels()[3] + ' · ' + remainingCounts() : state.stalled ? clashLabel() : state.winner !== null ? winnerLabel()
      : waitingForStopAcknowledgment() || refused ? ''
      : state.pending && state.turn === human ? messages()[6]
      : state.turn === computer ? messages()[stopReady && canChallengeComputerMove(state.pending?.action) ? 7 : 3]
      : turnHint();
    if (status.textContent !== text) status.textContent = text;
    get('save-note').textContent = saved ? '' : label(21);
    i18n.apply(document.body, prefs.language);
    renderSettings();
    refreshToolbar();
    if (oldFocus) {
      const nextId = oldFocus === 'draw' + human && selected?.group === 'drawn' ? key(selected) : oldFocus;
      const next = cardAt(nextId);
      const fallback = document.querySelector('#turn-actions [data-focus="allow"]:enabled, #challenge button:enabled');
      (next && !next.disabled ? next : fallback ?? get('turn-status')).focus();
    }
  }

  i18n.addLanguages(get('language'));
  if (locked(prefs.theme) || !Object.hasOwn(themes, prefs.theme)) prefs.theme = 'classic';
  const updateThemeTrigger = GamesChestThemeGallery.mountTrigger(get('theme'), { dialog: get('theme-gallery'), open: openGallery });

  for (const name of ['language','large','showUndo','showCounts','showMoveLog','animationSpeed','showTargets','lockDrawn','distinguishDecks']) {
    const node = get(name);
    const checkbox = node.type === 'checkbox';
    if (checkbox) node.checked = prefs[name];
    else node.value = prefs[name];
    node.onchange = () => {
      prefs[name] = checkbox ? node.checked : node.value;
      if (name === 'animationSpeed') scheduleComputer();
      save();
      render();
    };
  }
  get('move-log').addEventListener('keydown', event => {
    if (event.key === 'Escape' && get('move-log').open) {
      get('move-log').open = false;
      get('move-log').querySelector('summary').focus();
      event.stopPropagation();
    }
  });
  get('acknowledge-stop').onclick = () => {
    if (!waitingForStopAcknowledgment()) return;
    if (state.turn === human && state.pending) {
      const index = pendingCorrectionIndex();
      playComputerMove(state.pending.required[index], () => {
        delete state.stopBy;
        return engine.resolveChallenge(state, computer, index);
      }, computer);
    } else {
      update(() => { delete state.stopBy; });
    }
    get('turn-status').focus({ preventScroll: true });
  };
  get('undo').onclick = () => stepHistory(history, future);
  get('redo').onclick = () => stepHistory(future, history);
  function renderStatistics() {
    Object.assign(results, read(resultsKey));
    return GaribaldkaProgress.paintStats(prefs.language, statisticsReset.records(Object.entries(results)).map(([, result]) => result).sort((a, b) => a.endedAt - b.endedAt));
  }

  function startNewGame(next = prefs, repeat = false) {
    const nextWinner = engine.resultWinner(state) ?? lastWinner;
    const nextState = repeat ? structuredClone(openingState) : engine.deal({ ...next, lastWinner: nextWinner });
    const nextId = newGameId();
    const nextRules = repeat ? activeRules : rulesOf(next);
    const difficulty = repeat ? activeDifficulty : next.difficulty;
    const nextOpening = structuredClone(nextState);
    // Keep the previous hand and defaults if either write or settlement fails.
    try {
      if (backupRecoveryFailed) throw Error('Recovery required');
      const previous = localStorage.getItem(gameKey);
      const oldPrefs = localStorage.getItem(prefsKey);
      localStorage.setItem(gameKey, JSON.stringify({
        state: nextState, openingState: nextOpening, history: [], future: [], rewarded: false, lastWinner: nextWinner,
        gameId: nextId, started: false, pendingResult: null, activeDifficulty: difficulty, activeRules: nextRules
      }));
      try {
        localStorage.setItem(prefsKey, JSON.stringify(next));
        if (pendingResult && !recordResult(pendingResult)) throw Error('Result not saved');
        if (started && !finished() && !recordResult('loss', 'replaced')) throw Error('Result not saved');
      } catch (error) {
        if (previous === null) localStorage.removeItem(gameKey);
        else localStorage.setItem(gameKey, previous);
        if (oldPrefs === null) localStorage.removeItem(prefsKey);
        else localStorage.setItem(prefsKey, oldPrefs);
        throw error;
      }
    } catch {
      saved = false;
      render();
      scheduleComputer();
      return;
    }
    openingState = nextOpening;
    activeDifficulty = difficulty;
    activeRules = nextRules;
    Object.assign(prefs, next);
    started = false;
    pendingResult = null;
    gameId = nextId;
    GameVictory(false);
    history.length = 0;
    future.length = 0;
    rewarded = false;
    lastWinner = nextWinner;
    update(() => { state = nextState; }, { mode: 'deal' });
  }

  const replacementWarning = {
    pl: 'Rozpocząć nową partię? Obecna partia zostanie zaliczona jako przegrana.',
    en: 'Start a new game? The current game will count as a loss.',
    es: '¿Empezar una partida nueva? La partida actual contará como derrota.',
    de: 'Ein neues Spiel beginnen? Das laufende Spiel zählt als Niederlage.',
    'zh-Hans': '开始新游戏？当前对局将计为失败。',
    hi: 'नया खेल शुरू करें? मौजूदा खेल हार के रूप में गिना जाएगा।',
    fr: 'Commencer une nouvelle partie ? La partie en cours comptera comme une défaite.',
    ar: 'هل تريد بدء مباراة جديدة؟ ستُحتسب المباراة الحالية خسارة.',
    it: 'Iniziare una nuova partita? La partita attuale conterà come sconfitta.',
    uk: 'Почати нову партію? Поточну партію буде зараховано як поразку.'
  };
  const difficultySlider = GamesChestLevelSlider.mount(get('difficulty-field'), { id: 'difficulty' });
  const confirmation = get('confirm-game');
  const { open: showConfirmation } = GamesChestNewGameDialog.mountSolitaire(confirmation);
  const stopWindow = confirmation.querySelector('form').elements.stopWindow;
  bindSettingsInfo(confirmation);
  function showStopRules() {
    // The unlimited review mode also pauses ordinary moves without Stop!
    for (const name of ['reservePriority', 'falseStopPenalty']) {
      get(name + '-field').hidden = !get('strict').checked;
    }
  }
  get('strict').onchange = showStopRules;

  function confirmGameAction(action, opener) {
    const settlement = action === 'settle' ? engine.settlementAvailability(state) : null;
    const texts = settlementLabels();
    get('confirm-game-title').textContent = settlement ? texts[settlement === 'computer' ? 1 : 0] : newGameLabel();
    const configure = action === 'configure';
    get('difficulty-field').hidden = !configure;
    get('match-rules').hidden = !configure;
    if (configure) {
      for (const name of ruleKeys) {
        if (name !== 'stopWindow') get(name).checked = prefs[name];
      }
      stopWindow.value = prefs.stopWindow;
      showStopRules();
      const levels = difficultyStrings[prefs.language] ?? difficultyStrings.en;
      difficultySlider.set({
        label: levels[0], help: levels[1], value: prefs.difficulty,
        levels: difficulties.map((value, i) => ({ value, label: levels[i + 2] }))
      });
    }
    get('confirm-game-message').hidden = configure && (!started || finished());
    get('confirm-game-message').toggleAttribute('data-gc-dialog-warning', !settlement);
    get('confirm-game-message').textContent = settlement ? texts[2] + ' · ' + remainingCounts() : (replacementWarning[prefs.language] ?? replacementWarning.en);
    get('confirm-game-accept').textContent = settlement ? texts[3] : prefs.language === 'pl' ? 'Rozpocznij' : tr('New game');
    confirmation.dataset.action = action;
    showConfirmation({ opener, options: configure, canReplay: Boolean(openingState), initialFocus: configure ? difficultySlider.input : undefined });
    scheduleComputer();
  }

  get('propose-settlement').onclick = event => confirmGameAction('settle', event.currentTarget);
  get('new-options').onclick = event => confirmGameAction('configure', event.currentTarget);
  get('new-game').onclick = event => finished() || !started ? startNewGame() : confirmGameAction('new', event.currentTarget);
  confirmation.onclose = () => {
    const action = confirmation.dataset.action;
    delete confirmation.dataset.action;
    if (!action) return;
    if (action === 'configure' && confirmation.returnValue === 'replay' && openingState) {
      startNewGame(prefs, true);
      return;
    }
    if (confirmation.returnValue !== 'accept') {
      if (action === 'settle' && engine.settlementAvailability(state) === 'computer') {
        update(() => engine.declineSettlement(state));
      } else {
        scheduleComputer();
      }
    } else if (action === 'settle') {
      update(() => engine.proposeSettlement(state), { record: true });
      get('turn-status').focus({ preventScroll: true });
    } else {
      const next = { ...prefs };
      if (action === 'configure') {
        next.difficulty = difficultySlider.value;
        next.stopWindow = stopWindow.value;
        for (const name of ruleKeys) {
          if (name !== 'stopWindow' && !get(name + '-field').hidden) next[name] = get(name).checked;
        }
      }
      startNewGame(next);
    }
  };
  get('contrast').onclick = () => { prefs.contrast = !prefs.contrast; save(); render(); };
  const renderHelp = GamesChestHelpDialog.mount(get('help'), {
    opener: get('help-button'),
    restoreFocus: () => GamesChestToolbar.focus(get('help-button')),
  });
  const gameSettings = mountSettingsDialog(get('settings'), {
    sharedWindow: true,
    opener: get('settings-button'),
    restoreFocus: () => GamesChestToolbar.focus(get('settings-button')),
    onOpen: () => { renderSettings(); queueMicrotask(scheduleComputer); },
  });
  get('settings').addEventListener('close', () => {
    scheduleComputer();
  });
  get('settings-save-retry').onclick = () => {
    save();
    render();
  };
  bindGamePageOrientation(document.body);
  bindGamePageFullscreen(document.body, {
    button: get('fullscreen'),
    onChange(open) {
      document.body.classList.toggle('table-only', open);
      render();
    },
    lockLandscape: mode => mode !== 'fullscreen' && matchMedia('(pointer: coarse)').matches
      && Math.min(screen.width, screen.height) <= 600,
  });

  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (get('reserve-fan')) {
      event.preventDefault();
      const fanFocused = document.activeElement === get('reserve-fan');
      selected = undefined;
      stack.reset();
      render();
      if (fanFocused) cardAt('reserve' + human).focus({ preventScroll: true });
    } else if (!document.fullscreenElement && document.body.classList.contains('table-only')) {
      get('fullscreen').click();
      GamesChestToolbar.focus(get('fullscreen'));
    }
  });
  document.fonts.ready.then(refreshToolbar);

  restoreFoundationOrder();
  if (!savedGame) engine.setKingsOnly(state, activeRules.kingsOnly);
  if (savedGame) update(() => {});
  else update(applyStopPreference);

  window.GamesChestCoins?.configure({
    sky:()=>({available:!locked('starry-sky'),reward:{goal:rewards['starry-sky'],count:wins,description:winsLabels[prefs.language]}}),
    saved:()=>read('garibaldka.unlocks.v1')?.includes('starry-sky') || Number(read(winsKey))>=rewards['starry-sky'],
    grant() {
      if (locked('starry-sky')) {
        unlockedThemes = [...new Set([...unlockedThemes, ...(read('garibaldka.unlocks.v1')??[]), 'starry-sky'])];
        try { localStorage.setItem('garibaldka.unlocks.v1', JSON.stringify(unlockedThemes)); } catch {}
      }
    },
    use:()=>applyTheme('starry-sky')
  });
})();
