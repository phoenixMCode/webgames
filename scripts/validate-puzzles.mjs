import { readFile } from 'node:fs/promises';

const load = (path) => readFile(new URL(path, import.meta.url), 'utf8').then(JSON.parse);
const topicFiles = ['countries', 'planets', 'heritage', 'nature', 'sports', 'films', 'world-geography', 'foods', 'animals-general', 'everyday-objects', 'sports-general'];
const loadedData = await Promise.all([
  load('../content/collector/v2/days.json'),
  ...topicFiles.map((topic) => load(`../content/collector/v2/topics/${topic}.json`)),
  load('../content/collector/v2/foods-fndds-open.json'),
]);
const [days, ...topicAndFood] = loadedData;
const expandedFoodBank = topicAndFood.pop();
const loadedTopics = topicAndFood;
const foodCuration = await load('../content/collector/v2/food-curation.json');
const intentionalFoodAliases = new Map();
for (const [fdcId, record] of Object.entries(foodCuration.records)) for (const alias of record.ambiguousAliases ?? []) {
  const key = normalize(alias);
  const ids = intentionalFoodAliases.get(key) ?? new Set();
  ids.add(`fdc-${fdcId}`);
  intentionalFoodAliases.set(key, ids);
}
const topics = loadedTopics.map((topic) => topic.id === 'foods'
  ? { ...topic, answers: [...topic.answers, ...expandedFoodBank.answers.map((answer) => ({ ...answer, aliases: (answer.aliases ?? []).filter((alias) => normalize(alias) !== 'berries') }))] }
  : topic);
const [domino, footnoteBase, footnoteJan03To09] = await Promise.all([
  load('../content/domino/v1/puzzles.json'),
  load('../content/footnote/v1/puzzles.json'),
  load('../content/footnote/v1/puzzles-jan03-09.json'),
]);
const newFootnoteIds = new Set(footnoteJan03To09.puzzles.map((puzzle) => puzzle.id));
const footnote = {
  puzzles: [...footnoteBase.puzzles, ...footnoteJan03To09.puzzles],
};
const topicById = new Map(topics.map((topic) => [topic.id, topic]));
const errors = [];
const roundSolutionCounts = [];
const totalAnswers = new Set();

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function entityTier(answer) {
  return answer.editorialRarity ?? (answer.editorialDifficulty === 'deep-cut' ? 'deep-cut' : 'common');
}

function countWinningTrios(answers, requiredTraitIds) {
  // Five required traits produce only 32 possible coverage masks. Aggregate
  // answers by mask so large searchable banks remain linear to index.
  const counts = Array(1 << requiredTraitIds.length).fill(0);
  for (const answer of answers) {
    let mask = 0;
    requiredTraitIds.forEach((traitId, bit) => { if (answer.facts[traitId]) mask |= 1 << bit; });
    counts[mask] += 1;
  }
  let solutions = 0;
  const fullMask = (1 << requiredTraitIds.length) - 1;
  for (let a = 0; a < counts.length; a += 1) for (let b = a; b < counts.length; b += 1) for (let c = b; c < counts.length; c += 1) {
    if (((a | b | c) & fullMask) !== fullMask) continue;
    if (a === c) solutions += counts[a] * (counts[a] - 1) * (counts[a] - 2) / 6;
    else if (a === b) solutions += counts[a] * (counts[a] - 1) / 2 * counts[c];
    else if (b === c) solutions += counts[b] * (counts[b] - 1) / 2 * counts[a];
    else solutions += counts[a] * counts[b] * counts[c];
  }
  return solutions;
}

if (days.length !== 15) errors.push(`expected 15 playtest days (Dec 25 through Jan 8 UTC), found ${days.length}`);
const dates = new Set();

for (const topic of topics) {
  if (!topic.id || !topic.category || !topic.answerType) errors.push(`topic metadata is incomplete: ${topic.id ?? '(unknown)'}`);
  if (topic.answers.length < 9) errors.push(`${topic.id} needs at least 9 category-specific searchable answers, found ${topic.answers.length}`);
  const traitIds = new Set(topic.traits.map((trait) => trait.id));
  const aliasCount = topic.answers.reduce((total, answer) => total + (answer.aliases?.length ?? 0), 0);
  const sourcedCount = topic.answers.filter((answer) => Object.values(answer.facts ?? {}).some((fact) => /^https:\/\//i.test(fact.source ?? ''))).length;
  console.log(`Collector bank ${topic.id}: ${topic.answers.length} canonical entities; ${aliasCount} curated aliases; ${sourcedCount}/${topic.answers.length} entities have source-backed facts.`);
  if (traitIds.size !== topic.traits.length) errors.push(`${topic.id} has duplicate trait ids`);
  const aliasOwners = new Map();
  for (const answer of topic.answers) {
    if (totalAnswers.has(`${topic.id}:${answer.id}`)) errors.push(`${topic.id} has duplicate answer id ${answer.id}`);
    totalAnswers.add(`${topic.id}:${answer.id}`);
    const aliases = [answer.canonical, ...(answer.aliases ?? [])];
    for (const alias of aliases) {
      const normalized = normalize(alias);
      const owners = aliasOwners.get(normalized) ?? new Set();
      owners.add(answer.id);
      aliasOwners.set(normalized, owners);
      const intentional = topic.id === 'foods' ? intentionalFoodAliases.get(normalized) : undefined;
      if (owners.size > 1 && (!intentional || [...owners].some((id) => !intentional.has(id)))) errors.push(`${topic.id} alias collision “${alias}” between ${[...owners].join(' and ')}`);
    }
    for (const [traitId, fact] of Object.entries(answer.facts ?? {})) {
      if (!traitIds.has(traitId)) errors.push(`${topic.id}/${answer.id} references unknown trait ${traitId}`);
      if (!fact.text?.trim() || !/^https:\/\//i.test(fact.source ?? '')) errors.push(`${topic.id}/${answer.id}/${traitId} needs an explanation and HTTPS source`);
    }
  }
  if (topic.id === 'foods') for (const [alias, expectedOwners] of intentionalFoodAliases) {
    const actualOwners = aliasOwners.get(alias) ?? new Set();
    if (actualOwners.size !== expectedOwners.size || [...actualOwners].some((id) => !expectedOwners.has(id))) {
      errors.push(`foods intended ambiguous alias '${alias}' expected exactly ${[...expectedOwners].join(', ')}, found ${[...actualOwners].join(', ') || 'no owners'}`);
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

    const solutions = countWinningTrios(topic.answers, round.requiredTraitIds);
    const perTrait = Object.fromEntries(round.requiredTraitIds.map((traitId) => [traitId, topic.answers.filter((answer) => Boolean(answer.facts[traitId])).length]));
    const tierCoverage = Object.fromEntries(round.requiredTraitIds.map((traitId) => [traitId, Object.fromEntries(['common', 'uncommon', 'rare', 'deep-cut'].map((tier) => [tier, topic.answers.filter((answer) => answer.facts[traitId] && entityTier(answer) === tier).length]))]));
    const qualifyingEntities = topic.answers.filter((answer) => round.requiredTraitIds.some((traitId) => answer.facts[traitId])).length;
    const neutralAnswers = topic.answers.filter((answer) => !round.requiredTraitIds.some((traitId) => answer.facts[traitId]));
    if (neutralAnswers.length < 1 && topic.id !== 'animated-films') errors.push(`${round.id} needs at least one answer that matches none of its five traits`);
    const fullMatches = topic.answers.filter((answer) => round.requiredTraitIds.every((traitId) => Boolean(answer.facts[traitId])));
    const deepCutFullMatches = fullMatches.filter((answer) => answer.editorialDifficulty === 'deep-cut');
    const eligibleAnswers = topic.answers.filter((answer) => round.requiredTraitIds.some((traitId) => answer.facts[traitId]));
    const commonChoices = eligibleAnswers.filter((answer) => entityTier(answer) === 'common').length;
    const rareChoices = eligibleAnswers.filter((answer) => answer.editorialRarity === 'rare').length;
    roundSolutionCounts.push({ date: day.date, round: round.id, topicId: round.topicId, solutions, qualifyingEntities, perTrait, tierCoverage, commonChoices, rareChoices, fullMatches: fullMatches.map((answer) => answer.canonical), deepCutFullMatches: deepCutFullMatches.map((answer) => answer.canonical) });
    if (day.date >= '2026-12-28' && fullMatches.length < 1) errors.push(`${round.id} needs a source-backed answer matching all five traits for the Special jackpot`);
    if (day.date >= '2026-12-28' && deepCutFullMatches.length < 1) errors.push(`${round.id} needs a source-backed editorial deep-cut matching all five traits`);
    if (day.date >= '2026-12-28') for (const [traitId, count] of Object.entries(perTrait)) if (count < 5) errors.push(`${round.id}/${traitId} has ${count} answers; the future prompt minimum is five`);
    if (commonChoices < 1 || rareChoices < 1) errors.push(`${round.id} needs at least one common and one explicit rare answer with a required-trait fact`);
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
  const viableByStep = Array.from({ length: 4 }, (_, step) => new Set((puzzle.solutions ?? []).map((route) => route[step]).filter(Boolean)).size);
  const prefixChoices = Array.from({ length: 4 }, (_, prefixLength) => {
    const counts = new Map();
    for (const route of puzzle.solutions ?? []) {
      const prefix = route.slice(0, prefixLength).join('|');
      const next = counts.get(prefix) ?? new Set();
      if (route[prefixLength]) next.add(route[prefixLength]);
      counts.set(prefix, next);
    }
    return Math.min(...[...counts.values()].map((next) => next.size));
  });
  for (const route of puzzle.solutions ?? []) {
    const fullRoute = [puzzle.startId, ...route, puzzle.endId];
    if (route.length !== 4 || new Set(fullRoute).size !== fullRoute.length) errors.push(`Domino ${puzzle.id} needs four distinct stops`);
    for (let index = 0; index < fullRoute.length - 1; index += 1) {
      if (!dominoEdgeExists(fullRoute[index], fullRoute[index + 1])) errors.push(`Domino ${puzzle.id} has an unsourced step ${fullRoute[index]} -> ${fullRoute[index + 1]}`);
    }
    const routeCategories = new Set(route.map((id) => domino.nodes.find((node) => node.id === id)?.category));
    if (!(puzzle.requiredCategories ?? []).every((category) => routeCategories.has(category))) errors.push(`Domino ${puzzle.id} route misses a required category`);
  }
  const firstThreeStopChoices = viableByStep.slice(0, 3);
  const minimumReachableNextStops = Math.min(...prefixChoices.slice(0, 3));
  console.log(`Domino ${puzzle.date} ${puzzle.id}: ${puzzle.solutions?.length ?? 0} complete routes; viable stops by position ${viableByStep.join('/')}; first-three-position minimum ${Math.min(...firstThreeStopChoices)}; minimum reachable next stops ${minimumReachableNextStops}`);
  if (!puzzle.solutions?.length || viableByStep.some((count) => count < 1)) errors.push(`Domino ${puzzle.id} has a prompt with no viable stop`);
  if ((puzzle.solutions?.length ?? 0) < 4 || firstThreeStopChoices.some((count) => count < 3)) console.warn(`Coverage target missed: Domino ${puzzle.id} needs four complete routes and at least three distinct viable stops in each of its first three positions.`);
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
  if (newFootnoteIds.has(puzzle.id) && (puzzle.connections.length < 3 || puzzle.connections.length > 5)) errors.push(`New Footnote ${puzzle.id} needs three to five distinct authored connections`);
  const aliasOwners = new Map();
  for (const connection of puzzle.connections ?? []) {
    if (!Array.isArray(connection.aliases) || connection.aliases.length < 3 || connection.aliases.some((alias) => !alias.trim())) errors.push(`Footnote ${puzzle.id} needs three nonempty accepted phrasings per connection`);
    if (newFootnoteIds.has(puzzle.id) && (!Array.isArray(connection.sources) || connection.sources.length < 1 || connection.sources.some((source) => !/^https:\/\//i.test(source)))) errors.push(`New Footnote ${puzzle.id} needs explicit claim-level HTTPS sources per connection`);
    if (newFootnoteIds.has(puzzle.id)) {
      const clueNames = new Set((puzzle.clues ?? []).map((clue) => normalize(clue.name)));
      for (const alias of connection.aliases ?? []) if (clueNames.has(normalize(alias))) errors.push(`New Footnote ${puzzle.id} has clue-only answer alias: ${alias}`);
    }
    for (const alias of connection.aliases ?? []) {
      const normalized = normalize(alias);
      const owner = aliasOwners.get(normalized);
      if (owner && owner !== connection.explanation) errors.push(`Footnote ${puzzle.id} has an ambiguous alias: ${alias}`);
      aliasOwners.set(normalized, connection.explanation);
    }
  }
  const distinctConnections = new Set((puzzle.connections ?? []).map((connection) => normalize(connection.explanation))).size;
  console.log(`Footnote ${puzzle.date} ${puzzle.id}: ${distinctConnections} distinct verified connections; ${new Set((puzzle.connections ?? []).flatMap((connection) => connection.aliases.map(normalize))).size} unique accepted phrasings`);
  if (distinctConnections < 2) console.warn(`Coverage target missed: Footnote ${puzzle.id} has fewer than 2 distinct verified connections (aliases do not count).`);
}

if (roundSolutionCounts.length > 0) {
  // Raw trio counts across unrelated answer domains are not comparable: the
  // country/food banks are much larger than films or sports. Compare upcoming
  // rounds within each shared category while the trait coverage checks above
  // enforce a real floor for every individual prompt.
  const upcomingByTopic = new Map();
  for (const result of roundSolutionCounts.filter(({ date, topicId }) => date >= '2026-12-28' && (topicById.get(topicId)?.answers.length ?? Infinity) <= 50)) {
    const values = upcomingByTopic.get(result.topicId) ?? [];
    values.push(result.solutions);
    upcomingByTopic.set(result.topicId, values);
  }
  for (const [topicId, values] of upcomingByTopic) {
    const min = Math.min(...values);
    const max = Math.max(...values);
    console.log(`Collector ${topicId} upcoming trio range: ${min}–${max} across ${values.length} prompts`);
    if (values.length > 1 && max / min > 3.5) errors.push(`${topicId} upcoming difficulty spread is too wide: ${min} to ${max} valid trios`);
  }
  for (const result of roundSolutionCounts) {
    console.log(`Collector ${result.date} ${result.round}: ${result.qualifyingEntities} scoring entities; common/rare benchmark ${result.commonChoices}/${result.rareChoices}; trait coverage ${Object.entries(result.perTrait).map(([trait, count]) => `${trait}=${count} (Common ${result.tierCoverage[trait].common}/Uncommon ${result.tierCoverage[trait].uncommon}/Rare ${result.tierCoverage[trait].rare}/Deep Cut ${result.tierCoverage[trait]['deep-cut']})`).join(', ')}; ${result.solutions} valid three-answer combinations; ${result.fullMatches.length} exact five-trait answer${result.fullMatches.length === 1 ? '' : 's'}${result.fullMatches.length ? ` (${result.fullMatches.join(', ')})` : ''}; ${result.deepCutFullMatches.length} editorial deep-cut jackpot${result.deepCutFullMatches.length === 1 ? '' : 's'}`);
    if (result.qualifyingEntities < 20) console.warn(`Coverage target missed: Collector ${result.round} has fewer than 20 unique scoring entities.`);
    for (const [trait, count] of Object.entries(result.perTrait)) if (count < 4) console.warn(`Coverage target missed: Collector ${result.round} has only ${count} candidates for required trait ${trait}.`);
  }
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Validated ${roundSolutionCounts.length} Collector rounds, ${totalAnswers.size} answer records, ${domino.puzzles.length} Domino routes, ${footnote.puzzles.length} Footnote puzzles, source links, aliases, and distinct-topic daily schedules.`);
}
