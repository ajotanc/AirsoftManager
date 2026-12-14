const PIX_GUI = "br.gov.bcb.pix";
const MAX_MERCHANT_ACCOUNT_LENGTH = 99;
const MAX_MERCHANT_NAME_LENGTH = 25;
const MAX_MERCHANT_CITY_LENGTH = 15;
const MAX_MESSAGE_LENGTH = 72;
const MAX_TXID_LENGTH = 25;
const DEFAULT_TXID = "***";

export interface PixPayloadParams {
  key: string;
  name: string;
  city: string;
  value?: number;
  message?: string;
  transactionId?: string;
}

/**
 * Remove acentos e caracteres não-ASCII para garantir compatibilidade com o padrão EMV/BR Code
 * em todos os aplicativos bancários (evitando divergência entre tamanho de string e bytes UTF-8).
 */
export function sanitizePixText(
  text: string | undefined | null,
  maxLength: number,
  onlyAlphanumeric: boolean = false,
): string {
  if (!text || maxLength <= 0) return "";

  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const cleaned = onlyAlphanumeric
    ? normalized.replace(/[^a-zA-Z0-9 ]/g, " ")
    : normalized.replace(/[^a-zA-Z0-9 .,/-]/g, " ");

  return cleaned.replace(/\s+/g, " ").trim().slice(0, maxLength).trim();
}

/**
 * Normaliza o txid (campo 62.05) conforme o Manual de Padrões para Iniciação do Pix:
 * apenas caracteres alfanuméricos ASCII (1 a 25) ou "***" para QR Code estático.
 */
export function sanitizePixTxId(transactionId?: string | null): string {
  if (!transactionId) return DEFAULT_TXID;

  const trimmed = transactionId.trim();
  if (trimmed === DEFAULT_TXID) return DEFAULT_TXID;

  const cleaned = trimmed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, MAX_TXID_LENGTH);

  return cleaned.length > 0 ? cleaned : DEFAULT_TXID;
}

/**
 * Formata um campo TLV (Tag-Length-Value) no padrão EMV QRCPS-MPM.
 */
export function formatEmvField(id: string, value: string): string {
  if (value.length > MAX_MERCHANT_ACCOUNT_LENGTH) {
    throw new Error(`Campo EMV ${id} excede o limite de ${MAX_MERCHANT_ACCOUNT_LENGTH} caracteres.`);
  }

  const length = String(value.length).padStart(2, "0");
  return `${id}${length}${value}`;
}

/**
 * Calcula o CRC-16/CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF) exigido no campo 63 do BR Code.
 */
export function calculateCrc16Ccitt(payload: string): string {
  let crc = 0xffff;

  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;

    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Gera o payload PIX Copia e Cola (BR Code estático) estritamente compatível com o padrão do Banco Central.
 */
export function generatePixPayload({
  key,
  name,
  city,
  value,
  message,
  transactionId,
}: PixPayloadParams): string {
  const cleanKey = (key || "").trim();
  if (!cleanKey) {
    throw new Error("Chave PIX não configurada.");
  }

  const guiField = formatEmvField("00", PIX_GUI);
  const keyField = formatEmvField("01", cleanKey);
  const baseMerchantInfo = `${guiField}${keyField}`;

  // Garante que o campo 26 inteiro nunca ultrapasse 99 caracteres (limite de 2 dígitos do TLV)
  const availableMessageLength = Math.min(
    MAX_MESSAGE_LENGTH,
    MAX_MERCHANT_ACCOUNT_LENGTH - baseMerchantInfo.length - 4,
  );
  const cleanMessage = sanitizePixText(message, availableMessageLength);
  const merchantAccountInfo = cleanMessage
    ? `${baseMerchantInfo}${formatEmvField("02", cleanMessage)}`
    : baseMerchantInfo;

  const merchantName =
    sanitizePixText(name, MAX_MERCHANT_NAME_LENGTH, true).toUpperCase() || "RECEBEDOR";
  const merchantCity =
    sanitizePixText(city, MAX_MERCHANT_CITY_LENGTH, true).toUpperCase() || "SALVADOR";
  const txId = sanitizePixTxId(transactionId);

  const fields: string[] = [
    formatEmvField("00", "01"),
    formatEmvField("26", merchantAccountInfo),
    formatEmvField("52", "0000"),
    formatEmvField("53", "986"),
  ];

  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    fields.push(formatEmvField("54", value.toFixed(2)));
  }

  fields.push(
    formatEmvField("58", "BR"),
    formatEmvField("59", merchantName),
    formatEmvField("60", merchantCity),
    formatEmvField("62", formatEmvField("05", txId)),
  );

  const payloadWithoutCrc = `${fields.join("")}6304`;
  const crc = calculateCrc16Ccitt(payloadWithoutCrc);

  return `${payloadWithoutCrc}${crc}`;
}
