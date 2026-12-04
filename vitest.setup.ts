// pdfjs-dist (importado por @/functions/utils) exige DOMMatrix, que o jsdom não tem.
if (!("DOMMatrix" in globalThis)) (globalThis as Record<string, unknown>).DOMMatrix = class {};
