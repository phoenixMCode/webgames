import { describe, expect, it } from 'vitest';
import { assessAnswers, collectorEntityTier, days, ensureTopicDataLoaded, questionAnswerIndex, resolveAnswer, resolveAnswerInput, scoreCollectorRound, topicById } from './rules';
import type { Topic } from '../../types';

describe('Collector answer lookup and scoring', () => {
  const science = topicById.get('planets')!;
  const scienceRound = days[0].rounds.find((candidate) => candidate.topicId === 'planets')!;

  it('normalizes capitalization and accents and accepts a unique one-character correction', () => {
    expect(resolveAnswer('mErCuRy', science)?.id).toBe('mercury');
    expect(resolveAnswer('Mercuury', science)?.id).toBe('mercury');
    expect(resolveAnswer('Ise Jingu', topicById.get('heritage')!)?.id).toBe('ise-grand-shrine');
    expect(resolveAnswer('Ise Jingū', topicById.get('heritage')!)?.id).toBe('ise-grand-shrine');
  });

  it('accepts US and USA variants as the same country without changing text during entry', () => {
    const geography = topicById.get('world-geography')!;
    for (const alias of ['US', 'USA', 'U.S.', 'U.S.A.', 'United States of America']) {
      expect(resolveAnswer(alias, geography)?.id).toBe('usa');
    }
    expect(resolveAnswerInput('Atlantis', geography).kind).toBe('unknown');
    expect(resolveAnswerInput('Barc', { id: 'ambiguous', category: 'Test', answerType: 'name', traits: [], answers: [
      { id: 'one', canonical: 'Bark', aliases: [], facts: {} },
      { id: 'two', canonical: 'Bare', aliases: [], facts: {} },
    ] }).kind).toBe('ambiguous');
  });

  it('recognizes battery-electric cars as distinct from generic cars and scores their verified traits', () => {
    const objects = topicById.get('everyday-objects')!;
    const round = days.find((day) => day.date === '2026-12-27')!.rounds.find((item) => item.topicId === objects.id)!;
    const electric = resolveAnswer('electric car', objects)!;
    expect(electric.id).toBe('electric-car');
    for (const alias of ['EV', 'battery electric vehicle', 'battery electric car', 'electric automobile']) expect(resolveAnswer(alias, objects)?.id).toBe('electric-car');
    expect(resolveAnswer('Car', objects)?.id).toBe('car');
    expect(resolveAnswer('Car', objects)?.facts.electric).toBeUndefined();
    const scooter = resolveAnswer('electric scooter', objects)!;
    for (const alias of ['e scooter', 'e-scooter', 'escooter', 'battery electric scooter']) expect(resolveAnswer(alias, objects)?.id).toBe('electric-scooter');
    expect(Object.keys(scooter.facts)).toEqual(['electric', 'transport', 'wheels']);
    const jukebox = resolveAnswer('juke box', objects)!;
    expect(jukebox.id).toBe('jukebox');
    expect(Object.keys(jukebox.facts)).toEqual(['music']);
    expect(electric.facts).toMatchObject({ electric: { source: expect.stringMatching(/^https:\/\//) }, transport: { source: expect.stringMatching(/^https:\/\//) }, wheels: { source: expect.stringMatching(/^https:\/\//) } });

    const result = assessAnswers(['EV', 'clock', 'guitar'], objects, round);
    expect(result).toMatchObject({ kind: 'result', score: 5, matched: ['tell-time', 'transport', 'wheels', 'electric', 'music'] });
    expect(assessAnswers(['electric car', 'battery electric vehicle', 'clock'], objects, round).kind).toBe('duplicate');

    const exactMatch = assessAnswers(['Tesla Model 3', 'clock', 'violin'], objects, round);
    expect(exactMatch.kind).toBe('result');
    if (exactMatch.kind === 'result') expect(scoreCollectorRound(exactMatch, round)).toMatchObject({ jackpotAnswerIds: ['tesla-model-3'], jackpotBonus: 20, completionBonus: 5 });

    const addedEveryday = assessAnswers(['electric scooter', 'clock', 'jukebox'], objects, round);
    expect(addedEveryday).toMatchObject({ kind: 'result', score: 5, matched: round.requiredTraitIds });
  });

  it('audits every scheduled Collector prompt, trait pool and authored alias without accepting unrelated guesses', async () => {
    await ensureTopicDataLoaded('foods');
    const visitedTopics = new Set<string>();
    for (const day of days) for (const round of day.rounds) {
      const topic = topicById.get(round.topicId)!;
      visitedTopics.add(topic.id);
      expect(topic, `${day.date}/${round.id}: topic bank exists`).toBeDefined();
      for (const traitId of round.requiredTraitIds) {
        const pool = topic.answers.filter((answer) => Boolean(answer.facts[traitId]));
        expect(pool.length, `${day.date}/${round.id}/${traitId}: verified pool`).toBeGreaterThan(0);
        expect(pool.every((answer) => ['common', 'uncommon', 'rare', 'deep-cut'].includes(collectorEntityTier(answer)))).toBe(true);
        for (const answer of [pool[0], pool.at(-1)!]) {
          expect(resolveAnswerInput(answer.canonical, topic), `${topic.id}/${answer.id} canonical`).toMatchObject({ kind: 'matched', answer });
          const alias = answer.aliases?.[0];
          if (alias) {
            const resolved = resolveAnswerInput(alias, topic);
            expect(['matched', 'ambiguous'], `${topic.id}/${answer.id} alias ${alias}`).toContain(resolved.kind);
            if (resolved.kind === 'matched') expect(resolved.answer.id).toBe(answer.id);
          }
        }
      }
      expect(resolveAnswerInput(`unlisted guess ${day.date} ${round.id}`, topic).kind, `${day.date}/${round.id}: wrong answer`).toBe('unknown');
    }
    for (const topicId of visitedTopics) {
      const topic = topicById.get(topicId)!;
      for (const answer of topic.answers) for (const alias of answer.aliases ?? []) {
        const resolved = resolveAnswerInput(alias, topic);
        expect(['matched', 'ambiguous'], `${topic.id}/${answer.id}: ${alias}`).toContain(resolved.kind);
        if (resolved.kind === 'matched') expect(resolved.answer.id, `${topic.id}/${alias}`).toBe(answer.id);
      }
    }
  });

  it('adds real everyday EV variants and niche animal/heritage choices without counting aliases as coverage', () => {
    const objects = topicById.get('everyday-objects')!;
    for (const [name, id] of [
      ['e-bike', 'electric-bicycle'], ['electric bike', 'electric-bicycle'], ['e-scooter', 'electric-scooter'],
      ['battery electric school bus', 'electric-school-bus'], ['violoncello', 'cello'], ['sax', 'saxophone'],
    ]) expect(resolveAnswer(name, objects)?.id, name).toBe(id);
    expect(resolveAnswer('electric bus', objects)).toBeUndefined();

    const animals = topicById.get('animals-general')!;
    expect(resolveAnswer('dragonflies', animals)?.id).toBe('dragonfly');
    expect(resolveAnswer('dragonfly', animals)?.facts).toMatchObject({ insect: expect.anything(), aquatic: expect.anything(), 'can-fly': expect.anything() });
    expect(resolveAnswer('grasshopper', animals)?.facts['can-fly']).toBeDefined();

    const heritage = topicById.get('heritage')!;
    expect(resolveAnswer('Lepcis Magna', heritage)?.id).toBe('leptis-magna');
    expect(resolveAnswer('Tombouctou', heritage)?.id).toBe('timbuktu');
    expect(resolveAnswer('Kyoto temples', heritage)?.id).toBe('kyoto-historic-monuments');
    expect(resolveAnswer('Historic Center of Mexico City', heritage)?.id).toBe('historic-mexico-city');

    const films = topicById.get('animated-films')!;
    expect(resolveAnswer('Dory movie', films)?.id).toBe('finding-dory');
    expect(resolveAnswer('Finding Dory', films)?.facts['ocean-story']).toBeDefined();
    const sports = topicById.get('sports-general')!;
    expect(resolveAnswer('synchronized swimming', sports)?.id).toBe('artistic-swimming');
    expect(resolveAnswer('springboard diving', sports)?.facts['water-sport']).toBeDefined();

    const round = days.find((day) => day.date === '2026-12-27')!.rounds.find((item) => item.topicId === objects.id)!;
    const traitCounts = Object.fromEntries(round.requiredTraitIds.map((trait) => [trait, objects.answers.filter((answer) => answer.facts[trait]).length]));
    expect(traitCounts).toMatchObject({ electric: expect.any(Number), transport: expect.any(Number), wheels: expect.any(Number), music: expect.any(Number), 'tell-time': expect.any(Number) });
    for (const trait of round.requiredTraitIds) expect(traitCounts[trait], trait).toBeGreaterThanOrEqual(5);
    expect(new Set(objects.answers.map((answer) => answer.id)).size).toBe(objects.answers.length);
    expect(resolveAnswer('electric cars', objects)?.id).toBe('electric-car');
  });

  it('does not silently resolve a spelling that could mean two entities', () => {
    const ambiguousTopic = {
      id: 'ambiguous', category: 'Test', answerType: 'name', traits: [],
      answers: [
        { id: 'one', canonical: 'Bark', aliases: [], facts: {} },
        { id: 'two', canonical: 'Bare', aliases: [], facts: {} },
      ],
    };
    expect(resolveAnswer('Barc', ambiguousTopic)).toBeUndefined();
  });

  it('rejects empty, unrecognized and duplicate entries before scoring', () => {
    expect(assessAnswers(['Mercury', '', 'Jupiter'], science, scienceRound).kind).toBe('incomplete');
    expect(assessAnswers(['Mercury', 'Venus', 'unknown'], science, scienceRound).kind).toBe('invalid');
    expect(assessAnswers(['Mercury', 'Mercury', 'Jupiter'], science, scienceRound).kind).toBe('duplicate');
  });

  it('scores unique traits, so overlapping entities do not add duplicate points', () => {
    const result = assessAnswers(['Mercury', 'Venus', 'Earth'], science, scienceRound);
    expect(result.kind).toBe('result');
    if (result.kind !== 'result') throw new Error('expected a scored result');
    expect(result.score).toBe(3);
    expect(result.matched).toEqual(['terrestrial', 'no-natural-moon', 'natural-moon']);
    expect(result.missing).toEqual(['gas-giant', 'rings']);
  });

  it('awards a perfect five points for a trio covering all five traits', () => {
    const result = assessAnswers(['Mercury', 'Venus', 'Jupiter'], science, scienceRound);
    expect(result.kind).toBe('result');
    if (result.kind === 'result') expect(result.score).toBe(5);
  });

  it('scores every distinct answer-trait hit and stacks repeated trait hits without alias farming', () => {
    const traits = ['a', 'b', 'c', 'd', 'e'];
    const topic: Topic = {
      id: 'tier-test', category: 'Test', answerType: 'answer', traits: traits.map((id) => ({ id, label: id })), answers: [
        { id: 'one', canonical: 'One', aliases: ['first'], facts: { a: { text: 'a', source: 'https://example.test/a' }, b: { text: 'b', source: 'https://example.test/b' } } },
        { id: 'two', canonical: 'Two', aliases: [], editorialRarity: 'rare', facts: { a: { text: 'a', source: 'https://example.test/a' }, c: { text: 'c', source: 'https://example.test/c' } } },
        { id: 'three', canonical: 'Three', aliases: [], editorialRarity: 'deep-cut', facts: { d: { text: 'd', source: 'https://example.test/d' }, e: { text: 'e', source: 'https://example.test/e' } } },
        { id: 'four', canonical: 'Four', aliases: [], facts: { e: { text: 'e', source: 'https://example.test/e' } } },
        { id: 'five', canonical: 'Five', aliases: [], facts: { a: { text: 'a', source: 'https://example.test/a' } } },
      ],
    };
    const round = { id: 'tier-round', topicId: topic.id, title: 'Test', prompt: 'Test', requiredTraitIds: traits };
    const result = assessAnswers(['One', 'Two', 'Three'], topic, round);
    expect(result.kind).toBe('result');
    if (result.kind !== 'result') throw new Error('expected a scored result');
    const score = scoreCollectorRound(result, round);
    expect(score).toMatchObject({ scoringVersion: 4, uniqueHitBase: 5, repeatHitCount: 1, repeatHitPoints: 1, hitBase: 6, rarityBonus: 3, completionBonus: 5, jackpotAnswerIds: [], jackpotBonus: 0, base: 11, bonus: 3, total: 14 });
    expect(score.traitScores.find((trait) => trait.traitId === 'a')?.hits).toHaveLength(2);
    expect(score.traitScores.reduce((sum, trait) => sum + trait.total, score.completionBonus + score.jackpotBonus)).toBe(score.total);
    expect(assessAnswers(['One', 'first', 'Three'], topic, round).kind).toBe('duplicate');
  });

  it('does not jackpot at four of five, but awards Special and +20 to each exact full-match answer', () => {
    const traits = ['a', 'b', 'c', 'd', 'e'];
    const facts = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, { text: key, source: `https://example.test/${key}` }]));
    const topic: Topic = { id: 'jackpot-test', category: 'Test', answerType: 'answer', traits: traits.map((id) => ({ id, label: id })), answers: [
      { id: 'almost', canonical: 'Almost', aliases: [], facts: facts(['a', 'b', 'c', 'd']) },
      { id: 'last', canonical: 'Last', aliases: [], facts: facts(['e']) },
      { id: 'spare', canonical: 'Spare', aliases: [], facts: {} },
      { id: 'full-one', canonical: 'Full one', aliases: [], facts: facts(traits) },
      { id: 'full-two', canonical: 'Full two', aliases: [], facts: facts(traits) },
    ] };
    const round = { id: 'jackpot-round', topicId: topic.id, title: 'Test', prompt: 'Test', requiredTraitIds: traits };
    const almost = assessAnswers(['Almost', 'Last', 'Spare'], topic, round);
    expect(almost.kind).toBe('result');
    if (almost.kind === 'result') expect(scoreCollectorRound(almost, round)).toMatchObject({ completionBonus: 5, jackpotAnswerIds: [], jackpotBonus: 0 });

    const doubleJackpot = assessAnswers(['Full one', 'Full two', 'Spare'], topic, round);
    expect(doubleJackpot.kind).toBe('result');
    if (doubleJackpot.kind === 'result') {
      const score = scoreCollectorRound(doubleJackpot, round);
      expect(score).toMatchObject({ hitBase: 10, completionBonus: 5, jackpotAnswerIds: ['full-one', 'full-two'], jackpotBonus: 40, base: 15, bonus: 60, total: 75, tiers: ['special'] });
    }
  });

  it('scores the reported Jamaica, United States, Japan combination at four points', () => {
    const geography = topicById.get('world-geography')!;
    const round = days.find((day) => day.date === '2026-12-26')!.rounds[0];
    const result = assessAnswers(['Jamaica', 'united states', 'japan'], geography, round);
    expect(result.kind).toBe('result');
    if (result.kind !== 'result') throw new Error('expected a scored result');
    expect(result.score).toBe(4);
    expect(result.matched).toEqual(['north-america', 'asia', 'island-country', 'tropical']);
    expect(result.missing).toEqual(['landlocked']);
  });

  it('uses editorial entity rarity independently of trait-pool size', () => {
    const entities = [
      { id: 'common', canonical: 'Common', aliases: [], facts: { a: { text: 'a', source: 'https://example.test/a' } } },
      { id: 'rare', canonical: 'Rare', aliases: [], editorialRarity: 'rare' as const, facts: { a: { text: 'a', source: 'https://example.test/a' } } },
      { id: 'deep', canonical: 'Deep', aliases: [], editorialRarity: 'deep-cut' as const, facts: { a: { text: 'a', source: 'https://example.test/a' } } },
      ...['b','c','d','e'].map((id) => ({ id, canonical: id.toUpperCase(), aliases: [], facts: { [id]: { text: id, source: `https://example.test/${id}` } } })),
    ];
    const topic: Topic = { id: 'entity-rarity-test', category: 'Test', answerType: 'answer', traits: ['a','b','c','d','e'].map((id) => ({ id, label: id })), answers: entities };
    const round = { id: 'entity-rarity-round', topicId: topic.id, title: 'Test', prompt: 'Test', requiredTraitIds: ['a','b','c','d','e'] };
    expect(entities.slice(0, 3).map(collectorEntityTier)).toEqual(['common', 'rare', 'deep-cut']);
    const result = assessAnswers(['Common', 'Rare', 'Deep'], topic, round);
    expect(result.kind).toBe('result');
    if (result.kind !== 'result') throw new Error('expected scored result');
    const score = scoreCollectorRound(result, round);
    expect(score.traitScores.find((entry) => entry.traitId === 'a')?.hits.map((hit) => hit.tier)).toEqual(['common', 'rare', 'deep-cut']);
    expect(score.rarityBonus).toBe(1.5);
    expect(score.total).toBe(score.base + score.bonus);
  });

  it('keeps at least one Common and one explicit Rare scorer in every scheduled round', async () => {
    await ensureTopicDataLoaded('foods');
    for (const day of days) for (const round of day.rounds) {
      const topic = topicById.get(round.topicId)!;
      const eligible = topic.answers.filter((answer) => round.requiredTraitIds.some((traitId) => Boolean(answer.facts[traitId])));
      expect(eligible.some((answer) => collectorEntityTier(answer) === 'common'), `${day.date} ${round.id} has a Common choice`).toBe(true);
      expect(eligible.some((answer) => answer.editorialRarity === 'rare'), `${day.date} ${round.id} has an explicit Rare choice`).toBe(true);
    }
  });

  it('resolves common additions across the active everyday topic banks', () => {
    expect(resolveAnswer('bananas', topicById.get('foods')!)?.id).toBe('banana');
    expect(resolveAnswer('penguin', topicById.get('animals-general')!)?.id).toBe('penguin');
    expect(resolveAnswer('bike', topicById.get('everyday-objects')!)?.id).toBe('bicycle');
    expect(resolveAnswer('association football', topicById.get('sports-general')!)?.id).toBe('football');
    expect(resolveAnswer('Nemo', topicById.get('animated-films')!)?.id).toBe('finding-nemo');
    expect(resolveAnswer('the Great Wall', topicById.get('heritage')!)?.id).toBe('great-wall');
    expect(resolveAnswer('koala', topicById.get('wildlife')!)?.id).toBe('koala');
  });

  it('indexes the complete USDA FNDDS bank and recognizes international foods', async () => {
    await ensureTopicDataLoaded('foods');
    const foods = topicById.get('foods')!;
    expect(foods.answers.length).toBeGreaterThanOrEqual(5_400);
    for (const name of ['Samosa', 'Kimchi', 'Falafel', 'Injera, Ethiopian bread', 'Bibimbap, Korean', 'Pierogi']) {
      expect(resolveAnswer(name, foods), name).toBeDefined();
    }
    expect(resolveAnswer('Atlantis', foods)).toBeUndefined();
  });

  it('curates everyday food names and safe plural variants without crossing distinct foods', async () => {
    await ensureTopicDataLoaded('foods');
    const foods = topicById.get('foods')!;
    const expected: Array<[string, string]> = [
      ['Kiwi', 'fdc-2709239'], ['kiwifruit', 'fdc-2709239'], ['kiwi fruit', 'fdc-2709239'], ['kiwis', 'fdc-2709239'], ['kiwifruut', 'fdc-2709239'],
      ['strawberry', 'fdc-2709283'], ['strawberries', 'fdc-2709283'], ['blueberry', 'fdc-2709275'], ['blueberries', 'fdc-2709275'],
      ['pineapple', 'fdc-2709260'], ['mango', 'fdc-2709242'], ['mangoes', 'fdc-2709242'], ['orange', 'fdc-2709171'], ['avocado', 'fdc-2709223'],
      ['grapes', 'fdc-2709237'], ['broccoli', 'fdc-2709643'], ['pasta', 'fdc-2708357'], ['spinach', 'fdc-2709614'], ['watermelon', 'fdc-2709270'],
      ['peach', 'fdc-2709249'], ['tomatoes', 'fdc-2709719'], ['cucumber', 'fdc-2709784'], ['corn', 'fdc-2709783'], ['eggs', 'fdc-2707152'],
    ];
    for (const [name, id] of expected) expect(resolveAnswer(name, foods)?.id, name).toBe(id);

    expect(resolveAnswer('Kiwi fruit, raw', foods)?.id).toBe('fdc-2709239');
    expect(resolveAnswer('orange juice', foods)?.id).toBe('fdc-2709187');
    expect(resolveAnswer('Orange chicken', foods)?.id).toBe('fdc-2706443');
    expect(resolveAnswer('Mango, dried', foods)?.id).toBe('fdc-2709205');
    expect(resolveAnswer('Rice', foods)?.id).toBe('rice');
    expect(resolveAnswerInput('mangoes', foods).kind).toBe('matched');
    expect(resolveAnswer('berries', foods)?.id).toBe('mixed-berries');
    expect(resolveAnswer('berry mix', foods)?.id).toBe('mixed-berries');
    expect(resolveAnswerInput('blue berries', foods)).toMatchObject({ kind: 'matched', answer: { id: 'fdc-2709275' } });
    expect(resolveAnswerInput('Atlantis', foods).kind).toBe('unknown');
    expect(resolveAnswerInput('Barc', { id: 'ambiguous-food-test', category: 'Food', answerType: 'food', traits: [], answers: [
      { id: 'one', canonical: 'Bark', aliases: [], facts: {} }, { id: 'two', canonical: 'Bare', aliases: [], facts: {} },
    ] }).kind).toBe('ambiguous');
    expect(assessAnswers(['Kiwi', 'Kiwifruit', 'Mango'], foods, days.find((day) => day.date === '2026-12-26')!.rounds[1]).kind).toBe('duplicate');
    expect(assessAnswers(['Kiwi', 'Strawberry', 'Blueberry'], foods, days.find((day) => day.date === '2026-12-26')!.rounds[1])).toMatchObject({
      kind: 'result', score: 2, matched: ['fruit', 'plant-based'], missing: ['grain', 'baked', 'sweet'],
    });
    for (const id of ['fdc-2709283', 'fdc-2709275', 'fdc-2709242', 'fdc-2709643', 'fdc-2709614', 'fdc-2709783']) {
      expect(Object.keys(foods.answers.find((answer) => answer.id === id)?.facts ?? {}), id).not.toHaveLength(0);
    }
    expect(foods.answers.find((answer) => answer.id === 'fdc-2709254')?.facts).toHaveProperty('fruit');
    expect(foods.answers.find((answer) => answer.id === 'fdc-2709254')?.facts).not.toHaveProperty('vegetable');
    expect(foods.answers.find((answer) => answer.id === 'fdc-2709249')?.facts).toHaveProperty('fruit');
    expect(foods.answers.find((answer) => answer.id === 'fdc-2709643')?.facts).toHaveProperty('vegetable');
    expect(foods.answers.find((answer) => answer.id === 'fdc-2709643')?.facts).not.toHaveProperty('fruit');
  });

  it('keeps a deep-cut exact five-trait answer and a broad answer pool in each future scheduled round', async () => {
    await ensureTopicDataLoaded('foods');
    const futureRounds = days.filter((day) => day.date >= '2026-12-28').flatMap((day) => day.rounds.map((round) => ({ date: day.date, round })));
    expect(futureRounds).toHaveLength(36);
    for (const { date, round } of futureRounds) {
      const topic = topicById.get(round.topicId)!;
      const exactMatches = topic.answers.filter((answer) => round.requiredTraitIds.every((trait) => Boolean(answer.facts[trait])));
      expect(exactMatches.length, `${date} ${round.id} exact jackpot`).toBeGreaterThan(0);
      expect(exactMatches.some((answer) => answer.editorialDifficulty === 'deep-cut'), `${date} ${round.id} hidden difficult answer`).toBe(true);
      const eligible = topic.answers.filter((answer) => round.requiredTraitIds.some((trait) => Boolean(answer.facts[trait])));
      expect(eligible.some((answer) => collectorEntityTier(answer) === 'common'), `${date} ${round.id} common benchmark`).toBe(true);
      expect(eligible.some((answer) => answer.editorialRarity === 'rare'), `${date} ${round.id} rare benchmark`).toBe(true);
      for (const trait of round.requiredTraitIds) expect(topic.answers.filter((answer) => Boolean(answer.facts[trait])).length, `${date} ${round.id} ${trait}`).toBeGreaterThanOrEqual(5);
    }
  });

  it('keeps future animated-film criteria factual and verifies original-song jackpots', () => {
    const films = topicById.get('animated-films')!;
    const future = days.filter((day) => day.date >= '2026-12-30').flatMap((day) => day.rounds.filter((round) => round.topicId === films.id));
    expect(future).toHaveLength(3);
    for (const round of future) {
      expect(round.requiredTraitIds).toContain('original-song');
      expect(films.answers.filter((answer) => Boolean(answer.facts['original-song'])).length).toBeGreaterThanOrEqual(5);
      expect(films.answers.some((answer) => round.requiredTraitIds.every((trait) => Boolean(answer.facts[trait])) && answer.editorialDifficulty === 'deep-cut')).toBe(true);
    }
    expect(films.answers.find((answer) => answer.id === 'princess-and-the-frog')?.facts['academy-award']).toBeUndefined();
    expect(films.answers.find((answer) => answer.id === 'princess-and-the-frog')?.facts['original-song']?.source).toContain('oscars.org');
  });

  it('recognizes additional source-backed familiar wildlife in the broad animal bank', () => {
    const animals = topicById.get('animals-general')!;
    expect(animals.answers.length).toBeGreaterThanOrEqual(20);
    for (const name of ['platypus', 'echidna', 'koala', 'emperor penguin', 'green sea turtle', 'giant panda', 'humpback whale']) {
      expect(resolveAnswer(name, animals), name).toBeDefined();
    }
    const round = days.find((day) => day.date === '2026-12-26')!.rounds.find((candidate) => candidate.topicId === 'animals-general')!;
    expect(assessAnswers(['Penguin', 'Frog', 'Butterfly'], animals, round)).toMatchObject({ kind: 'result', score: 5 });
  });

  it('includes additional common sports without importing Olympic-history traits', () => {
    const sports = topicById.get('sports-general')!;
    expect(sports.answers.length).toBeGreaterThanOrEqual(21);
    for (const name of ['Rugby sevens', 'Skateboarding', 'Breaking', 'Chess', 'Lacrosse', 'Cricket', 'Ice hockey', 'Rowing']) expect(resolveAnswer(name, sports)).toBeDefined();
    expect(sports.answers.find((answer) => answer.id === 'general-rugby-sevens')?.facts['debut-2016']).toBeUndefined();
  });

  it('keeps upcoming narrow-category prompts broad with sourced distinct entities', () => {
    expect(topicById.get('animals-general')!.answers.length).toBeGreaterThanOrEqual(33);
    expect(topicById.get('heritage')!.answers.length).toBeGreaterThanOrEqual(20);
    expect(topicById.get('animated-films')!.answers.length).toBeGreaterThanOrEqual(22);
    for (const name of ['Domestic duck', 'Axolotl', 'Great Zimbabwe', 'Angkor Wat', 'Tikal', 'Himeji Castle', 'The Little Mermaid', 'Ponyo']) {
      const topic = name === 'Domestic duck' || name === 'Axolotl' ? topicById.get('animals-general')!
        : ['Great Zimbabwe', 'Angkor Wat', 'Tikal', 'Himeji Castle'].includes(name) ? topicById.get('heritage')!
          : topicById.get('animated-films')!;
      expect(resolveAnswer(name, topic), name).toBeDefined();
    }

    for (const day of days.filter((candidate) => candidate.date > '2026-12-26')) for (const round of day.rounds) {
      if (!['animals-general', 'heritage', 'sports-general', 'animated-films'].includes(round.topicId)) continue;
      const topic = topicById.get(round.topicId)!;
      expect(round.requiredTraitIds.every((id) => topic.answers.filter((answer) => answer.facts[id]).length >= 4), `${day.date} ${round.id} trait pool`).toBe(true);
      expect(topic.answers.filter((answer) => round.requiredTraitIds.some((id) => answer.facts[id])).length, `${day.date} ${round.id} qualifying entities`).toBeGreaterThanOrEqual(20);
      if (topic.id !== 'animated-films') expect(topic.answers.some((answer) => !round.requiredTraitIds.some((id) => answer.facts[id])), `${day.date} ${round.id} neutral`).toBe(true);
    }
  });

  it('expands the thin sports, object, film and animal banks with sourced canonical choices', () => {
    const expected = [
      ['animals-general', 43, ['Goat','Duck','Bullfrog','Salmon']],
      ['everyday-objects', 53, ['Laptop computer','Mug','Motorcycle']],
      ['sports-general', 34, ['Netball','Squash','Padel','Canoe sprint']],
      ['animated-films', 27, ['Inside Out','Up','Encanto']],
    ] as const;
    for (const [topicId, minimum, examples] of expected) {
      const topic = topicById.get(topicId)!;
      expect(topic.answers.length, topicId).toBeGreaterThanOrEqual(minimum);
      for (const example of examples) expect(resolveAnswer(example, topic), `${topicId}: ${example}`).toBeDefined();
      expect(topic.answers.every((answer) => Object.values(answer.facts).every((fact) => /^https:\/\//.test(fact.source))), `${topicId} sources`).toBe(true);
    }
  });

  it('checks candidate counts against each scheduled thin-topic prompt', () => {
    for (const day of days.filter((candidate) => candidate.date > '2026-12-26')) for (const round of day.rounds) {
      if (!['animals-general','everyday-objects','sports-general','animated-films'].includes(round.topicId)) continue;
      const topic = topicById.get(round.topicId)!;
      const relative = questionAnswerIndex(topic, round);
      for (const traitId of round.requiredTraitIds) expect(relative.get(traitId)?.length, `${day.date} ${round.id} ${traitId}`).toBeGreaterThanOrEqual(5);
      const qualifying = topic.answers.filter((answer) => round.requiredTraitIds.some((traitId) => Boolean(answer.facts[traitId])));
      expect(qualifying.length, `${day.date} ${round.id} qualifying choices`).toBeGreaterThanOrEqual(20);
      if (topic.id !== 'animated-films') expect(topic.answers.some((answer) => !round.requiredTraitIds.some((traitId) => answer.facts[traitId])), `${day.date} ${round.id} neutral distractor`).toBe(true);
    }
  });

  it('validates distinct topics, broad banks and a neutral answer in every scheduled round', () => {
    for (const day of days) {
      expect(day.rounds).toHaveLength(3);
      expect(new Set(day.rounds.map((item) => item.topicId)).size).toBe(3);
      for (const scheduledRound of day.rounds) {
        const topic = topicById.get(scheduledRound.topicId)!;
        expect(topic.answers.length).toBeGreaterThanOrEqual(9);
        if (topic.id !== 'animated-films') expect(topic.answers.some((answer) => !scheduledRound.requiredTraitIds.some((id) => answer.facts[id]))).toBe(true);
        let solutions = 0;
        if (topic.answers.length > 50) continue;
        for (let first = 0; first < topic.answers.length; first += 1) {
          for (let second = first + 1; second < topic.answers.length; second += 1) {
            for (let third = second + 1; third < topic.answers.length; third += 1) {
              const trio = [topic.answers[first], topic.answers[second], topic.answers[third]];
              const traits = new Set(trio.flatMap((answer) => Object.keys(answer.facts)));
              if (scheduledRound.requiredTraitIds.every((id) => traits.has(id))) solutions += 1;
            }
          }
        }
        expect(solutions, `${day.date} ${scheduledRound.id}`).toBeGreaterThan(1);
      }
    }
  });
});
