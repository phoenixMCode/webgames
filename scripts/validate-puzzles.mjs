import { readFile } from 'node:fs/promises';

const load = (path) => readFile(new URL(path, import.meta.url), 'utf8').then(JSON.parse);
const topicFiles = ['countries', 'planets', 'heritage', 'nature', 'sports', 'films', 'world-geography', 'foods', 'animals-general', 'everyday-objects', 'sports-general'];
const [days, ...topics] = await Promise.all([
  load('../content/collector/v2/days.json'),
  ...topicFiles.map((topic) => load(`../content/collector/v2/topics/${topic}.json`)),
]);
const [domino, footnote] = await Promise.all([
  load('../content/domino/v1/puzzles.json'),
  load('../content/footnote/v1/puzzles.json'),
]);
const topicById = new Map(topics.map((topic) => [topic.id, topic]));
const errors = [];
const roundSolutionCounts = [];
const totalAnswers = new Set();

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

if (days.length !== 15) errors.push(`expected 15 playtest days (Dec 25 through Jan 8 UTC), found ${days.length}`);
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
    if (day.date > '2026-12-25' && ['countries', 'planets', 'olympic-sports'].includes(round.topicId)) {
      errors.push(`${round.id} uses a legacy specialist topic instead of the general-knowledge bank`);
    }
    if (day.date > '2026-12-25' && round.requiredTraitIds.some((traitId) => ['eu-member', 'uses-euro', 'eu-founder', 'summer-host', 'winter-host'].includes(traitId) || traitId.startsWith('debut-'))) {
      errors.push(`${round.id} includes an EU or Olympic-history trait after the content refresh`);
    }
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
    if (solutions < 12) errors.push(`${round.id} has only ${solutions} winning trios; target is at least 12`);
  }
}

const dominoNodeIds = new Set(domino.nodes.map((node) => node.id));
const dominoEdgeExists = (a, b) => domino.links.some((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a));
const dominoDates = new Set();
for (const link of domino.links) {
  if (!dominoNodeIds.has(link.a) || !dominoNodeIds.has(link.b)) errors.push(`Domino link references an unknown node: ${link.a} / ${link.b}`);
  if (!link.relation?.trim() || !/^https:\/\//i.test(link.source ?? '')) errors.push(`Domino link ${link.a}/${link.b} needs a sourced explanation`);
}
for (const puzzle of domino.puzzles) {
  if (dominoDates.has(puzzle.date)) errors.push(`Domino has duplicate date ${puzzle.date}`);
  dominoDates.add(puzzle.date);
  if (!dominoNodeIds.has(puzzle.startId) || !dominoNodeIds.has(puzzle.endId)) errors.push(`Domino ${puzzle.id} has an unknown endpoint`);
  if (!puzzle.solutions?.length) errors.push(`Domino ${puzzle.id} needs a verified route`);
  for (const route of puzzle.solutions ?? []) {
    const fullRoute = [puzzle.startId, ...route, puzzle.endId];
    if (route.length !== 4 || new Set(fullRoute).size !== fullRoute.length) errors.push(`Domino ${puzzle.id} needs four distinct stops`);
    for (let index = 0; index < fullRoute.length - 1; index += 1) {
      if (!dominoEdgeExists(fullRoute[index], fullRoute[index + 1])) errors.push(`Domino ${puzzle.id} has an unsourced step ${fullRoute[index]} -> ${fullRoute[index + 1]}`);
    }
    const routeCategories = new Set(route.map((id) => domino.nodes.find((node) => node.id === id)?.category));
    if (!(puzzle.requiredCategories ?? []).every((category) => routeCategories.has(category))) errors.push(`Domino ${puzzle.id} route misses a required category`);
  }
}

const footnoteDates = new Set();
for (const puzzle of footnote.puzzles) {
  if (footnoteDates.has(puzzle.date)) errors.push(`Footnote has duplicate date ${puzzle.date}`);
  footnoteDates.add(puzzle.date);
  if (puzzle.clues?.length !== 3) errors.push(`Footnote ${puzzle.id} must contain exactly three clues`);
  for (const clue of puzzle.clues ?? []) {
    if (!clue.name?.trim() || !clue.fact?.trim() || !/^https:\/\//i.test(clue.source ?? '')) errors.push(`Footnote ${puzzle.id}/${clue.name ?? '(unnamed clue)'} needs a sourced fact`);
  }
  if (!puzzle.connections?.length) errors.push(`Footnote ${puzzle.id} needs at least one curated connection`);
  const aliasOwners = new Map();
  for (const connection of puzzle.connections ?? []) {
    if (!Array.isArray(connection.aliases) || connection.aliases.length < 3 || connection.aliases.some((alias) => !alias.trim())) errors.push(`Footnote ${puzzle.id} needs three nonempty accepted phrasings per connection`);
    for (const alias of connection.aliases ?? []) {
      const normalized = normalize(alias);
      const owner = aliasOwners.get(normalized);
      if (owner && owner !== connection.explanation) errors.push(`Footnote ${puzzle.id} has an ambiguous alias: ${alias}`);
      aliasOwners.set(normalized, connection.explanation);
    }
  }
}

if (roundSolutionCounts.length > 0) {
  // A country-wide geography pool intentionally has far more valid trios than
  // compact specialist pools. Compare difficulty only among pools of similar size.
  const comparable = roundSolutionCounts.filter(({ round }) => {
    const day = days.find((candidate) => candidate.rounds.some((entry) => entry.id === round));
    const entry = day?.rounds.find((candidate) => candidate.id === round);
    return (topicById.get(entry?.topicId)?.answers.length ?? Infinity) <= 50;
  });
  const values = comparable.map(({ solutions }) => solutions);
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (values.length > 0 && max / min > 3.5) errors.push(`difficulty spread is too wide: ${min} to ${max} valid trios`);
  for (const result of roundSolutionCounts) console.log(`${result.date} ${result.round}: ${result.solutions} winning trios`);
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Validated ${roundSolutionCounts.length} Collector rounds, ${totalAnswers.size} answer records, ${domino.puzzles.length} Domino routes, ${footnote.puzzles.length} Footnote puzzles, source links, aliases, and distinct-topic daily schedules.`);
}
