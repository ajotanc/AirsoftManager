/** Escapa texto para usar dentro de HTML/atributos (título e descrição do evento vêm do banco e entram na página). */
export const esc = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
