import { TEAM_NAME } from "@/constants/airsoft";

/** Versão dos Termos de Uso e da Política de Privacidade. Mudou o texto de forma relevante? Atualize a data e a versão: o aceite registra esta versão. */
export const LEGAL_VERSION = "2026-11-10";
export const LEGAL_UPDATED_AT = "10 de novembro de 2026";

/** Controlador dos dados: a equipe. O contato vem de VITE_CONTACT_EMAIL; sem ele, a política manda usar o canal da equipe no app. */
export const LEGAL_CONTROLLER = TEAM_NAME;
export const LEGAL_CONTACT_EMAIL: string = import.meta.env.VITE_CONTACT_EMAIL || "";

export interface ILegalSection {
  id: string;
  title: string;
  paragraphs?: string[];
  items?: string[];
}
