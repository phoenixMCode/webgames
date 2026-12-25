import attributesData from '../../../content/collector/v1/attributes.json';
import entitiesData from '../../../content/collector/v1/entities.json';
import puzzlesData from '../../../content/collector/v1/puzzles.json';
import type { Attribute, Entity, Puzzle } from '../../types';

export const attributes = attributesData as Attribute[];
export const entities = entitiesData as unknown as Entity[];
export const puzzles = puzzlesData as Puzzle[];

export function coveredAttributeIds(entityIds: string[]): Set<string> {
  const covered = new Set<string>();
  for (const entityId of entityIds) {
    const entity = entities.find((candidate) => candidate.id === entityId);
    if (entity) Object.keys(entity.facts).forEach((attributeId) => covered.add(attributeId));
  }
  return covered;
}

export function missingAttributeIds(entityIds: string[], requiredAttributeIds: string[]): string[] {
  const covered = coveredAttributeIds(entityIds);
  return requiredAttributeIds.filter((attributeId) => !covered.has(attributeId));
}

export function trioKey(entityIds: string[]): string {
  return [...entityIds].sort().join(':');
}

export function puzzleForUtcDate(date: string): Puzzle | undefined {
  return puzzles.find((puzzle) => puzzle.date === date);
}

export function displayUtcDate(date: string, options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00.000Z`));
}
