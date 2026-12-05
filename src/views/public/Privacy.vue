<template>
  <LegalDocument id="privacy" title="Política de Privacidade" :sections="sections" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import LegalDocument from "@/components/legal/LegalDocument.vue";
import { LEGAL_CONTACT_EMAIL, LEGAL_CONTROLLER, type ILegalSection } from "@/constants/legal";

const contact = LEGAL_CONTACT_EMAIL
  ? `pelo e-mail ${LEGAL_CONTACT_EMAIL}`
  : "pelo canal de contato da equipe no aplicativo (fale com a diretoria)";

const sections = computed<ILegalSection[]>(() => [
  {
    id: "controlador",
    title: "Quem é o responsável pelos seus dados",
    paragraphs: [
      `O controlador dos dados tratados neste aplicativo é a equipe ${LEGAL_CONTROLLER}. O aplicativo serve para gerir a equipe: cadastro de operadores e convidados, arsenal e loadout, eventos e caronas, escola tática, torneios, cronogramas e a parte financeira.`,
      `Para falar sobre seus dados, use o contato do responsável: ${contact}.`,
    ],
  },
  {
    id: "dados",
    title: "Quais dados coletamos e para quê",
    paragraphs: ["Coletamos só o necessário para cada função. Nada é coletado para uso futuro."],
    items: [
      "Conta: nome, e-mail e senha. A senha é guardada de forma protegida (hash) e nunca é lida pela equipe. Finalidade: criar e proteger o seu acesso.",
      "Perfil de operador: codinome, CPF, RG, data de nascimento, nome dos pais, telefone, endereço, tamanho de camisa, Instagram, profissão e disponibilidade. Finalidade: identificar o operador, comunicar-se com ele e cumprir as exigências da modalidade.",
      "Dados de saúde (sensíveis): tipo sanguíneo, plano de saúde, alergias, medicamentos de uso contínuo, doação de sangue e contato de emergência. Finalidade: prestar socorro rápido e adequado nos treinos e jogos.",
      "Foto de perfil e imagens enviadas por você (comprovantes, notas fiscais e fotos do equipamento). Finalidade: identificação e gestão do arsenal e dos pagamentos.",
      "Atividade esportiva: arsenal, loadout, veículos e caronas, presenças em eventos, provas da escola, avaliações entre operadores, XP e insígnias, inscrições em torneios. Finalidade: gestão da equipe e da gamificação.",
      "Financeiro: cobranças, valores, datas e comprovantes de pagamento. Finalidade: gestão financeira da equipe.",
      "Localização: no mapa tático, a sua posição e direção são enviadas em tempo real aos aparelhos da equipe que estão conectados (conexão direta entre aparelhos) enquanto você transmite, e não ficam gravadas no banco de dados. Gravamos apenas se você está online e a hora da última atividade. Finalidade: coordenação da equipe durante o jogo.",
      "Notificações: os avisos enviados a você e, se você permitir, o identificador técnico do aparelho para entregá-los. Finalidade: avisar sobre eventos, pagamentos, aniversários e comunicados. Você desativa no sino do painel.",
      "Convidados: nome, codinome, telefone, equipe de origem e quem convidou. Finalidade: controle de acesso e segurança nos eventos.",
    ],
  },
  {
    id: "bases",
    title: "Em que bases legais tratamos os dados",
    items: [
      "Execução do vínculo com a equipe e dos procedimentos para participar dela (LGPD, art. 7º, V): conta, perfil, atividade esportiva e financeiro.",
      "Consentimento (art. 7º, I e art. 11, I): dados de saúde, localização e uso de imagem. Você pode revogá-lo a qualquer momento, sem prejuízo do que já foi feito.",
      "Proteção da vida ou da incolumidade física (art. 11, II, e): uso da ficha de emergência para socorro em caso de acidente.",
      "Cumprimento de obrigação legal (art. 7º, II): guarda de registros financeiros pelo prazo da lei.",
    ],
  },
  {
    id: "compartilhamento",
    title: "Com quem compartilhamos",
    paragraphs: [
      "Dentro da equipe, cada pessoa vê o que o seu papel exige. Os dados pessoais completos (CPF, endereço, saúde) ficam disponíveis apenas para a gestão e para a ficha de emergência, que exige login.",
      "Para o aplicativo funcionar, usamos prestadores (operadores de dados), que só tratam os dados para essa finalidade:",
    ],
    items: [
      "Appwrite (Appwrite Cloud, região da Alemanha): login, banco de dados e arquivos.",
      "Netlify: hospedagem do site.",
      "Esri (ArcGIS): imagens de satélite do mapa tático; a consulta ao mapa envia o seu endereço IP.",
      "Google: mapa incorporado da página inicial e, apenas para administradores, geração de textos de comunicados, que recebe o nome ou codinome do operador citado.",
      "Serviço de notificações do seu navegador (Google, Apple, Mozilla ou Microsoft): entrega os avisos no aparelho, se você os ativar.",
      "Servidor de sinalização do mapa tático (P2P): apenas para conectar os aparelhos entre si.",
    ],
  },
  {
    id: "transferencia",
    title: "Transferência para outros países",
    paragraphs: [
      "Alguns prestadores ficam fora do Brasil (Alemanha e Estados Unidos). Contamos com as garantias contratuais e de segurança deles para que a proteção seja compatível com a LGPD (art. 33).",
    ],
  },
  {
    id: "retencao",
    title: "Por quanto tempo guardamos",
    items: [
      "Enquanto você tiver vínculo ativo com a equipe.",
      "Depois do desligamento, removemos ou anonimizamos os dados cadastrais, esportivos e de saúde em até 6 meses.",
      "Registros financeiros ficam guardados por 5 anos, para cumprir a lei.",
      "A posição do mapa tático não é guardada; o indicador de online e a hora da última atividade são sobrescritos a cada atualização.",
    ],
  },
  {
    id: "direitos",
    title: "Seus direitos",
    paragraphs: [
      `Você pode pedir, a qualquer momento, ${contact}: confirmação de que tratamos seus dados, acesso, correção, anonimização, bloqueio ou eliminação de dados desnecessários, portabilidade, informação sobre com quem compartilhamos, e a revogação do consentimento (LGPD, art. 18). Respondemos em até 15 dias.`,
      "Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
    ],
  },
  {
    id: "seguranca",
    title: "Como protegemos",
    paragraphs: [
      "Usamos conexão segura (HTTPS), controle de acesso por papel, permissões no banco de dados e senhas protegidas. Nenhuma chave de acesso fica no aplicativo. Nenhum sistema é totalmente imune a falhas; se houver incidente que possa causar dano relevante, avisaremos você e a ANPD, como a lei exige.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies e armazenamento no aparelho",
    paragraphs: [
      "Usamos apenas o que é estritamente necessário: a sessão de login, o cache do aplicativo instalável (PWA) para funcionar com sinal fraco e preferências da tela. Não usamos cookies de análise, de publicidade nem rastreadores de terceiros, e por isso não há banner de cookies. Fontes e ícones são servidos pelo próprio aplicativo.",
    ],
  },
  {
    id: "menores",
    title: "Menores de idade",
    paragraphs: [
      "A prática exige maioridade. Adolescentes de 14 a 17 anos só participam acompanhados do responsável legal, que deve concordar com esta política em nome do adolescente.",
    ],
  },
  {
    id: "mudancas",
    title: "Mudanças nesta política",
    paragraphs: [
      "Quando houver mudança relevante, atualizamos a data e a versão no topo e pedimos um novo aceite. A versão que você aceitou fica registrada no seu cadastro.",
    ],
  },
]);
</script>
