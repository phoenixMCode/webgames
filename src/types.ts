export type Attribute = {
  id: string;
  label: string;
  group: string;
};

export type Fact = {
  text: string;
  source: string;
};

export type Entity = {
  id: string;
  name: string;
  image: string;
  facts: Record<string, Fact>;
};

export type Puzzle = {
  id: string;
  date: string;
  title: string;
  requiredAttributeIds: string[];
};

export type PuzzleProgress = {
  attempts: number;
  solved: boolean;
  submittedSets: string[];
  solutionIds: string[];
  lastMissingAttributeIds: string[];
};

export type SavedProgress = {
  version: 1;
  puzzles: Record<string, PuzzleProgress>;
};
