import { useState } from 'react';

export default function Landing({ gs, name, setName }) {
  const [code, setCode] = useState('');
  const [mode, setMode] = useState(null); // 'create' | 'join'
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = !submitting && name.trim().length > 0 && (mode === 'create' || code.trim().length === 6);

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    if (mode === 'create') await gs.createParty(name.trim());
    else await gs.joinParty(name.trim(), code.trim());
    setSubmitting(false);
  };

  return (
    <div className="screen landing">
      <h1>Lord das Cartas</h1>
      <p className="subtitle">Batalha de cartas por turnos — 3 a 8 jogadores</p>

      <label className="field">
        Seu nome
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          placeholder="Digite seu nome"
        />
      </label>

      <div className="mode-select">
        <button className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>
          Criar Party
        </button>
        <button className={mode === 'join' ? 'active' : ''} onClick={() => setMode('join')}>
          Entrar com Código
        </button>
      </div>

      {mode === 'join' && (
        <label className="field">
          Código da party
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="EX: AB12CD"
          />
        </label>
      )}

      {mode && (
        <button className="primary" disabled={!canSubmit} onClick={submit}>
          {mode === 'create' ? 'Criar' : 'Entrar'}
        </button>
      )}

      {gs.error && <p className="error">{gs.error}</p>}
    </div>
  );
}
