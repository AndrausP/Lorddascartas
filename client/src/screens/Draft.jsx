import { useState } from 'react';
import CardView from '../components/CardView';
import Countdown from '../components/Countdown';

export default function Draft({ gs }) {
  const { draft, send, room } = gs;
  const [picked, setPicked] = useState(null);
  const isUpgrade = draft.mode === 'upgrade';

  const pick = (card) => {
    if (picked) return;
    setPicked(card.id);
    send({ type: 'pick', cardId: card.id });
  };

  return (
    <div className="screen draft">
      <h2>Rodada {room.round} — {isUpgrade ? 'Upar uma carta' : 'Escolha uma carta'}</h2>
      <p className="hint">
        {isUpgrade
          ? 'Seu deck já tem 6 cartas. Escolha uma pra deixar mais forte (mais HP e dano).'
          : 'Essa carta entra no seu deck (máximo 6). Você escolhe quem vai pra batalha na organização do time.'}
      </p>
      {draft.isBonus && <p className="bonus-banner">Carta bônus disponível nesta rodada!</p>}
      <p>Tempo: <Countdown deadline={draft.deadline} /></p>

      <div className="card-grid">
        {draft.cards.map((card) => (
          <CardView key={card.id} card={card} onClick={() => pick(card)} selected={picked === card.id} disabled={!!picked} />
        ))}
      </div>

      {picked && <p className="hint">Escolha enviada. Aguardando outros jogadores...</p>}
    </div>
  );
}
