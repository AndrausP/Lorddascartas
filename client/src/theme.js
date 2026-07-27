export const CLASS_LABEL = {
  malignos: 'Malignos',
  floresta: 'Da Floresta',
  interdimensional: 'Interdimensional',
  magico: 'Mágicos',
};

export const CLASS_COLOR = {
  malignos: '#ef4444',
  interdimensional: '#a78bfa',
  magico: '#f5c451',
  floresta: '#4ade80',
};

export function dominantClass(team) {
  const counts = {};
  (team || []).forEach((c) => {
    if (!c) return;
    counts[c.class] = (counts[c.class] || 0) + 1;
  });
  let best = null;
  let bestCount = 0;
  for (const [cls, count] of Object.entries(counts)) {
    if (count > bestCount) {
      best = cls;
      bestCount = count;
    }
  }
  return best;
}
