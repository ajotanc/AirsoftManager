import { beforeEach, describe, expect, it, vi } from "vitest";

const callAction = vi.fn();
vi.mock("@/services/action", () => ({ callAction }));

const subscription = { endpoint: "e", toJSON: () => ({ endpoint: "e" }), unsubscribe: vi.fn() };
let current: typeof subscription | null = null;
const pushManager = { getSubscription: async () => current, subscribe: async () => (current = subscription) };

const load = async () => {
  vi.resetModules();
  vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "chave");
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: async () => "granted" });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => ({ pushManager }), ready: Promise.resolve({ pushManager }) } });
  return (await import("./usePush")).usePush();
};

describe("usePush", () => {
  beforeEach(() => {
    current = null;
    localStorage.clear();
    callAction.mockReset();
  });

  it("reinscreve na entrada quem já permitiu, mas não quem desligou no switch", async () => {
    const push = await load();
    await push.askOnEntry();
    expect(push.enabled.value).toBe(true);
    await push.toggle(false);
    current = null;
    await push.askOnEntry();
    expect(push.enabled.value).toBe(false);
  });

  it("avisa quando o pedido de permissão fica sem resposta", async () => {
    const push = await load();
    vi.stubGlobal("Notification", { permission: "default", requestPermission: () => new Promise(() => {}) });
    vi.useFakeTimers();
    const result = push.toggle(true);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await result).toBe(false);
    expect(push.enabled.value).toBe(false);
    vi.useRealTimers();
  });

  it("o switch continua ligado quando o servidor falha ao salvar", async () => {
    const push = await load();
    current = subscription;
    callAction.mockRejectedValue(new Error("502"));
    await expect(push.sync()).rejects.toThrow("502");
    expect(push.enabled.value).toBe(true);
  });
});
