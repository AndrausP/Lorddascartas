const THEMES = {
  malignos: {
    base: 'radial-gradient(ellipse 60% 40% at 50% 15%, rgba(239,68,68,0.22), transparent 65%), #0d0708',
    burst: 'radial-gradient(circle, rgba(239,68,68,0.5) 0%, rgba(127,29,29,0.22) 40%, transparent 70%)',
  },
  interdimensional: {
    base: 'radial-gradient(ellipse 60% 40% at 50% 15%, rgba(139,92,246,0.25), transparent 65%), #0a0810',
    burst: 'radial-gradient(circle, rgba(167,139,250,0.5) 0%, rgba(34,211,238,0.2) 40%, transparent 70%)',
  },
  magico: {
    base: 'radial-gradient(ellipse 60% 40% at 50% 15%, rgba(99,102,241,0.2), transparent 60%), #0a0912',
    burst: 'radial-gradient(circle, rgba(245,196,81,0.4) 0%, rgba(99,102,241,0.25) 40%, transparent 70%)',
  },
  floresta: {
    base: 'radial-gradient(ellipse 60% 40% at 50% 15%, rgba(34,197,94,0.22), transparent 65%), #070d09',
    burst: 'radial-gradient(circle, rgba(74,222,128,0.5) 0%, rgba(20,83,45,0.22) 40%, transparent 70%)',
  },
};

export default function ThemeBackground({ classId }) {
  const theme = THEMES[classId];
  if (!theme) return null;
  return (
    <div className="theme-bg" key={classId}>
      <div className="theme-bg-base" style={{ background: theme.base }} />
      <div className="theme-bg-burst" style={{ background: theme.burst }} />
    </div>
  );
}
