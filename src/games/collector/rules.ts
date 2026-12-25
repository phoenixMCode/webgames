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
import type { Answer, Day, Round, Topic } from '../../types';

export const days = daysData as Day[];
export const topics = [countriesData, filmsData, heritageData, natureData, planetsData, sportsData, worldGeographyData, foodsData, animalsGeneralData, everydayObjectsData, sportsGeneralData] as unknown as Topic[];
export const topicById = new Map(topics.map((topic) => [topic.id, topic]));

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

export function resolveAnswer(input: string, topic: Topic): Answer | undefined {
  const normalized = normalizeAnswer(input);
  if (!normalized) return undefined;
  const exact = topic.answers.filter((answer) => answerNames(answer).some((name) => normalizeAnswer(name) === normalized));
  return exact.length === 1 ? exact[0] : undefined;
}

function answerMatchRank(query: string, answer: Answer): number | undefined {
  const names = answerNames(answer).map(normalizeAnswer);
  if (names.includes(query)) return 0;
  if (names.some((name) => name.startsWith(query) || name.split(' ').some((word) => word.startsWith(query)))) return 1;
  if (names.some((name) => name.includes(query))) return 2;
  if (query.length >= 4 && names.some((name) => name.split(' ').some((word) => editDistanceAtMostOne(word, query)))) return 3;
  return undefined;
}

export function searchAnswers(query: string, topic: Topic, limit = 8): Answer[] {
  const normalized = normalizeAnswer(query);
  if (!normalized) return [];
  return topic.answers
    .map((answer) => ({ answer, rank: answerMatchRank(normalized, answer) }))
    .filter((item): item is { answer: Answer; rank: number } => item.rank !== undefined)
    .sort((a, b) => a.rank - b.rank || a.answer.canonical.localeCompare(b.answer.canonical))
    .slice(0, limit)
    .map((item) => item.answer);
}

export function assessAnswers(inputs: string[], topic: Topic, round: Round) {
  if (inputs.length !== 3 || inputs.some((input) => !input.trim())) return { kind: 'incomplete' as const };
  const resolved = inputs.map((input) => resolveAnswer(input, topic));
  if (resolved.some((answer) => !answer)) return { kind: 'invalid' as const };
  const answers = resolved as Answer[];
  if (new Set(answers.map((answer) => answer.id)).size !== 3) return { kind: 'duplicate' as const };
  const matched = round.requiredTraitIds.filter((traitId) => answers.some((answer) => answer.facts[traitId]));
  const missing = round.requiredTraitIds.filter((traitId) => !matched.includes(traitId));
  return { kind: 'result' as const, answers, matched, missing, score: matched.length };
}

export function displayUtcDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00.000Z`));
}
