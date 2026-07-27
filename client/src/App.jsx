import { useState } from 'react';
import { useGameSocket } from './useGameSocket';
import { dominantClass } from './theme';
import ThemeBackground from './components/ThemeBackground';
import Header from './components/Header';
import Landing from './screens/Landing';
import Lobby from './screens/Lobby';
import Draft from './screens/Draft';
import Shop from './screens/Shop';
import Lineup from './screens/Lineup';
import Battle from './screens/Battle';
import GameOver from './screens/GameOver';
import './App.css';

export default function App() {
  const gs = useGameSocket();
  const [name, setName] = useState('');

  const myPlayer = gs.room?.players.find((p) => p.id === gs.me?.id);
  const showTheme = (gs.room && ['draft', 'shop', 'lineup', 'combat'].includes(gs.room.phase)) || gs.gameOver;
  const themeClass = showTheme && myPlayer ? dominantClass(myPlayer.lineup) : null;

  return (
    <div className="app-shell">
      {themeClass && <ThemeBackground classId={themeClass} />}
      <Header room={gs.room} gameOver={gs.gameOver} me={myPlayer} />
      <div className="app-main">{renderScreen(gs, name, setName, myPlayer)}</div>
    </div>
  );
}

function renderScreen(gs, name, setName, myPlayer) {
  if (!gs.room) {
    return <Landing gs={gs} name={name} setName={setName} />;
  }

  if (gs.gameOver) {
    return <GameOver gs={gs} />;
  }

  const eliminated = myPlayer && !myPlayer.alive;

  switch (gs.room.phase) {
    case 'lobby':
      return <Lobby gs={gs} />;
    case 'draft':
      if (eliminated) return <Eliminated />;
      return gs.draft ? <Draft gs={gs} /> : <WaitingOthers round={gs.room.round} />;
    case 'shop':
      if (eliminated) return <Eliminated />;
      return gs.shop ? <Shop gs={gs} /> : <WaitingOthers round={gs.room.round} />;
    case 'lineup':
      if (eliminated) return <Eliminated />;
      return gs.lineup ? <Lineup gs={gs} /> : <WaitingOthers round={gs.room.round} />;
    case 'combat':
      return <Battle gs={gs} />;
    default:
      return <div className="screen">Carregando...</div>;
  }
}

function WaitingOthers({ round }) {
  return (
    <div className="screen">
      <h2>Rodada {round}</h2>
      <p className="hint">Aguardando outros jogadores escolherem...</p>
    </div>
  );
}

function Eliminated() {
  return (
    <div className="screen">
      <h2>Você foi eliminado</h2>
      <p className="hint">Sua vida chegou a 0. Continue acompanhando a partida no combate.</p>
    </div>
  );
}
