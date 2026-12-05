export const ROUND_SECONDS = 30;
export const ALLY_PENALTY = 5;

export const RANKS = [
  { min: 60, title: "Atirador de elite" },
  { min: 25, title: "Operador" },
  { min: 0, title: "Recruta" },
];

export const rankFor = (score: number) => RANKS.find((rank) => score >= rank.min)!.title;

// a cada 5 acertos seguidos o multiplicador sobe, até x4
export const multiplierFor = (streak: number) => Math.min(4, 1 + Math.floor(streak / 5));
