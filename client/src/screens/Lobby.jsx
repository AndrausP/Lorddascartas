const MIN_PLAYERS = 3;
const MAX_PLAYERS = 8;

export default function Lobby({ gs }) {
  const { room, me, send, error } = gs;
  const isHost = me?.id === room.hostId;
  const count = room.players.length;
  const canStart = isHost && count >= MIN_PLAYERS && count <= MAX_PLAYERS;

  return (
    <div className="screen lobby">
      <h2>Sala de Espera</h2>
      <div className="party-code">
        Código da party: <strong>{room.code}</strong>
        <button
          className="copy-btn"
          onClick={() => navigator.clipboard?.writeText(room.code)}
          type="button"
        >
          copiar
        </button>
      </div>
      <p>Compartilhe o código com seus amigos ({MIN_PLAYERS} a {MAX_PLAYERS} jogadores)</p>

      <ul className="player-list">
        {room.players.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span>
            <span className="tag-group">
              {p.id === room.hostId && <span className="tag">host</span>}
              {p.id === me?.id && <span className="tag">você</span>}
            </span>
          </li>
        ))}
      </ul>

      <p className="hint">{count}/{MAX_PLAYERS} jogadores (mínimo {MIN_PLAYERS} pra começar)</p>

      {isHost ? (
        <button className="primary" disabled={!canStart} onClick={() => send({ type: 'start_game' })}>
          Iniciar Partida
        </button>
      ) : (
        <p className="hint">Aguardando o host iniciar a partida...</p>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}
