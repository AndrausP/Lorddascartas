const PHASE_LABEL = {
  lobby: 'Sala de Espera',
  draft: 'Escolha de Carta',
  shop: 'Loja',
  lineup: 'Organizar Time',
  combat: 'Arena de Combate',
};

export default function Header({ room, gameOver, me }) {
  const label = gameOver ? 'Vitória' : room ? PHASE_LABEL[room.phase] : null;

  return (
    <div className="app-header">
      <div className="app-header-logo">Lord das Cartas</div>
      {label && <div className="app-header-phase">{label}</div>}
      {room && (
        <div className="app-header-meta">
          {me && (
            <span className="app-header-life">
              ♥ {me.life}
            </span>
          )}
          {room.round > 0 && <span>Rodada {room.round}</span>}
          <span className="app-header-code">{room.code}</span>
        </div>
      )}
    </div>
  );
}
