import catalog from '../data/cards.json';

export const CLASSES = catalog.classes;
export const SYNERGY = catalog.synergy;
export const ALL_CARDS = catalog.cards;
export const NORMAL_CARDS = ALL_CARDS.filter((c) => !c.isBonus);
export const BONUS_CARDS = ALL_CARDS.filter((c) => c.isBonus);

const LEVEL_HP_BONUS = 0.2;
const LEVEL_DMG_BONUS = 0.1;

export function drawRandom(pool, count) {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function computeStats(baseHp, baseAttacks, level) {
  const mult = 1 + LEVEL_HP_BONUS * (level - 1);
  const dmgMult = 1 + LEVEL_DMG_BONUS * (level - 1);
  return {
    maxHp: Math.round(baseHp * mult),
    attacks: baseAttacks.map((a) => ({ ...a, dmg: a.dmg > 0 ? Math.round(a.dmg * dmgMult) : 0 })),
  };
}

export function instantiateCard(catalogCard) {
  const level = 1;
  const { maxHp, attacks } = computeStats(catalogCard.hp, catalogCard.attacks, level);
  return {
    instanceId: `${catalogCard.id}_${Math.random().toString(36).slice(2, 9)}`,
    catalogId: catalogCard.id,
    name: catalogCard.name,
    class: catalogCard.class,
    image: catalogCard.image,
    baseHp: catalogCard.hp,
    baseAttacks: catalogCard.attacks,
    level,
    maxHp,
    hp: maxHp,
    attacks,
    statusEffects: [],
  };
}

export function levelUp(instance) {
  instance.level += 1;
  const { maxHp, attacks } = computeStats(instance.baseHp, instance.baseAttacks, instance.level);
  instance.maxHp = maxHp;
  instance.attacks = attacks;
  instance.hp = maxHp;
  return instance;
}

export function resetToFullHp(instance) {
  instance.hp = instance.maxHp;
  instance.statusEffects = [];
}

export function synergyMultiplier(team, cardClass) {
  const count = team.filter((c) => c && c.class === cardClass).length;
  if (count >= 3) return 1 + SYNERGY['3'];
  if (count >= 2) return 1 + SYNERGY['2'];
  return 1;
}

export function draftOffer(isBonus) {
  const normals = drawRandom(NORMAL_CARDS, isBonus ? 2 : 3);
  if (!isBonus) return normals;
  const bonus = drawRandom(BONUS_CARDS, 1);
  return [...normals, ...bonus].sort(() => Math.random() - 0.5);
}

export function upgradeOffer(deck) {
  return drawRandom(deck, Math.min(3, deck.length));
}

export function shopOffer() {
  return drawRandom(ALL_CARDS, 1)[0];
}
