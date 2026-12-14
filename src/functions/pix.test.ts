import { describe, expect, it } from "vitest";
import {
  calculateCrc16Ccitt,
  generatePixPayload,
  sanitizePixText,
  sanitizePixTxId,
} from "./pix";

/** Faz o parse TLV EMV validando integridade de comprimentos em bytes e estrutura completa. */
function parseEmvTlv(payload: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let cursor = 0;

  while (cursor < payload.length) {
    const id = payload.slice(cursor, cursor + 2);
    const lengthStr = payload.slice(cursor + 2, cursor + 4);
    expect(lengthStr).toMatch(/^\d{2}$/);

    const length = Number.parseInt(lengthStr, 10);
    const value = payload.slice(cursor + 4, cursor + 4 + length);
    expect(value.length).toBe(length);
    // Garante ASCII puro (1 caractere === 1 byte UTF-8)
    expect(new TextEncoder().encode(value).length).toBe(length);

    fields[id] = value;
    cursor += 4 + length;
  }

  expect(cursor).toBe(payload.length);
  return fields;
}

describe("PIX BR Code (EMV QRCPS-MPM / BCB)", () => {
  it("calcula CRC-16/CCITT-FALSE corretamente para o vetor padrão 123456789", () => {
    expect(calculateCrc16Ccitt("123456789")).toBe("29B1");
  });

  it("gera payload estritamente ASCII com GUI em minúsculas e CRC válido para descrições com acentos e símbolos", () => {
    const payload = generatePixPayload({
      key: "exodoairsoft@gmail.com",
      name: "Êxodo Airsoft",
      city: "SALVADOR",
      value: 60,
      message: "Matrícula · Êxodo Airsoft",
      transactionId: "68d67d4d0008bced0bd6",
    });

    // Todo o payload deve ser estritamente ASCII
    expect(/^[\x20-\x7E]+$/.test(payload)).toBe(true);

    const root = parseEmvTlv(payload);
    expect(root["00"]).toBe("01");
    expect(root["52"]).toBe("0000");
    expect(root["53"]).toBe("986");
    expect(root["54"]).toBe("60.00");
    expect(root["58"]).toBe("BR");
    expect(root["59"]).toBe("EXODO AIRSOFT");
    expect(root["60"]).toBe("SALVADOR");

    // Campo 26 (Merchant Account Information)
    const merchant = parseEmvTlv(root["26"]!);
    expect(merchant["00"]).toBe("br.gov.bcb.pix");
    expect(merchant["01"]).toBe("exodoairsoft@gmail.com");
    expect(merchant["02"]).toBe("Matricula Exodo Airsoft");
    expect(root["26"]!.length).toBeLessThanOrEqual(99);

    // Campo 62 (Additional Data Field Template)
    const additional = parseEmvTlv(root["62"]!);
    expect(additional["05"]).toBe("68d67d4d0008bced0bd6");

    // Validação do CRC-16 (campo 63)
    const payloadWithoutCrc = payload.slice(0, -4);
    expect(root["63"]).toBe(calculateCrc16Ccitt(payloadWithoutCrc));
  });

  it("nunca excede 99 caracteres no campo 26 mesmo com descrição muito longa", () => {
    const payload = generatePixPayload({
      key: "exodoairsoft@gmail.com",
      name: "Êxodo Airsoft",
      city: "SALVADOR",
      value: 150.5,
      message:
        "Inscrição Torneio: Campeonato Estadual de Airsoft 2026 - Etapa Salvador com Equipes Convidadas e Premiação Especial",
    });

    const root = parseEmvTlv(payload);
    expect(root["26"]!.length).toBeLessThanOrEqual(99);

    const merchant = parseEmvTlv(root["26"]!);
    expect(merchant["00"]).toBe("br.gov.bcb.pix");
    expect(merchant["01"]).toBe("exodoairsoft@gmail.com");
    expect(merchant["02"]!.length).toBeGreaterThan(0);
    expect(root["54"]).toBe("150.50");
  });

  it("sanitiza txid removendo caracteres inválidos e usando *** quando ausente ou vazio", () => {
    expect(sanitizePixTxId(undefined)).toBe("***");
    expect(sanitizePixTxId("")).toBe("***");
    expect(sanitizePixTxId("---___")).toBe("***");
    expect(sanitizePixTxId("pay_123-abc!@#")).toBe("pay123abc");
    expect(sanitizePixTxId("a".repeat(40)).length).toBe(25);
  });

  it("omite o campo 54 quando o valor for 0 ou não informado", () => {
    const payload = generatePixPayload({
      key: "exodoairsoft@gmail.com",
      name: "Êxodo Airsoft",
      city: "SALVADOR",
      value: 0,
      message: "Contribuição: Meta do Campo",
    });

    const root = parseEmvTlv(payload);
    expect(root["54"]).toBeUndefined();

    const additional = parseEmvTlv(root["62"]!);
    expect(additional["05"]).toBe("***");
  });

  it("sanitiza textos removendo acentos e pontuação incompatível", () => {
    expect(sanitizePixText("Contribuição: Rádios Táticos!", 50)).toBe(
      "Contribuicao Radios Taticos",
    );
    expect(sanitizePixText("Êxodo Airsoft - BA", 25, true)).toBe("Exodo Airsoft BA");
  });

  it("lança erro quando a chave PIX não estiver configurada", () => {
    expect(() =>
      generatePixPayload({
        key: "   ",
        name: "Êxodo Airsoft",
        city: "SALVADOR",
      }),
    ).toThrow("Chave PIX não configurada.");
  });
});
