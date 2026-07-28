import { useEffect, useState } from 'react';
import CardView from '../components/CardView';
import Countdown from '../components/Countdown';

export default function Battle({ gs }) {
  const { room, log, myTurn, opponentTurn, me, send } = gs;
  const [liveState, setLiveState] = useState({}); // playerId -> {cardName, class, hp, maxHp}
  const [fx, setFx] = useState({}); // playerId -> 'attack' | 'hit' (transient animation state)

  const myPlayer = room.players.find((p) => p.id === me?.id);

  useEffect(() => {
    const init = {};
    room.players.forEach((p) => {
      const front = p.lineup.find((c) => c && c.hp > 0);
      if (front) init[p.id] = { cardName: front.name, class: front.class, image: front.image, hp: front.hp, maxHp: front.maxHp };
    });
    setLiveState(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.round]);

  useEffect(() => {
    if (log.length === 0) return;
    const last = log[log.length - 1];
    if (last.kind === 'turn_result') {
      setLiveState((s) => ({
        ...s,
        [last.attackerId]: {
          ...s[last.attackerId],
          cardName: last.attackerCard,
          class: last.attackerClass,
          image: last.attackerImage,
          hp: last.attackerHp,
          maxHp: last.attackerMaxHp,
        },
        [last.defenderId]: {
          cardName: last.defenderCard,
          class: last.defenderClass,
          image: last.defenderImage,
          hp: last.defenderHp,
          maxHp: last.defenderMaxHp,
        },
      }));
      const attackerId = last.attackerId;
      const defenderId = last.defenderId;
      setFx((f) => ({ ...f, [attackerId]: 'attack', [defenderId]: 'hit' }));
      setTimeout(() => {
        setFx((f) => {
          const next = { ...f };
          if (next[attackerId] === 'attack') delete next[attackerId];
          if (next[defenderId] === 'hit') delete next[defenderId];
          return next;
        });
      }, 500);
    }
    if (last.kind === 'status_tick') {
      setLiveState((s) => ({
        ...s,
        [last.playerId]: { ...s[last.playerId], cardName: last.cardName, hp: last.hp, maxHp: last.maxHp },
      }));
    }
    if (last.kind === 'card_enters') {
      setLiveState((s) => ({
        ...s,
        [last.playerId]: { cardName: last.cardName, class: last.class, image: last.image, hp: last.hp, maxHp: last.maxHp },
      }));
    }
  }, [log]);

  const duelsStart = [...log].reverse().find((e) => e.kind === 'duels_start');
  const myPair = duelsStart?.duels.find((d) => d.aId === me?.id || d.bId === me?.id);
  const otherPairs = duelsStart?.duels.filter((d) => d !== myPair) || [];
  const endedNames = new Set(
    log.filter((e) => e.kind === 'duel_end').flatMap((e) => [e.winnerName, e.loserName])
  );
  const byeEvent = log.find((e) => e.kind === 'bye' && e.playerId === me?.id);

  const attack = (attackId) => send({ type: 'attack', attackId });

  let mySide = null;
  let oppSide = null;
  if (myPair) {
    const amA = myPair.aId === me?.id;
    mySide = { id: me.id, name: amA ? myPair.aName : myPair.bName };
    oppSide = { id: amA ? myPair.bId : myPair.aId, name: amA ? myPair.bName : myPair.aName };
  }
  const relevantOpponentTurn = opponentTurn && oppSide && opponentTurn.attackerId === oppSide.id ? opponentTurn : null;

  const frontIndex = myPlayer ? myPlayer.lineup.findIndex((c) => c && c.hp > 0) : -1;
  const reserve = myPlayer
    ? myPlayer.lineup
        .map((c, i) => (c && i !== frontIndex ? { name: c.name, class: c.class, image: c.image, hp: c.hp, maxHp: c.maxHp, dead: c.hp <= 0 } : null))
        .filter(Boolean)
    : [];

  return (
    <div className="battle-screen">
      <div className="battle-round-label">Rodada {room.round} — Combate</div>

      <div className="side-col left">
        <div className="side-col-title">Seu Time (reserva)</div>
        {reserve.length === 0 && <div className="hint">—</div>}
        {reserve.map((c, i) => (
          <div key={i} className={`reserve-item ${c.dead ? 'dead' : 'waiting'}`}>
            {c.image && <img src={c.image} alt={c.name} />}
            <div>
              <div className="reserve-item-name">{c.name}</div>
              <div className="reserve-item-status">{c.dead ? 'eliminada' : `em espera · ${c.hp} HP`}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="duel-center">
        {myPair ? (
          <>
            <h1 className="duel-title">
              {oppSide.name} <span className="vs-sep">vs</span> {mySide.name} <span className="you-tag">(você)</span>
            </h1>
            <div className="duel-pair">
              <FighterCard name={oppSide.name} live={liveState[oppSide.id]} side="left" fx={fx[oppSide.id]} />
              <div className="duel-vs">VS</div>
              <FighterCard name={`${mySide.name} (você)`} you live={liveState[mySide.id]} side="right" fx={fx[mySide.id]} />
            </div>
          </>
        ) : byeEvent ? (
          <div className="waiting-panel">Você passou direto essa rodada. Aguardando os outros duelos...</div>
        ) : (
          <div className="waiting-panel">Aguardando pareamento da rodada...</div>
        )}

        {myTurn && (
          <div className="attack-panel">
            <div className="attack-panel-title">
              Sua vez! Escolha um ataque — <Countdown deadline={myTurn.deadline} />
            </div>
            <div className="attack-buttons">
              {myTurn.attacks.map((a) => (
                <button key={a.id} className="attack-card" onClick={() => attack(a.id)}>
                  <div className="attack-card-head">
                    <span className="attack-card-name">{a.name}</span>
                    <span className="attack-card-dmg">{a.dmg > 0 ? `${a.dmg} dmg` : 'sem dano'}</span>
                  </div>
                  {a.description && <div className="attack-card-desc">{a.description}</div>}
                  {a.effect && <div className={`attack-card-effect effect-${a.effect.type}`}>{effectTag(a.effect)}</div>}
                </button>
              ))}
            </div>
          </div>
        )}

        {relevantOpponentTurn && !myTurn && (
          <div className="waiting-panel">
            {relevantOpponentTurn.attackerName} está atacando... <Countdown deadline={relevantOpponentTurn.deadline} />
          </div>
        )}
      </div>

      <div className="side-col right">
        <div className="side-col-title">Outras Batalhas</div>
        {otherPairs.length === 0 && <div className="hint">—</div>}
        {otherPairs.map((d, i) => {
          const ended = endedNames.has(d.aName) || endedNames.has(d.bName);
          const focus = liveState[d.aId] || liveState[d.bId];
          return (
            <div key={i} className={`other-duel ${ended ? 'ended' : 'live'}`}>
              {!ended && <span className="live-dot" />}
              {d.aName} vs {d.bName}
              <br />
              <span style={{ fontSize: 10 }}>
                {ended ? 'encerrada' : focus ? `${focus.hp} / ${focus.maxHp} HP` : ''}
              </span>
            </div>
          );
        })}
      </div>

      <div className="combat-log">
        <div className="combat-log-title">Log de Batalha</div>
        <div className="combat-log-body">
          {log.slice(-10).map((e, i) => (
            <p key={i} className={`log-line ${logClass(e)}`}>
              {describeLog(e)}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

function FighterCard({ name, you, live, side, fx }) {
  const fxClass = fx === 'attack' ? `fx-attack fx-attack-${side}` : fx === 'hit' ? 'fx-hit' : '';
  return (
    <div className={`duel-pair-side ${fxClass}`}>
      <div className={`duel-pair-name ${you ? 'you' : ''}`}>{name}</div>
      {live ? (
        <CardView
          card={{ name: live.cardName, class: live.class, image: live.image, hp: live.maxHp }}
          hp={live.hp}
          maxHp={live.maxHp}
        />
      ) : (
        <div className="hint">carregando...</div>
      )}
    </div>
  );
}

function effectTag(effect) {
  if (effect.type === 'bleed') return `🩸 Sangramento: ${effect.dmgPerTurn} dano no próximo turno`;
  if (effect.type === 'poison') return `☠️ Veneno: ${effect.dmgPerTurn} dano por ${effect.turns} turnos`;
  if (effect.type === 'lifesteal') return `💚 Rouba ${Math.round(effect.percent * 100)}% do dano como vida`;
  if (effect.type === 'revive') return `✨ Sacrifica ${effect.hpCost} HP para ressuscitar um aliado caído`;
  return '';
}

function logClass(e) {
  if (e.kind === 'card_defeated') return 'defeat';
  if (e.kind === 'card_enters') return 'enter';
  if (e.kind === 'status_tick') return 'defeat';
  if (['duels_start', 'bye', 'duel_end', 'round_end'].includes(e.kind)) return 'system';
  return '';
}

function describeEffect(effect) {
  if (!effect) return '';
  if (effect.type === 'bleed') return ` [sangramento: ${effect.dmgPerTurn} dano no próximo turno]`;
  if (effect.type === 'poison') return ` [veneno: ${effect.dmgPerTurn} dano por ${effect.turns} turnos]`;
  if (effect.type === 'lifesteal') return ` [roubou ${effect.heal} de vida]`;
  if (effect.type === 'revive' && effect.revivedName) return ` [ressuscitou ${effect.revivedName} com ${effect.revivedHp} HP]`;
  if (effect.type === 'revive') return ` [sacrifício não teve aliado pra ressuscitar]`;
  return '';
}

function describeLog(e) {
  switch (e.kind) {
    case 'duels_start':
      return `Duelos: ${e.duels.map((d) => `${d.aName} vs ${d.bName}`).join(', ')}`;
    case 'bye':
      return `${e.playerName} passou direto essa rodada.`;
    case 'turn_result':
      return `${e.attackerCard} usou ${e.attackName} em ${e.defenderCard} (${e.dmg} dano, restam ${e.defenderHp} HP)${describeEffect(e.effect)}`;
    case 'status_tick':
      return `${e.cardName} sofre ${e.dmg} dano (${e.effects.join(', ')}), restam ${e.hp} HP.`;
    case 'card_defeated':
      return `${e.cardName} foi derrotado!`;
    case 'card_enters':
      return `${e.cardName} entra em campo com ${e.hp} HP.`;
    case 'duel_end':
      return `${e.winnerName} venceu o duelo contra ${e.loserName}! (${e.loserName} perde ${e.lifeLoss} de vida, restam ${e.loserLife})`;
    case 'round_end':
      return e.eliminated.length ? `Eliminados: ${e.eliminated.join(', ')}` : 'Ninguém eliminado nessa rodada.';
    default:
      return '';
  }
}
