export type PlayerColor =
  | "red" | "cyan" | "blue" | "yellow"
  | "orange" | "purple" | "pink" | "lime";

export type GameStatus =
  | "lobby"
  | "playing"
  | "meeting_intro"
  | "meeting"
  | "ejection"
  | "finished";

export interface PublicPlayer {
  name: string;
  color: PlayerColor;
  alive: boolean;
  role?: "crew" | "imposter";
}

export interface VoteSummary {
  tally: Record<string, number>;
  ejected: string | null;
  isTie: boolean;
  votedBy: string[]; // List of names who have already voted
  detailedVotes?: { voter: string; target: string | "skip" }[]; // For the big reveal
}

export interface PublicDisplayDoc {
  code: string;
  status: GameStatus;
  players: PublicPlayer[];
  taskProgress: {
    completed: number;
    total: number;
  };
  meetingIntroEndsAt: string | null;
  meetingEndsAt: string | null;
  voteSummary: VoteSummary | null;
  lastEjectedPlayerName: string | null;
  lastEjectedWasImposter: boolean | null;
  winner: "crew" | "imposter" | null;
  winners?: { name: string; color: PlayerColor }[];
  headline: string;
  subheadline: string;
  updatedAt: string;
}
