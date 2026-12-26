export type Trait = { id: string; label: string };
export type Fact = { text: string; source: string };
export type Answer = { id: string; canonical: string; aliases: string[]; facts: Record<string, Fact> };
export type Topic = { id: string; category: string; answerType: string; traits: Trait[]; answers: Answer[] };
export type Round = { id: string; topicId: string; title: string; prompt: string; requiredTraitIds: string[] };
export type Day = { date: string; rounds: Round[] };
export type RoundProgress = {
  submitted: boolean;
  score: number;
  answerIds: string[];
  matchedTraitIds: string[];
  missingTraitIds: string[];
  deadlineAt?: number;
  draftInputs?: string[];
};
export type DailyProgress = { version: 3; days: Record<string, Record<string, RoundProgress>> };
