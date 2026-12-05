import { callAction } from '@/services/action';
import { DUE_DATE, TEAM_MOTTO, TEAM_NAME } from '@/constants/airsoft';

export type BroadcastPromptType = 'school_reminder' | 'recovery_reminder' | 'birthday_reminder' | 'monthly_fee_reminder' | 'custom';

export interface GenerateBroadcastParams {
  promptType: BroadcastPromptType;
  operatorName?: string;
  codename?: string;
  operatorId?: string;
  extraContext?: string;
  /** Texto curto, sem formatação nem link, para sair como notificação. */
  asNotification?: boolean;
}

/** Título, destino ao tocar e texto-reserva de cada tipo de comunicado quando vira notificação. */
export const BROADCAST_NOTIFICATION: Record<BroadcastPromptType, { title: string; url: (operatorId?: string) => string; fallback: string }> = {
  school_reminder: { title: "Escola Tática", url: () => "/administrative/school", fallback: "Certificações abertas: faça suas provas e garanta a próxima missão!" },
  recovery_reminder: { title: "Recuperação Tática", url: () => "/administrative/school/recovery", fallback: "Provas em recuperação: regularize para liberar seu acesso." },
  birthday_reminder: { title: "Aniversariante do dia 🎂", url: (operatorId) => (operatorId ? `/happy-birthday/${operatorId}` : "/dashboard"), fallback: "Hoje tem aniversário no time. Deixe seus parabéns!" },
  monthly_fee_reminder: { title: "Mensalidade do time", url: () => "/administrative/finance/payments", fallback: "A mensalidade está chegando. Confira seus pagamentos." },
  custom: { title: "Comunicado do comando", url: () => "/dashboard", fallback: "Há um novo comunicado do comando. Fique atento!" },
};

export const GeminiService = {
  async generateBroadcast(params: GenerateBroadcastParams): Promise<string> {
    if (params.asNotification) {
      try {
        const { text } = await callAction<{ text: string }>('broadcast.generate', params);
        if (text) return text;
      } catch (error) {
        console.warn("Gerador indisponível. Utilizando modelo fallback.", error);
      }
      return BROADCAST_NOTIFICATION[params.promptType].fallback;
    }

    const baseUrl = window.location.origin;

    let linkText = '';

    if (params.promptType === 'school_reminder') {
      linkText = `\n\n🔗 *Acesse para realizar sua prova:*\n${baseUrl}/administrative/school`;
    } else if (params.promptType === 'recovery_reminder') {
      linkText = `\n\n🚨 *Acesse para regularizar na Recuperação:*\n${baseUrl}/administrative/school/recovery`;
    } else if (params.promptType === 'birthday_reminder') {
      const linkUrl = params.operatorId ? `${baseUrl}/happy-birthday/${params.operatorId}` : `${baseUrl}/dashboard`;
      linkText = `\n\n🎂 *Acesse o link:*\n${linkUrl}`;
    } else if (params.promptType === 'monthly_fee_reminder') {
      linkText = `\n\n💳 *Acesse para realizar a prestação de contas e pagamento:*\n${baseUrl}/finance/payments`;
    }

    try {
      const { text } = await callAction<{ text: string }>('broadcast.generate', params);
      if (text) return `${text}${linkText}`;
    } catch (error) {
      console.warn("Gerador indisponível. Utilizando modelo fallback.", error);
    }

    return `${this.getFallbackMessage(params)}${linkText}`;
  },

  getFallbackMessage(params: GenerateBroadcastParams): string {
    const nameStr = params.codename || params.operatorName || 'Operador';

    switch (params.promptType) {
      case 'school_reminder':
        return `🪖 *CONVOCAÇÃO TÁTICA ESCOLA ${TEAM_NAME.toUpperCase()}* 📜🎯\n\nAtenção equipe! O prazo para renovação das certificações semestrais está ativo.\n\n_Mantenha seu conhecimento afiado e garanta seu acesso às próximas missões._ ⚡\n\n⏱️ *Tempo estimado:* 3 a 5 min\n🏆 *Recompensa:* +250 XP por matéria (+750 XP total)`;
      case 'recovery_reminder':
        return `🚨 *ALERTA DE RECUPERAÇÃO TÁTICA* ⚠️⚔️\n\nAtenção Operadores! O período de recuperação da Escola ${TEAM_NAME} está aberto.\n\n_Regularize suas matérias pendentes o quanto antes para liberar seu acesso ao sistema. ${TEAM_MOTTO}!_ 🛡️💪`;
      case 'birthday_reminder':
        return `🎂 *FELIZ ANIVERSÁRIO, OPERADOR ${nameStr.toUpperCase()}!* 🥳🎉\n\nHoje é dia de celebrar mais um ano de vida do nosso irmão de farda *${nameStr}*!\n\n_Que sua jornada seja repleta de honra, saúde, vitórias e muitos combates memoráveis!_ ⚔️🎖️\n\nParabéns, guerreiro! 🎉🪖⚡👊`;
      case 'monthly_fee_reminder':
        return `💳 *LEMBRETE DE MENSALIDADE DA EQUIPE* 💰🛡️\n\nAtenção Operadores! Lembrete do vencimento da mensalidade do time no dia *${DUE_DATE}*.\n\n_Mantenha suas obrigações em dia para podermos investir em melhorias para a nossa equipe!_ 🦅🔥`;
      default:
        return `📢 *COMUNICADO DA COMANDÂNCIA ${TEAM_NAME.toUpperCase()}* 🪖🚩\n\nAtenção operadores, mantenham a disciplina, o equipamento pronto e a prontidão tática para nossas próximas instruções!\n\n_União, lealdade e respeito!_ 💪🛡️⚔️`;
    }
  }
};
