import { ref } from "vue";
import { callAction } from "@/services/action";

const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/** No iPhone só existe com o app instalado na tela de início. */
// quem desligou no switch não é inscrito de novo sozinho (sair da conta não conta)
const OPT_OUT = "push_off";

const supported = () => !!PUBLIC_KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// no celular o pedido de permissão ou o service worker podem nunca responder, e o switch ficava mudo
const within = <T>(promise: Promise<T>, fallback?: T) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => (fallback === undefined ? reject(new Error("O aparelho não respondeu.")) : resolve(fallback)), 15_000);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const registration = async () => {
  // no desenvolvimento o PWA não gera service worker: registra só o do push
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/push-sw.js");
  return within(navigator.serviceWorker.ready);
};

const currentSubscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

/** Antes de sair da conta: o aparelho deixa de receber os avisos de quem saiu. */
export const releasePush = async () => {
  if (!supported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await callAction("push.unsubscribe", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
};

// compartilhados: o pedido feito na entrada aparece no switch do sino
const enabled = ref(false);
const blocked = ref(supported() && Notification.permission === "denied");

export function usePush() {
  const save = (subscription: PushSubscription) => callAction("push.subscribe", subscription.toJSON());

  /** Lê o estado do aparelho e, se já está inscrito, garante que a inscrição está em nome de quem está logado. */
  const sync = async () => {
    if (!supported()) return;
    const subscription = Notification.permission === "granted" ? await currentSubscription() : null;
    // o switch mostra o aparelho: uma falha do servidor ao salvar não o apaga
    enabled.value = !!subscription;
    if (subscription) await save(subscription);
  };

  /** Devolve false quando o aparelho não deu a permissão (o pedido foi fechado ou nem apareceu). */
  const toggle = async (on: boolean) => {
    if (!on) {
      await releasePush();
      localStorage.setItem(OPT_OUT, "1");
      enabled.value = false;
      return true;
    }
    localStorage.removeItem(OPT_OUT);
    const permission = await within<NotificationPermission>(Notification.requestPermission(), "default");
    blocked.value = permission === "denied";
    if (permission !== "granted") return false;
    const worker = await registration();
    await save(await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY }));
    enabled.value = true;
    return true;
  };

  /**
   * Ativa os avisos já na entrada: pede a permissão e, em quem já permitiu (e não desligou), refaz a inscrição perdida ao sair da conta.
   * iPhone e Firefox só mostram o pedido depois de um toque: tenta de novo no primeiro.
   */
  const askOnEntry = async () => {
    if (!supported() || Notification.permission === "denied" || localStorage.getItem(OPT_OUT)) return;
    const ask = () => toggle(true).catch((error) => console.error("Não foi possível ativar os avisos.", error));
    await ask();
    if (Notification.permission === "default") window.addEventListener("click", ask, { once: true });
  };

  return { supported: supported(), enabled, blocked, sync, toggle, askOnEntry };
}
