import daysData from '../../../content/collector/v2/days.json';
import countriesData from '../../../content/collector/v2/topics/countries.json';
import filmsData from '../../../content/collector/v2/topics/films.json';
import heritageData from '../../../content/collector/v2/topics/heritage.json';
import natureData from '../../../content/collector/v2/topics/nature.json';
import planetsData from '../../../content/collector/v2/topics/planets.json';
import sportsData from '../../../content/collector/v2/topics/sports.json';
import worldGeographyData from '../../../content/collector/v2/topics/world-geography.json';
import foodsData from '../../../content/collector/v2/topics/foods.json';
import animalsGeneralData from '../../../content/collector/v2/topics/animals-general.json';
import everydayObjectsData from '../../../content/collector/v2/topics/everyday-objects.json';
import sportsGeneralData from '../../../content/collector/v2/topics/sports-general.json';
import type { Answer, CollectorScoreBreakdown, Day, Round, Topic } from '../../types';
import { rarityMultiplier, type RarityTier } from '../../lib/rarity';

export const days = daysData as Day[];
const manualFoods = foodsData as unknown as Topic;
const expandedFoods: Topic = { ...manualFoods, answers: [...manualFoods.answers] };
export const topics = [countriesData, filmsData, heritageData, natureData, planetsData, sportsData, worldGeographyData, expandedFoods, animalsGeneralData, everydayObjectsData, sportsGeneralData] as unknown as Topic[];
export const topicById = new Map(topics.map((topic) => [topic.id, topic]));

let foodBankPromise: Promise<void> | undefined;
let foodBankLoaded = false;
export function isTopicDataLoaded(topicId: string): boolean { return topicId !== 'foods' || foodBankLoaded; }
export function ensureTopicDataLoaded(topicId: string): Promise<void> {
  if (topicId !== 'foods' || foodBankPromise) return foodBankPromise ?? Promise.resolve();
  foodBankPromise = import('../../../content/collector/v2/foods-fndds-open.json').then((module) => {
    const known = new Set(expandedFoods.answers.map((answer) => answer.id));
    const generated = (module.default as { answers: Answer[] }).answers.filter((answer) => !known.has(answer.id));
    // `berries` is curated as a distinct, general food answer in the manual
    // bank. Remove legacy USDA survey aliases that collide across berry types.
    for (const answer of generated) answer.aliases = answer.aliases.filter((alias) => normalizeAnswer(alias) !== 'berries');
    expandedFoods.answers.push(...generated);
    foodBankLoaded = true;
    topicIndexCache.delete(expandedFoods);
    for (const key of [...roundIndexCache.keys()]) if (key.startsWith('foods:')) roundIndexCache.delete(key);
  });
  return foodBankPromise;
}

export function normalizeAnswer(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/&/g, ' and ').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const differences: number[] = [];
    for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) differences.push(index);
    if (differences.length <= 1) return true;
    return differences.length === 2 && differences[1] === differences[0] + 1 && a[differences[0]] === b[differences[1]] && a[differences[1]] === b[differences[0]];
  }
  const shorter = a.length < b.length ? a : b;
  const longer = a.length < b.length ? b : a;
  let i = 0; let j = 0; let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) { i += 1; j += 1; }
    else if (skipped) return false;
    else { skipped = true; j += 1; }
  }
  return true;
}

function answerNames(answer: Answer): string[] { return [answer.canonical, ...(answer.aliases ?? [])]; }

type TopicAnswerIndex = { exact: Map<string, Answer[]>; deletionKeys: Map<string, Answer[]> };
const topicIndexCache = new WeakMap<Topic, TopicAnswerIndex>();
const roundIndexCache = new Map<string, Map<string, Answer[]>>();

function deletionSignatures(value: string): string[] {
  const signatures = [value];
  for (let index = 0; index < value.length; index += 1) signatures.push(value.slice(0, index) + value.slice(index + 1));
  return signatures;
}

function topicAnswerIndex(topic: Topic): TopicAnswerIndex {
  const cached = topicIndexCache.get(topic);
  if (cached) return cached;
  const index: TopicAnswerIndex = { exact: new Map(), deletionKeys: new Map() };
  for (const answer of topic.answers) for (const name of answerNames(answer)) {
    const normalized = normalizeAnswer(name);
    if (!normalized) continue;
    const exactMatches = index.exact.get(normalized) ?? [];
    if (!exactMatches.some((match) => match.id === answer.id)) exactMatches.push(answer);
    index.exact.set(normalized, exactMatches);
    if (normalized.length < 4) continue;
    for (const signature of deletionSignatures(normalized)) {
      const matches = index.deletionKeys.get(signature) ?? [];
      if (!matches.some((match) => match.id === answer.id)) matches.push(answer);
      index.deletionKeys.set(signature, matches);
    }
  }
  topicIndexCache.set(topic, index);
  return index;
}

export function questionAnswerIndex(topic: Topic, round: Round): Map<string, Answer[]> {
  const key = `${topic.id}:${round.id}`;
  const cached = roundIndexCache.get(key);
  if (cached) return cached;
  const index = new Map(round.requiredTraitIds.map((traitId) => [traitId, topic.answers.filter((answer) => Boolean(answer.facts[traitId]))]));
  roundIndexCache.set(key, index);
  return index;
}

export function resolveAnswer(input: string, topic: Topic): Answer | undefined {
  const resolution = resolveAnswerInput(input, topic);
  return resolution.kind === 'matched' ? resolution.answer : undefined;
}

export type AnswerResolution = { kind: 'matched'; answer: Answer } | { kind: 'unknown' } | { kind: 'ambiguous' };

export function collectorEntityTier(answer: Answer): Exclude<RarityTier, 'special'> {
  return answer.editorialRarity ?? (answer.editorialDifficulty === 'deep-cut' ? 'deep-cut' : 'common');
}

export function resolveAnswerInput(input: string, topic: Topic): AnswerResolution {
  const normalized = normalizeAnswer(input);
  if (!normalized) return { kind: 'unknown' };
  const index = topicAnswerIndex(topic);
  const exact = index.exact.get(normalized) ?? [];
  if (exact.length === 1) return { kind: 'matched', answer: exact[0] };
  if (exact.length > 1) return { kind: 'ambiguous' };
  if (normalized.length < 4) return { kind: 'unknown' };
  const candidates = new Set<Answer>();
  for (const signature of deletionSignatures(normalized)) for (const answer of index.deletionKeys.get(signature) ?? []) candidates.add(answer);
  const fuzzy = [...candidates].filter((answer) => answerNames(answer).some((name) => {
    const candidate = normalizeAnswer(name);
    return candidate.length >= 4 && editDistanceAtMostOne(candidate, normalized);
  }));
  if (fuzzy.length === 1) return { kind: 'matched', answer: fuzzy[0] };
  return fuzzy.length > 1 ? { kind: 'ambiguous' } : { kind: 'unknown' };
}

export function assessAnswers(inputs: string[], topic: Topic, round: Round) {
  if (inputs.length !== 3 || inputs.some((input) => !input.trim())) return { kind: 'incomplete' as const };
  const resolved = inputs.map((input) => resolveAnswer(input, topic));
  if (resolved.some((answer) => !answer)) return { kind: 'invalid' as const };
  const answers = resolved as Answer[];
  if (new Set(answers.map((answer) => answer.id)).size !== 3) return { kind: 'duplicate' as const };
  const selectedIds = new Set(answers.map((answer) => answer.id));
  const factsByTrait = questionAnswerIndex(topic, round);
  const matched = round.requiredTraitIds.filter((traitId) => factsByTrait.get(traitId)?.some((answer) => selectedIds.has(answer.id)));
  const missing = round.requiredTraitIds.filter((traitId) => !matched.includes(traitId));
  return { kind: 'result' as const, answers, matched, missing, score: matched.length };
}

export function scoreCollectorRound(result: Extract<ReturnType<typeof assessAnswers>, { kind: 'result' }>, round: Round): CollectorScoreBreakdown {
  const jackpots = result.answers.filter((answer) => round.requiredTraitIds.every((traitId) => Boolean(answer.facts[traitId])));
  const traitScores = round.requiredTraitIds.map((traitId) => {
    const hits = result.answers.filter((answer) => Boolean(answer.facts[traitId])).map((answer) => {
      const tier: RarityTier = jackpots.some((jackpot) => jackpot.id === answer.id) ? 'special' : collectorEntityTier(answer);
      const bonus = rarityMultiplier[tier] - 1;
      return { answerId: answer.id, traitId, tier, base: 1 as const, bonus, total: 1 + bonus };
    });
    return { traitId, hits, base: hits.length, bonus: hits.reduce((total, hit) => total + hit.bonus, 0), total: hits.reduce((total, hit) => total + hit.total, 0) };
  });
  const hitBase = traitScores.reduce((total, trait) => total + trait.base, 0);
  const uniqueHitBase = traitScores.filter((trait) => trait.hits.length > 0).length;
  const repeatHitCount = traitScores.reduce((total, trait) => total + Math.max(0, trait.hits.length - 1), 0);
  const repeatHitPoints = repeatHitCount;
  const rarityBonus = traitScores.reduce((total, trait) => total + trait.bonus, 0);
  const completionBonus = result.matched.length === round.requiredTraitIds.length ? 5 : 0;
  const jackpotBonus = jackpots.length * 20;
  const base = hitBase + completionBonus;
  const bonus = rarityBonus + jackpotBonus;
  const tiers = traitScores.flatMap((trait) => trait.hits.map((hit) => hit.tier));
  return {
    scoringVersion: 4,
    traitScores,
    uniqueHitBase,
    repeatHitCount,
    repeatHitPoints,
    hitBase,
    rarityBonus,
    completionBonus,
    jackpotAnswerIds: jackpots.map((answer) => answer.id),
    jackpotBonus,
    base,
    bonus,
    total: base + bonus,
    tiers: [...new Set(tiers)],
  };
}

export function displayUtcDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00.000Z`));
}
