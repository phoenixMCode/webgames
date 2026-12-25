import { readFile } from 'node:fs/promises';

const load = (path) => readFile(new URL(path, import.meta.url), 'utf8').then(JSON.parse);
const [attributes, entities, puzzles] = await Promise.all([
  load('../content/collector/v1/attributes.json'),
  load('../content/collector/v1/entities.json'),
  load('../content/collector/v1/puzzles.json'),
]);
const attributeIds = new Set(attributes.map((attribute) => attribute.id));
const entityIds = new Set();
const errors = [];

if (puzzles.length !== 7) errors.push(`expected 7 playtest puzzles, found ${puzzles.length}`);
if (entities.length !== 8) errors.push(`expected 8 planet entities, found ${entities.length}`);

for (const entity of entities) {
  if (entityIds.has(entity.id)) errors.push(`duplicate entity id: ${entity.id}`);
  entityIds.add(entity.id);
  for (const [attributeId, fact] of Object.entries(entity.facts)) {
    if (!attributeIds.has(attributeId)) errors.push(`${entity.id} references unknown attribute ${attributeId}`);
    if (!fact.text?.trim() || !/^https:\/\//.test(fact.source ?? '')) errors.push(`${entity.id}.${attributeId} needs an explanation and HTTPS source`);
  }
}

const dates = new Set();
for (const puzzle of puzzles) {
  if (dates.has(puzzle.date)) errors.push(`duplicate puzzle date: ${puzzle.date}`);
  dates.add(puzzle.date);
  if (puzzle.requiredAttributeIds.length !== 5) errors.push(`${puzzle.id} must require exactly five attributes`);
  for (const attributeId of puzzle.requiredAttributeIds) {
    if (!attributeIds.has(attributeId)) errors.push(`${puzzle.id} references unknown attribute ${attributeId}`);
  }

  let solutions = 0;
  const solutionIds = new Set();
  for (let first = 0; first < entities.length; first += 1) {
    for (let second = first + 1; second < entities.length; second += 1) {
      for (let third = second + 1; third < entities.length; third += 1) {
        const trio = [entities[first], entities[second], entities[third]];
        const covered = new Set(trio.flatMap((entity) => Object.keys(entity.facts)));
        if (puzzle.requiredAttributeIds.every((attributeId) => covered.has(attributeId))) {
          solutions += 1;
          solutionIds.add(trio.map((entity) => entity.name).join(' + '));
        }
      }
    }
  }
  if (solutions === 0) errors.push(`${puzzle.id} has no winning trio`);
  console.log(`${puzzle.date}: ${solutions} winning trios`);
}

const firstPuzzle = puzzles.find((puzzle) => puzzle.date === '2026-12-25');
if (firstPuzzle) {
  const firstCount = (() => {
    let count = 0;
    for (let first = 0; first < entities.length; first += 1) {
      for (let second = first + 1; second < entities.length; second += 1) {
        for (let third = second + 1; third < entities.length; third += 1) {
          const covered = new Set([entities[first], entities[second], entities[third]].flatMap((entity) => Object.keys(entity.facts)));
          if (firstPuzzle.requiredAttributeIds.every((id) => covered.has(id))) count += 1;
        }
      }
    }
    return count;
  })();
  if (firstCount !== 6) errors.push(`acceptance fixture expected 6 winning trios, found ${firstCount}`);
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('Puzzle content is structurally complete and each puzzle is solvable.');
}
