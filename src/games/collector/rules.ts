import daysData from '../../../content/collector/v2/days.json';
import countriesData from '../../../content/collector/v2/topics/countries.json';
import filmsData from '../../../content/collector/v2/topics/films.json';
import heritageData from '../../../content/collector/v2/topics/heritage.json';
import natureData from '../../../content/collector/v2/topics/nature.json';
import planetsData from '../../../content/collector/v2/topics/planets.json';
import sportsData from '../../../content/collector/v2/topics/sports.json';
import type { Answer, Day, Round, Topic } from '../../types';

export const days = daysData as Day[];
export const topics = [countriesData, filmsData, heritageData, natureData, planetsData, sportsData] as unknown as Topic[];
export const topicById = new Map(topics.map((topic) => [topic.id, topic]));

export function normalizeAnswer(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/&/g, ' and ').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else { i += 1; j += 1; }
  }
  return edits + Number(i < a.length || j < b.length) <= 1;
}

export function resolveAnswer(input: string, topic: Topic): Answer | undefined {
  const normalized = normalizeAnswer(input);
  if (!normalized) return undefined;
  const candidates = topic.answers.filter((answer) => [answer.canonical, ...answer.aliases].some((alias) => normalizeAnswer(alias) === normalized));
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1) return undefined;
  const fuzzy = topic.answers.filter((answer) => [answer.canonical, ...answer.aliases].some((alias) => {
    const key = normalizeAnswer(alias);
    return Math.max(key.length, normalized.length) >= 5 && editDistanceAtMostOne(key, normalized);
  }));
  return fuzzy.length === 1 ? fuzzy[0] : undefined;
}

export function assessAnswers(inputs: string[], topic: Topic, round: Round) {
  if (inputs.length !== 3) return { kind: 'incomplete' as const };
  const resolved = inputs.map((input) => resolveAnswer(input, topic));
  if (resolved.some((answer) => !answer)) return { kind: 'invalid' as const };
  const answers = resolved as Answer[];
  if (new Set(answers.map((answer) => answer.id)).size !== 3) return { kind: 'duplicate' as const };
  const matched = round.requiredTraitIds.filter((traitId) => answers.some((answer) => answer.facts[traitId]));
  const missing = round.requiredTraitIds.filter((traitId) => !matched.includes(traitId));
  return { kind: missing.length ? 'miss' as const : 'solved' as const, answers, matched, missing };
}

export function trioKey(answerIds: string[]): string { return [...answerIds].sort().join(':'); }
export function displayUtcDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00.000Z`));
}
