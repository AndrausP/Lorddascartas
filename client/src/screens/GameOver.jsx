import CardView from '../components/CardView';

export default function GameOver({ gs }) {
  const { gameOver, me, room, log } = gs;
  const winner = room?.players.find((p) => p.name === gameOver);
  const won = winner?.id === me?.id;
  const frontCard = winner?.lineup.find((c) => c && c.hp > 0) || winner?.lineup.find(Boolean);

  const totalDmg = winner ? log.filter((e) => e.kind === 'turn_result' && e.attackerId === winner.id).reduce((sum, e) => sum + e.dmg, 0) : 0;
  const cardsUsed = winner ? winner.deck.length : 0;

  return (
    <div className="screen">
      <div className="victory-eyebrow">Fim de Jogo</div>
      <h1>{gameOver ? `${gameOver} venceu!` : 'Sem sobreviventes'}</h1>
      {frontCard && (
        <p className="hint">
          Sobreviveu {room.round} rodadas com {winner.life} de vida, liderado por {frontCard.name}
        </p>
      )}

      {frontCard && (
        <div style={{ width: 220 }}>
          <CardView card={frontCard} hp={frontCard.hp} maxHp={frontCard.maxHp} />
        </div>
      )}

      {winner && (
        <div className="victory-stats">
          <div>
            Dano total
            <strong>{totalDmg}</strong>
          </div>
          <div>
            Rodadas
            <strong>{room.round}</strong>
          </div>
          <div>
            Cartas usadas
            <strong>{cardsUsed}</strong>
          </div>
        </div>
      )}

      <button className="primary success" onClick={() => window.location.reload()}>
        {won ? 'Jogar novamente' : 'Jogar novamente'}
      </button>
    </div>
  );
}
