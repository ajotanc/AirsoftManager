<template>
  <LegalDocument id="terms" title="Termos de Uso" :sections="sections" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import LegalDocument from "@/components/legal/LegalDocument.vue";
import { LEGAL_CONTACT_EMAIL, LEGAL_CONTROLLER, type ILegalSection } from "@/constants/legal";

const contact = LEGAL_CONTACT_EMAIL ? `pelo e-mail ${LEGAL_CONTACT_EMAIL}` : "pelo canal de contato da equipe no aplicativo";

const sections = computed<ILegalSection[]>(() => [
  {
    id: "aceite",
    title: "Aceite",
    paragraphs: [
      `Ao criar sua conta no aplicativo da ${LEGAL_CONTROLLER}, você declara que leu e concorda com estes Termos e com a Política de Privacidade. Se não concordar, não use o aplicativo.`,
    ],
  },
  {
    id: "servico",
    title: "O que é o aplicativo",
    paragraphs: [
      "É uma ferramenta de gestão da equipe, para uso de operadores, recrutas, visitantes e gestores. Ele reúne cadastro, arsenal e loadout, eventos e caronas, escola tática, torneios, cronogramas, mapa tático e controle financeiro.",
      "O aplicativo é gratuito. Mensalidades, matrículas e inscrições são valores da equipe, informados antes do pagamento, pagos por Pix e confirmados manualmente pela gestão financeira.",
    ],
  },
  {
    id: "conta",
    title: "Conta e elegibilidade",
    items: [
      "Ter 18 anos ou mais. De 14 a 17 anos, só com a companhia e a autorização do responsável legal.",
      "Informar dados verdadeiros e mantê-los atualizados, em especial a ficha de saúde e o contato de emergência.",
      "Manter a senha em sigilo. Tudo o que for feito na sua conta é de sua responsabilidade; avise a equipe se suspeitar de uso indevido.",
      "Cada pessoa tem uma conta. O acesso depende do seu papel (recruta, operador, visitante ou gestor).",
    ],
  },
  {
    id: "uso",
    title: "Como usar",
    items: [
      "Não tentar acessar dados de outras pessoas nem burlar permissões, provas da escola, XP ou pagamentos.",
      "Não enviar conteúdo ilegal, ofensivo ou que viole direitos de terceiros.",
      "Não usar o aplicativo para espionar adversários nem para divulgar táticas internas fora da equipe.",
      "Respeitar as regras de segurança e conduta da equipe e da modalidade (FTA, S.A.R. e RESCOM). O aplicativo não substitui essas regras.",
    ],
  },
  {
    id: "conteudo",
    title: "Conteúdo e imagens",
    paragraphs: [
      "Você mantém a titularidade do que envia (fotos, comprovantes). Ao enviar, autoriza a equipe a usar esse conteúdo dentro do aplicativo para as finalidades descritas na Política de Privacidade. O uso de imagem em divulgação depende do seu consentimento específico, que você pode revogar.",
    ],
  },
  {
    id: "pagamentos",
    title: "Pagamentos e reembolso",
    paragraphs: [
      "O valor, o vencimento e a finalidade de cada cobrança aparecem no aplicativo. O pagamento só é considerado confirmado quando a gestão financeira o confirma.",
      "Para pagamentos feitos à distância, você pode pedir o reembolso em até 7 dias contados do pagamento, desde que o serviço ainda não tenha sido prestado (por exemplo, evento ainda não realizado), conforme o art. 49 do Código de Defesa do Consumidor. Depois disso, a análise é caso a caso. O pedido é feito " + contact + ".",
    ],
  },
  {
    id: "saude",
    title: "Saúde, segurança e o que o aplicativo não é",
    paragraphs: [
      "A ficha de saúde serve para agilizar socorro. Ela não é diagnóstico nem aconselhamento médico, e a equipe não garante o atendimento. O airsoft envolve risco: pratique com o equipamento de proteção obrigatório e dentro das regras. Informações financeiras e de desempenho exibidas no aplicativo não são aconselhamento financeiro ou profissional.",
    ],
  },
  {
    id: "disponibilidade",
    title: "Disponibilidade",
    paragraphs: [
      "Fazemos o possível para o aplicativo funcionar sempre, mas não há garantia de funcionamento ininterrupto. Recursos como o mapa tático dependem de GPS, de internet e do aparelho, e podem falhar em campo.",
    ],
  },
  {
    id: "suspensao",
    title: "Suspensão e encerramento",
    paragraphs: [
      "A equipe pode suspender ou encerrar contas que descumpram estes Termos, o estatuto ou as regras de conduta, conforme o regime disciplinar. Você pode pedir o encerramento da sua conta a qualquer momento; os dados seguem o prazo da Política de Privacidade.",
    ],
  },
  {
    id: "propriedade",
    title: "Propriedade intelectual",
    paragraphs: [
      "O nome, o brasão e o patch da equipe, e o código do aplicativo, pertencem à equipe. Bibliotecas e ícones de terceiros seguem as licenças de seus autores.",
    ],
  },
  {
    id: "responsabilidade",
    title: "Limite de responsabilidade",
    paragraphs: [
      "Dentro do que a lei permite, a equipe não responde por danos decorrentes de uso indevido da conta, de falhas de rede ou de terceiros, nem por incidentes da prática esportiva causados por descumprimento das regras. Isso não afasta direitos que a lei garante ao consumidor.",
    ],
  },
  {
    id: "lei",
    title: "Lei aplicável e mudanças",
    paragraphs: [
      "Aplica-se a lei brasileira. Fica eleito o foro da comarca de Salvador, BA, sem prejuízo do direito do consumidor de ajuizar a ação no seu domicílio.",
      "Quando houver mudança relevante, atualizamos a data e a versão no topo e pedimos um novo aceite.",
    ],
  },
]);
</script>
