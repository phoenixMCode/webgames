import { readFile } from 'node:fs/promises';

const load = (path) => readFile(new URL(path, import.meta.url), 'utf8').then(JSON.parse);
const topicFiles = ['countries', 'planets', 'heritage', 'nature', 'sports', 'films'];
const [days, ...topics] = await Promise.all([
  load('../content/collector/v2/days.json'),
  ...topicFiles.map((topic) => load(`../content/collector/v2/topics/${topic}.json`)),
]);
const topicById = new Map(topics.map((topic) => [topic.id, topic]));
const errors = [];
const roundSolutionCounts = [];
const totalAnswers = new Set();

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

if (days.length !== 7) errors.push(`expected 7 playtest days, found ${days.length}`);
const dates = new Set();

for (const topic of topics) {
  if (!topic.id || !topic.category || !topic.answerType) errors.push(`topic metadata is incomplete: ${topic.id ?? '(unknown)'}`);
  if (topic.answers.length < 9) errors.push(`${topic.id} needs at least 9 category-specific searchable answers, found ${topic.answers.length}`);
  const traitIds = new Set(topic.traits.map((trait) => trait.id));
  if (traitIds.size !== topic.traits.length) errors.push(`${topic.id} has duplicate trait ids`);
  const aliasOwners = new Map();
  for (const answer of topic.answers) {
    if (totalAnswers.has(`${topic.id}:${answer.id}`)) errors.push(`${topic.id} has duplicate answer id ${answer.id}`);
    totalAnswers.add(`${topic.id}:${answer.id}`);
    const aliases = [answer.canonical, ...(answer.aliases ?? [])];
    for (const alias of aliases) {
      const normalized = normalize(alias);
      const existing = aliasOwners.get(normalized);
      if (existing && existing !== answer.id) errors.push(`${topic.id} alias collision “${alias}” between ${existing} and ${answer.id}`);
      aliasOwners.set(normalized, answer.id);
    }
    for (const [traitId, fact] of Object.entries(answer.facts ?? {})) {
      if (!traitIds.has(traitId)) errors.push(`${topic.id}/${answer.id} references unknown trait ${traitId}`);
      if (!fact.text?.trim() || !/^https:\/\//i.test(fact.source ?? '')) errors.push(`${topic.id}/${answer.id}/${traitId} needs an explanation and HTTPS source`);
    }
  }
}

for (const day of days) {
  if (dates.has(day.date)) errors.push(`duplicate day ${day.date}`);
  dates.add(day.date);
  if (day.rounds.length !== 3) errors.push(`${day.date} must contain exactly three rounds`);
  const topicIds = day.rounds.map((round) => round.topicId);
  if (new Set(topicIds).size !== 3) errors.push(`${day.date} must rotate across three different topics`);

  for (const round of day.rounds) {
    const topic = topicById.get(round.topicId);
    if (!topic) {
      errors.push(`${round.id} references unknown topic ${round.topicId}`);
      continue;
    }
    if (round.requiredTraitIds.length !== 5) errors.push(`${round.id} must require exactly five traits`);
    if (new Set(round.requiredTraitIds).size !== 5) errors.push(`${round.id} repeats a required trait`);
    for (const traitId of round.requiredTraitIds) {
      if (!topic.traits.some((trait) => trait.id === traitId)) errors.push(`${round.id} references unknown trait ${traitId}`);
    }

    let solutions = 0;
    const neutralAnswers = topic.answers.filter((answer) => !round.requiredTraitIds.some((traitId) => answer.facts[traitId]));
    if (neutralAnswers.length < 1) errors.push(`${round.id} needs at least one answer that matches none of its five traits`);
    for (let first = 0; first < topic.answers.length; first += 1) {
      for (let second = first + 1; second < topic.answers.length; second += 1) {
        for (let third = second + 1; third < topic.answers.length; third += 1) {
          const trio = [topic.answers[first], topic.answers[second], topic.answers[third]];
          const covered = new Set(trio.flatMap((answer) => Object.keys(answer.facts)));
          if (round.requiredTraitIds.every((traitId) => covered.has(traitId))) solutions += 1;
        }
      }
    }
    roundSolutionCounts.push({ date: day.date, round: round.id, solutions });
    if (solutions < 12) errors.push(`${round.id} has only ${solutions} winning trios; target is 12–40 for comparable difficulty`);
    if (solutions > 40) errors.push(`${round.id} has ${solutions} winning trios; target is 12–40 for comparable difficulty`);
  }
}

if (roundSolutionCounts.length > 0) {
  const values = roundSolutionCounts.map(({ solutions }) => solutions);
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max / min > 3.5) errors.push(`difficulty spread is too wide: ${min} to ${max} valid trios`);
  for (const result of roundSolutionCounts) console.log(`${result.date} ${result.round}: ${result.solutions} winning trios`);
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Validated ${roundSolutionCounts.length} rounds, ${totalAnswers.size} answer records, source links, aliases, and distinct-topic daily schedules.`);
}
