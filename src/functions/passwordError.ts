/** Mensagem em português para a recusa de senha comum do Appwrite; qualquer outro erro devolve `undefined`. */
export const passwordErrorMessage = (error: unknown): string | undefined =>
  (error as Error | undefined)?.message?.includes("commonly used")
    ? "Essa senha é muito comum. Escolha outra, menos previsível."
    : undefined;
