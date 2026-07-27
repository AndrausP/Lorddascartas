import { CLASS_LABEL } from '../theme';

function Corners({ cls }) {
  if (cls === 'malignos') {
    return (
      <>
        <div className="corner-flame tl" />
        <div className="corner-flame tr" />
        <div className="corner-flame bl" />
        <div className="corner-flame br" />
      </>
    );
  }
  if (cls === 'interdimensional') {
    return (
      <>
        <div className="scanline-overlay" />
        <div className="corner-dot tl" />
        <div className="corner-dot tr" />
        <div className="corner-dot bl" />
        <div className="corner-dot br" />
      </>
    );
  }
  if (cls === 'magico') {
    return (
      <>
        <div className="corner-gem tl" />
        <div className="corner-gem tr" />
        <div className="corner-gem bl" />
        <div className="corner-gem br" />
      </>
    );
  }
  if (cls === 'floresta') {
    return (
      <>
        <div className="corner-root tl" />
        <div className="corner-root tr" />
        <div className="corner-root br" />
        <div className="corner-root bl" />
      </>
    );
  }
  return null;
}

export default function CardView({ card, hp, maxHp, onClick, selected, disabled, small }) {
  if (!card) return null;
  const currentHp = hp ?? card.hp;
  const currentMax = maxHp ?? card.hp;
  const pct = currentMax ? Math.max(0, Math.round((currentHp / currentMax) * 100)) : 100;

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      className={`card-frame ${card.class} ${selected ? 'card-frame-selected' : ''} ${small ? 'card-frame-small' : ''}`}
      onClick={onClick}
      disabled={disabled}
      type={onClick ? 'button' : undefined}
    >
      <Corners cls={card.class} />
      {card.isBonus && <div className="bonus-badge">★ Bônus</div>}
      {card.level > 1 && <div className="level-badge">Nv. {card.level}</div>}
      {card.image && <img src={card.image} alt={card.name} className="card-frame-img" />}
      <div className="card-frame-name">{card.name}</div>
      <div className={`card-frame-pill ${card.class}`}>{CLASS_LABEL[card.class] || card.class}</div>
      <div className="card-frame-hpbar">
        <div className="card-frame-hpfill" style={{ width: `${pct}%` }} />
      </div>
      <div className="card-frame-hptext">
        {currentHp} / {currentMax} HP
      </div>
    </Tag>
  );
}
