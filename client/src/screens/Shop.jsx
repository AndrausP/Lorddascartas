import { useState } from 'react';
import CardView from '../components/CardView';
import Countdown from '../components/Countdown';

export default function Shop({ gs }) {
  const { shop, send, room } = gs;
  const [instanceId, setInstanceId] = useState(null);
  const [done, setDone] = useState(false);

  const buy = () => {
    if (!instanceId || done) return;
    setDone(true);
    send({ type: 'shop_choice', action: 'buy', instanceId });
  };

  const skip = () => {
    if (done) return;
    setDone(true);
    send({ type: 'shop_choice', action: 'skip' });
  };

  return (
    <div className="screen shop">
      <h2>Rodada {room.round} — Loja</h2>
      <p>Tempo: <Countdown deadline={shop.deadline} /></p>

      <div className="shop-offer">
        <p className="hint">Carta à venda:</p>
        <CardView card={shop.card} />
      </div>

      <p className="hint">Escolha uma carta do seu deck pra vender e receber a nova no lugar:</p>
      <ul className="sell-list">
        {shop.sellable.map((s) => (
          <li key={s.instanceId}>
            <label>
              <input
                type="radio"
                name="sell"
                disabled={done}
                checked={instanceId === s.instanceId}
                onChange={() => setInstanceId(s.instanceId)}
              />
              {s.name} (Nv. {s.level}) — {s.hp}/{s.maxHp} HP
            </label>
          </li>
        ))}
      </ul>

      <div className="shop-actions">
        <button className="primary" disabled={!instanceId || done} onClick={buy}>
          Vender e Comprar
        </button>
        <button disabled={done} onClick={skip}>
          Pular
        </button>
      </div>

      {done && <p className="hint">Escolha enviada. Aguardando outros jogadores...</p>}
    </div>
  );
}
