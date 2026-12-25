export type Trait = { id: string; label: string };
export type Fact = { text: string; source: string };
export type Answer = { id: string; canonical: string; aliases: string[]; facts: Record<string, Fact> };
export type Topic = { id: string; category: string; answerType: string; traits: Trait[]; answers: Answer[] };
export type Round = { id: string; topicId: string; title: string; prompt: string; requiredTraitIds: string[] };
export type Day = { date: string; rounds: Round[] };
export type RoundProgress = {
  attempts: number;
  solved: boolean;
  triedSets: string[];
  answerIds: string[];
  matchedTraitIds: string[];
  missingTraitIds: string[];
};
export type DailyProgress = { version: 2; days: Record<string, Record<string, RoundProgress>> };
