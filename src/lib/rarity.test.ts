import { describe, expect, it } from 'vitest';
import { awardTieredUnits, formatPoints, rarityForOptionCount, rarityMultiplier, scoreWithTier } from './rarity';

describe('estimated rarity scoring', () => {
  it('maps verified question option counts to the five documented tiers', () => {
    expect([rarityForOptionCount(30), rarityForOptionCount(12), rarityForOptionCount(5), rarityForOptionCount(2)])
      .toEqual(['common', 'uncommon', 'rare', 'deep-cut']);
    expect(rarityMultiplier).toMatchObject({ common: 1, uncommon: 1.25, rare: 1.5, 'deep-cut': 2, special: 3 });
  });

  it('adds one nonstacking multiplier per scored unit and formats quarter points clearly', () => {
    const award = awardTieredUnits(['uncommon', 'uncommon', 'special']);
    expect(award).toMatchObject({ base: 3, bonus: 2.5, total: 5.5 });
    expect(scoreWithTier(5, 'special')).toMatchObject({ base: 5, bonus: 10, total: 15 });
    expect(scoreWithTier(2, 'special', false)).toMatchObject({ base: 2, bonus: 0, total: 2, tiers: [] });
    expect(formatPoints(1.25)).toBe('1.25');
  });
});
