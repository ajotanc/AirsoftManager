// Comunicados de WhatsApp gerados pelo Gemini. Só quem tem a capacidade broadcast.generate; a chave do Gemini fica na variável secreta GEMINI_API_KEY da função.
import { hasCapability } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });

export const buildPrompts = ({ promptType, operatorName, codename, extraContext, asNotification }, { teamName, teamMotto, dueDate }) => {
  const short = `Você escreve notificações de celular do time de Airsoft ${teamName}, com o lema "${teamMotto}". Responda só com o texto: UMA frase de no máximo 70 caracteres (o celular corta o resto), tom tático e motivador, no máximo 1 emoji, sem formatação (sem asteriscos, sublinhados, links ou aspas). Nunca escreva o nome do time (o aviso já mostra quem enviou) nem o lema.`;
  const system = asNotification ? short : `Você é o assistente tático do time de ${teamName}, com o lema "${teamMotto}". Crie mensagens vibrantes, dinâmicas e motivacionais em tom militar/tático de Airsoft para grupos de WhatsApp. Lembre-se do lema "${teamMotto}".
Use a formatação nativa do WhatsApp da seguinte forma:
- Use *negrito* para títulos, nomes e destaques (*CONVOCAÇÃO*, *ALERTA TÁTICO*).
- Use _itálico_ para lemas, frases de efeito e observações (_Honra, Lealdade e Missão_).
- Use bastante emojis táticos e expressivos de Airsoft/Militar (🪖, 🎯, 🚨, 🎂, 💳, ⚡, 💪, 🛡️, 🎖️, ⚔️, 📜, 🏆, 🔥, 📻, 🚩, 🦅, 👊, ⏱️, 🤝).
NÃO utilize blocos de código (\`\`\`) e NÃO utilize marcadores de citação (>). Mantenha o texto direto, motivador e com no máximo 2 a 3 parágrafos. Não inclua aspas externas no início e fim da resposta.`;

  const prompts = {
    school_reminder: `Crie uma convocação curta e empolgante para que todos os operadores realizem a avaliação semestral da Escola ${teamName} e fiquem em dia com as regras táticas.`,
    recovery_reminder: 'Crie um comunicado de alerta tático urgente convocando os operadores que estão em Modo Recuperação a realizarem a Prova de Recuperação para liberar o acesso ao sistema.',
    birthday_reminder: `Crie uma homenagem de feliz aniversário muito animada e tática de Airsoft para o operador ${codename || operatorName || 'Guerreiro'}, desejando muitos combates, honra, vida longa e vitórias.`,
    monthly_fee_reminder: `Crie um lembrete tático motivacional avisando a equipe sobre o vencimento da mensalidade do time no dia ${dueDate}. Incentive o pagamento pontual com honra e espírito de equipe.`,
  };
  const user = prompts[promptType] ?? (String(extraContext ?? '').slice(0, 1000) || 'Crie um comunicado motivacional de alinhamento, união, lealdade e respeito para a equipe de Airsoft.');
  return `${system}\n\n${user}`;
};

/** O Gemini pode dividir a resposta em vários pedaços (já cortou no meio do nome da equipe): junta todos. */
export const textOf = (data) => (data?.candidates?.[0]?.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? '').join('').trim();

/** broadcast.generate: devolve o texto do comunicado. Se o Gemini falhar, o app usa o texto-modelo dele. */
export async function generateBroadcast({ api, userId, payload }) {
  if (!(await hasCapability(api, userId, 'broadcast.generate'))) return fail(403, 'forbidden', 'Você não tem permissão para esta ação.');
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail(500, 'not_configured', 'Gemini API Key não configurada no servidor.');

  const text = buildPrompts(payload ?? {}, { teamName: process.env.TEAM_NAME, teamMotto: process.env.TEAM_MOTTO, dueDate: process.env.DUE_DATE });
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
  });
  if (!response.ok) return fail(502, 'gemini_error', 'O Gemini não respondeu agora.');

  const data = await response.json();
  return { status: 200, body: { ok: true, text: textOf(data) } };
}
