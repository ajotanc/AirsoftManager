// Qual função do servidor (functions/<id>) atende cada ação. src/constants/functions.parity.test.ts confere com o que cada uma registra.
const BY_PREFIX: Record<string, string> = {
  school: "school",
  operator: "operators", role: "operators", rating: "operators", arsenal: "operators", progress: "operators", row: "operators",
  payment: "finance", benefit: "finance",
  event: "events", guest: "events", schedule: "events", carpool: "events", tournament: "events", feedback: "events",
  push: "notifications",
};
const BY_ACTION: Record<string, string> = { "broadcast.generate": "ai", "broadcast.notify": "notifications" };

export const functionOf = (action: string): string => {
  const id = BY_ACTION[action] ?? BY_PREFIX[action.split(".")[0]!];
  if (!id) throw new Error(`Ação sem função no servidor: ${action}`);
  return id;
};
