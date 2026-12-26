export const rarityTiers = ['common', 'uncommon', 'rare', 'deep-cut', 'special'] as const;
export type RarityTier = (typeof rarityTiers)[number];

export const rarityMultiplier: Record<RarityTier, number> = {
  common: 1,
  uncommon: 1.25,
  rare: 1.5,
  'deep-cut': 2,
  special: 3,
};

export type TieredAward = { base: number; bonus: number; total: number; tiers: RarityTier[] };

export function rarityForOptionCount(optionCount: number): Exclude<RarityTier, 'special'> {
  if (optionCount >= 20) return 'common';
  if (optionCount >= 10) return 'uncommon';
  if (optionCount >= 5) return 'rare';
  return 'deep-cut';
}

export function awardTieredUnits(tiers: RarityTier[]): TieredAward {
  const bonus = tiers.reduce((sum, tier) => sum + rarityMultiplier[tier] - 1, 0);
  return { base: tiers.length, bonus, total: tiers.length + bonus, tiers };
}

export function scoreWithTier(base: number, tier: RarityTier, allowBonus = true): TieredAward {
  if (!allowBonus || base <= 0) return { base, bonus: 0, total: base, tiers: [] };
  const awardedTier = tier;
  const score = base * rarityMultiplier[awardedTier];
  return { base, bonus: score - base, total: score, tiers: base > 0 ? [awardedTier] : [] };
}

export function strongestTier(tiers: RarityTier[]): RarityTier {
  return tiers.reduce<RarityTier>((strongest, tier) => rarityMultiplier[tier] > rarityMultiplier[strongest] ? tier : strongest, 'common');
}

export function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function tierNames(tiers: RarityTier[] | undefined): string {
  if (!tiers?.length) return 'No bonus tier';
  const labels = new Set(tiers.map((tier) => tier === 'deep-cut' ? 'Deep Cut' : tier[0].toUpperCase() + tier.slice(1)));
  return [...labels].join(' + ');
}

export function tierClass(tiers: RarityTier[] | undefined): string {
  return tiers?.length ? `tier-${strongestTier(tiers)}` : '';
}
