import { useState } from 'react';
import CardView from '../components/CardView';
import Countdown from '../components/Countdown';

export default function Lineup({ gs }) {
  const { lineup, send, room } = gs;
  const [selected, setSelected] = useState(lineup.currentLineup || []);
  const [confirmed, setConfirmed] = useState(false);

  const toggle = (instanceId) => {
    if (confirmed) return;
    setSelected((s) => {
      if (s.includes(instanceId)) return s.filter((id) => id !== instanceId);
      if (s.length >= 3) return s;
      return [...s, instanceId];
    });
  };

  const confirm = () => {
    if (selected.length !== 3 || confirmed) return;
    setConfirmed(true);
    send({ type: 'lineup_choice', instanceIds: selected });
  };

  return (
    <div className="screen lineup">
      <h2>Rodada {room.round} — Organize seu time</h2>
      <p className="hint">Escolha 3 cartas do seu deck pra ir pra batalha ({selected.length}/3).</p>
      <p>Tempo: <Countdown deadline={lineup.deadline} /></p>

      <div className="card-grid">
        {lineup.deck.map((card) => (
          <CardView
            key={card.instanceId}
            card={card}
            onClick={() => toggle(card.instanceId)}
            selected={selected.includes(card.instanceId)}
            disabled={confirmed}
          />
        ))}
      </div>

      <button className="primary" disabled={selected.length !== 3 || confirmed} onClick={confirm}>
        Confirmar time
      </button>

      {confirmed && <p className="hint">Time confirmado. Aguardando outros jogadores...</p>}
    </div>
  );
}
