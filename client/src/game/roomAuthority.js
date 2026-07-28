import { draftOffer, shopOffer, upgradeOffer, instantiateCard, levelUp, resetToFullHp, synergyMultiplier } from './cards.js';
import { supabase } from '../lib/supabaseClient.js';

const DRAFT_TIME = 20000;
const SHOP_TIME = 20000;
const LINEUP_TIME = 20000;
const ATTACK_TIME = 30000;
const ROUND_GAP = 3000;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
const MAX_DECK = 6;
const LIFE_START = 100;
const LOSS_BASE = 10;
const LOSS_STEP = 5;

export class Player {
  constructor(id, name) {
    this.id = id;
    this.name = name;
    this.alive = true;
    this.life = LIFE_START;
    this.lossCount = 0;
    this.deck = [];
    this.lineup = [null, null, null];
    this.pendingResolve = null;
  }

  publicView() {
    return {
      id: this.id,
      name: this.name,
      alive: this.alive,
      life: this.life,
      deck: this.deck.map((c) => ({
        instanceId: c.instanceId,
        name: c.name,
        class: c.class,
        image: c.image,
        level: c.level,
        hp: c.hp,
        maxHp: c.maxHp,
      })),
      lineup: this.lineup.map((c) =>
        c ? { instanceId: c.instanceId, name: c.name, class: c.class, image: c.image, hp: c.hp, maxHp: c.maxHp } : null
      ),
    };
  }

  frontCard() {
    return this.lineup.find((c) => c && c.hp > 0) || null;
  }
}

export class Room {
  constructor(code, hostId, channel) {
    this.code = code;
    this.hostId = hostId;
    this.channel = channel;
    this.players = new Map();
    this.phase = 'lobby';
    this.round = 0;
    this.started = false;
  }

  alivePlayers() {
    return [...this.players.values()].filter((p) => p.alive);
  }

  toRoomUpdate() {
    return {
      type: 'room_update',
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      round: this.round,
      players: [...this.players.values()].map((p) => p.publicView()),
    };
  }
}

// ---------- transport: Supabase Realtime broadcast on the room channel ----------
// One channel per room (`room:<code>`) carries every message. Targeted "send" uses a
// per-player event name so only that player's client reacts to it; "broadcast" uses a
// shared event name everyone listens to.

function send(room, player, msg) {
  room.channel.send({ type: 'broadcast', event: `p:${player.id}`, payload: msg });
}

function broadcast(room, msg) {
  room.channel.send({ type: 'broadcast', event: 'room', payload: msg });
}

function broadcastRoomUpdate(room) {
  broadcast(room, room.toRoomUpdate());
}

export function attachAuthorityListeners(channel, room) {
  channel.on('broadcast', { event: 'action' }, ({ payload }) => {
    const player = room.players.get(payload.playerId);
    if (player) handleMessage(room, player, payload.msg);
  });
  channel.on('presence', { event: 'leave' }, ({ key }) => {
    const player = room.players.get(key);
    if (player) playerDisconnected(room, player);
  });
}

export { broadcastRoomUpdate };

export function addJoinedPlayer(room, id, name) {
  if (room.players.has(id)) return;
  room.players.set(id, new Player(id, name));
  broadcastRoomUpdate(room);
}

// ---------- draft / upgrade / shop ----------

function waitForChoice(player, timeoutMs, onTimeout) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      player.pendingResolve = null;
      resolve(onTimeout());
    }, timeoutMs);
    player.pendingResolve = (payload) => {
      clearTimeout(timer);
      player.pendingResolve = null;
      resolve(payload);
    };
  });
}

async function runDraftForPlayer(room, player, isBonus) {
  const offer = draftOffer(isBonus, room.round);
  const deadline = Date.now() + DRAFT_TIME;
  send(room, player, { type: 'draft_offer', mode: 'new', cards: offer, deadline, isBonus });

  const chosenId = await waitForChoice(player, DRAFT_TIME, () => offer[0].id);
  const chosen = offer.find((c) => c.id === chosenId) || offer[0];
  player.deck.push(instantiateCard(chosen));
  send(room, player, { type: 'pick_confirmed', card: chosen, mode: 'new' });
}

async function runUpgradeForPlayer(room, player) {
  const offer = upgradeOffer(player.deck);
  const deadline = Date.now() + DRAFT_TIME;
  send(room, player, {
    type: 'draft_offer',
    mode: 'upgrade',
    deadline,
    isBonus: false,
    cards: offer.map((c) => ({
      id: c.instanceId,
      name: c.name,
      class: c.class,
      image: c.image,
      level: c.level,
      hp: c.maxHp,
    })),
  });

  const chosenId = await waitForChoice(player, DRAFT_TIME, () => offer[0].instanceId);
  const target = player.deck.find((c) => c.instanceId === chosenId) || offer[0];
  levelUp(target);
  send(room, player, { type: 'pick_confirmed', card: { name: target.name, level: target.level }, mode: 'upgrade' });
}

async function resolvePickPhase(room, player, isShop, isBonus) {
  if (isShop) return runShopForPlayer(room, player);
  if (player.deck.length < MAX_DECK) return runDraftForPlayer(room, player, isBonus);
  return runUpgradeForPlayer(room, player);
}

function defaultLineupIds(player) {
  const prev = player.lineup.filter(Boolean).map((c) => c.instanceId);
  if (prev.length === 3 && prev.every((id) => player.deck.some((c) => c.instanceId === id))) return prev;
  return player.deck.slice(0, 3).map((c) => c.instanceId);
}

async function resolveLineup(room, player) {
  if (player.deck.length <= 3) {
    player.lineup = [player.deck[0] || null, player.deck[1] || null, player.deck[2] || null];
    return;
  }

  const deadline = Date.now() + LINEUP_TIME;
  send(room, player, {
    type: 'lineup_offer',
    deck: player.deck.map((c) => ({
      instanceId: c.instanceId,
      name: c.name,
      class: c.class,
      image: c.image,
      level: c.level,
      hp: c.hp,
      maxHp: c.maxHp,
    })),
    currentLineup: defaultLineupIds(player),
    deadline,
  });

  const chosenIds = await waitForChoice(player, LINEUP_TIME, () => defaultLineupIds(player));
  const ids = Array.isArray(chosenIds) && chosenIds.length === 3 ? chosenIds : defaultLineupIds(player);
  const picked = ids.map((id) => player.deck.find((c) => c.instanceId === id)).filter(Boolean);
  while (picked.length < 3) picked.push(null);
  player.lineup = picked;
  send(room, player, { type: 'lineup_confirmed', lineup: player.lineup.filter(Boolean).map((c) => c.instanceId) });
}

async function runShopForPlayer(room, player) {
  const offer = shopOffer();
  const deadline = Date.now() + SHOP_TIME;
  const sellable = player.deck.map((c) => ({ instanceId: c.instanceId, name: c.name, level: c.level, hp: c.hp, maxHp: c.maxHp }));

  send(room, player, { type: 'shop_offer', card: offer, sellable, deadline });

  const choice = await waitForChoice(player, SHOP_TIME, () => ({ action: 'skip' }));
  if (choice.action === 'buy' && choice.instanceId) {
    const idx = player.deck.findIndex((c) => c.instanceId === choice.instanceId);
    if (idx !== -1) {
      const fresh = instantiateCard(offer);
      const oldId = player.deck[idx].instanceId;
      player.deck[idx] = fresh;
      player.lineup = player.lineup.map((c) => (c && c.instanceId === oldId ? fresh : c));
    }
    send(room, player, { type: 'shop_result', bought: true, card: offer });
  } else {
    send(room, player, { type: 'shop_result', bought: false });
  }
}

// ---------- combat ----------

function promptAttack(room, duel, side) {
  const attackerEntry = duel.sides[side];
  const defenderEntry = duel.sides[side === 'A' ? 'B' : 'A'];
  const player = attackerEntry.player;
  const card = attackerEntry.card;
  const deadline = Date.now() + ATTACK_TIME;

  send(room, player, { type: 'your_turn', attacks: card.attacks, deadline, cardName: card.name });
  // Sent privately to the defender only — a room-wide broadcast would also reach
  // players in other concurrent duels and stomp on their own pending turn state.
  send(room, defenderEntry.player, {
    type: 'opponent_turn',
    attackerId: player.id,
    attackerName: player.name,
    deadline,
  });

  return waitForChoice(player, ATTACK_TIME, () => card.attacks[Math.floor(Math.random() * card.attacks.length)].id).then(
    (attackId) => card.attacks.find((a) => a.id === attackId) || card.attacks[0]
  );
}

function nextAliveCard(player) {
  return player.lineup.find((c) => c && c.hp > 0) || null;
}

function applyStatusTicks(card) {
  let totalDmg = 0;
  const applied = [];
  card.statusEffects = (card.statusEffects || []).filter((eff) => {
    totalDmg += eff.dmgPerTurn;
    applied.push(eff.type);
    eff.remaining -= 1;
    return eff.remaining > 0;
  });
  if (totalDmg > 0) {
    card.hp = Math.max(0, card.hp - totalDmg);
  }
  return { totalDmg, applied };
}

function applyEffect(attack, attackerEntry, defenderEntry, dmgDealt) {
  const eff = attack.effect;
  if (!eff) return null;

  if (eff.type === 'bleed') {
    defenderEntry.card.statusEffects = defenderEntry.card.statusEffects || [];
    const existing = defenderEntry.card.statusEffects.find((e) => e.type === 'bleed');
    if (existing) {
      existing.dmgPerTurn = eff.dmgPerTurn;
      existing.remaining = eff.turns;
    } else {
      defenderEntry.card.statusEffects.push({ type: 'bleed', dmgPerTurn: eff.dmgPerTurn, remaining: eff.turns });
    }
    return { type: 'bleed', dmgPerTurn: eff.dmgPerTurn, turns: eff.turns };
  }

  if (eff.type === 'poison') {
    defenderEntry.card.statusEffects = defenderEntry.card.statusEffects || [];
    defenderEntry.card.statusEffects.push({ type: 'poison', dmgPerTurn: eff.dmgPerTurn, remaining: eff.turns });
    return { type: 'poison', dmgPerTurn: eff.dmgPerTurn, turns: eff.turns };
  }

  if (eff.type === 'lifesteal') {
    const heal = Math.round(dmgDealt * eff.percent);
    attackerEntry.card.hp = Math.min(attackerEntry.card.maxHp, attackerEntry.card.hp + heal);
    return { type: 'lifesteal', heal };
  }

  if (eff.type === 'revive') {
    attackerEntry.card.hp = Math.max(1, attackerEntry.card.hp - eff.hpCost);
    const deadTeammate = attackerEntry.player.lineup.find((c) => c && c !== attackerEntry.card && c.hp <= 0);
    if (deadTeammate) {
      deadTeammate.hp = Math.round(deadTeammate.maxHp * eff.reviveHpPercent);
      return { type: 'revive', cost: eff.hpCost, revivedName: deadTeammate.name, revivedHp: deadTeammate.hp };
    }
    return { type: 'revive', cost: eff.hpCost, revivedName: null };
  }

  return null;
}

async function runDuelLoop(room, duel) {
  while (!duel.finished) {
    const order = Math.random() < 0.5 ? ['A', 'B'] : ['B', 'A'];
    for (const side of order) {
      if (duel.finished) break;
      const opp = side === 'A' ? 'B' : 'A';
      const attacker = duel.sides[side];
      const defender = duel.sides[opp];
      if (attacker.card.hp <= 0 || defender.card.hp <= 0) continue;

      const tick = applyStatusTicks(attacker.card);
      if (tick.totalDmg > 0) {
        broadcast(room, {
          type: 'status_tick',
          playerId: attacker.player.id,
          cardName: attacker.card.name,
          effects: tick.applied,
          dmg: tick.totalDmg,
          hp: attacker.card.hp,
          maxHp: attacker.card.maxHp,
        });
        if (attacker.card.hp <= 0) {
          broadcast(room, { type: 'card_defeated', playerId: attacker.player.id, cardName: attacker.card.name });
          const nextSelf = nextAliveCard(attacker.player);
          if (!nextSelf) {
            finishDuel(room, duel, defender.player, attacker.player);
            return;
          }
          attacker.card = nextSelf;
          broadcast(room, {
            type: 'card_enters',
            playerId: attacker.player.id,
            cardName: nextSelf.name,
            class: nextSelf.class,
            image: nextSelf.image,
            hp: nextSelf.hp,
            maxHp: nextSelf.maxHp,
          });
          continue;
        }
      }

      const attack = await promptAttack(room, duel, side);
      const mult = synergyMultiplier(attacker.player.lineup, attacker.card.class);
      const dmg = Math.round(attack.dmg * mult);
      defender.card.hp = Math.max(0, defender.card.hp - dmg);
      const effectResult = applyEffect(attack, attacker, defender, dmg);

      broadcast(room, {
        type: 'turn_result',
        attackerId: attacker.player.id,
        attackerCard: attacker.card.name,
        attackerClass: attacker.card.class,
        attackerImage: attacker.card.image,
        attackerHp: attacker.card.hp,
        attackerMaxHp: attacker.card.maxHp,
        defenderId: defender.player.id,
        defenderCard: defender.card.name,
        defenderClass: defender.card.class,
        defenderImage: defender.card.image,
        attackName: attack.name,
        dmg,
        defenderHp: defender.card.hp,
        defenderMaxHp: defender.card.maxHp,
        effect: effectResult,
      });

      if (defender.card.hp <= 0) {
        broadcast(room, { type: 'card_defeated', playerId: defender.player.id, cardName: defender.card.name });
        const next = nextAliveCard(defender.player);
        if (!next) {
          finishDuel(room, duel, attacker.player, defender.player);
          return;
        }
        defender.card = next;
        broadcast(room, {
          type: 'card_enters',
          playerId: defender.player.id,
          cardName: next.name,
          class: next.class,
          image: next.image,
          hp: next.hp,
          maxHp: next.maxHp,
        });
      }
    }
  }
}

function finishDuel(room, duel, winner, loser) {
  duel.finished = true;
  loser.lossCount += 1;
  const lifeLoss = LOSS_BASE + LOSS_STEP * (loser.lossCount - 1);
  loser.life = Math.max(0, loser.life - lifeLoss);
  if (loser.life <= 0) loser.alive = false;
  broadcast(room, {
    type: 'duel_end',
    winnerId: winner.id,
    winnerName: winner.name,
    loserId: loser.id,
    loserName: loser.name,
    lifeLoss,
    loserLife: loser.life,
  });
}

function createDuel(pA, pB) {
  return {
    finished: false,
    sides: {
      A: { player: pA, card: pA.frontCard() },
      B: { player: pB, card: pB.frontCard() },
    },
  };
}

async function runCombatRound(room) {
  const alive = room.alivePlayers();
  const shuffled = [...alive].sort(() => Math.random() - 0.5);
  const duels = [];
  for (let i = 0; i < shuffled.length - 1; i += 2) {
    duels.push(createDuel(shuffled[i], shuffled[i + 1]));
  }
  if (shuffled.length % 2 === 1) {
    const bye = shuffled[shuffled.length - 1];
    broadcast(room, { type: 'bye', playerId: bye.id, playerName: bye.name });
  }
  broadcast(room, {
    type: 'duels_start',
    duels: duels.map((d) => ({
      aId: d.sides.A.player.id,
      aName: d.sides.A.player.name,
      bId: d.sides.B.player.id,
      bName: d.sides.B.player.name,
    })),
  });
  await Promise.all(duels.map((d) => runDuelLoop(room, d)));
}

// ---------- round loop ----------

function checkVictory(room) {
  const alive = room.alivePlayers();
  if (alive.length <= 1) {
    room.phase = 'gameover';
    broadcast(room, { type: 'game_over', winnerName: alive[0] ? alive[0].name : null });
    broadcastRoomUpdate(room);
    return true;
  }
  return false;
}

export async function beginRound(room) {
  if (checkVictory(room)) return;

  room.round += 1;
  const isShop = room.round % 5 === 0;
  const isBonus = !isShop && room.round % 2 === 0;
  room.phase = isShop ? 'shop' : 'draft';
  broadcastRoomUpdate(room);

  const alive = room.alivePlayers();
  const beforeIds = new Set(alive.map((p) => p.id));

  await Promise.all(alive.map((p) => resolvePickPhase(room, p, isShop, isBonus)));

  room.phase = 'lineup';
  broadcastRoomUpdate(room);
  await Promise.all(alive.map((p) => resolveLineup(room, p)));
  for (const p of alive) {
    p.lineup.forEach((c) => {
      if (c) resetToFullHp(c);
    });
  }

  room.phase = 'combat';
  broadcastRoomUpdate(room);
  await runCombatRound(room);

  const eliminated = [...beforeIds]
    .map((id) => room.players.get(id))
    .filter((p) => p && !p.alive)
    .map((p) => p.name);
  broadcast(room, { type: 'round_end', round: room.round, eliminated });
  broadcastRoomUpdate(room);

  if (checkVictory(room)) return;

  setTimeout(() => beginRound(room), ROUND_GAP);
}

export function startGame(room) {
  if (room.started) return false;
  if (room.players.size < MIN_PLAYERS || room.players.size > MAX_PLAYERS) return false;
  room.started = true;
  supabase.rpc('mark_room_started', { p_code: room.code });
  broadcastRoomUpdate(room);
  beginRound(room);
  return true;
}

export function handleMessage(room, player, msg) {
  switch (msg.type) {
    case 'start_game': {
      if (player.id !== room.hostId) {
        send(room, player, { type: 'error', message: 'Só o host pode iniciar.' });
        return;
      }
      if (room.players.size < MIN_PLAYERS) {
        send(room, player, { type: 'error', message: `Mínimo ${MIN_PLAYERS} jogadores.` });
        return;
      }
      if (room.players.size > MAX_PLAYERS) {
        send(room, player, { type: 'error', message: `Máximo ${MAX_PLAYERS} jogadores.` });
        return;
      }
      startGame(room);
      break;
    }
    case 'pick': {
      if (player.pendingResolve) player.pendingResolve(msg.cardId);
      break;
    }
    case 'lineup_choice': {
      if (player.pendingResolve) player.pendingResolve(msg.instanceIds);
      break;
    }
    case 'shop_choice': {
      if (player.pendingResolve) player.pendingResolve(msg);
      break;
    }
    case 'attack': {
      if (player.pendingResolve) player.pendingResolve(msg.attackId);
      break;
    }
    default:
      send(room, player, { type: 'error', message: `Tipo desconhecido: ${msg.type}` });
  }
}

export function playerDisconnected(room, player) {
  if (room.phase === 'lobby') {
    room.players.delete(player.id);
    if (room.hostId === player.id && room.players.size > 0) {
      room.hostId = [...room.players.keys()][0];
    }
    broadcastRoomUpdate(room);
  } else {
    player.alive = false;
    player.life = 0;
    if (player.pendingResolve) player.pendingResolve(null);
    broadcastRoomUpdate(room);
  }
}
