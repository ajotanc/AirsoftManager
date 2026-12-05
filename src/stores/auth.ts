
import dayjs from 'dayjs';
import { defineStore } from "pinia";
import { account } from "@/services/appwrite";
import { ID, type Models } from "appwrite";
import {
  isOperatorProfileComplete,
  OperatorService,
  type IOperator,
  type IOperatorDraft,
} from "@/services/operator";
import { PaymentService, type IPayment } from "@/services/payment";
import { DUE_DATE, MONTHLY_FEE, TEAM_NAME } from "@/constants/airsoft";
import { RoleService, type IRole } from "@/services/role";
import { CAPABILITY_KEYS, type Capability } from "@/constants/permissions";
import { SchoolService, type SchoolCategory } from '@/services/school';
import { useSettingsStore } from "@/stores/settings";
import { releasePush } from "@/composables/usePush";

export const useAuthStore = defineStore("auth", {
  state: () => ({
    user: null as Models.User<Models.Preferences> | null,
    operator: {} as IOperator,
    loading: true,
    /** Cargos cadastrados em Configurações (tabela roles): dizem o que cada cargo pode fazer. */
    roles: [] as IRole[],
  }),

  getters: {
    isAuthenticated: (state) => !!state.user,
    isProfileComplete(): boolean {
      return isOperatorProfileComplete(this.operator, this.isVisitor);
    },
    /** Cargo com acesso de visitante (Visitante, Instrutor...): quem diz é o cadastro do cargo. */
    isLimitedRole: (state) => (key?: string): boolean => state.roles.find((role) => role.$id === key)?.limited ?? key === "visitor",
    isVisitor(): boolean {
      return this.isLimitedRole(this.operator?.role);
    },
    isRecruit: (state) => state.operator?.role === "recruit",
    hasArsenal: (state) => (state.operator?.arsenal?.length ?? 0) > 0,
    hasLoadout: (state) => (state.operator?.loadout?.length ?? 0) > 0,
    isActiveOperator: (state) => state.operator && state.operator.status === true,
    canAccessFinance(_state): boolean {
      return this.isActiveOperator || (!this.isRecruit && !this.isActiveOperator);
    },
    isArsenalLocked(): boolean {
      return !this.isProfileComplete;
    },
    isLoadoutLocked(): boolean {
      return !this.isProfileComplete || !this.hasArsenal;
    },
    hasExcessivePendingPayments(state): boolean {
      if (this.isVisitor) return false;
      const settings = useSettingsStore();
      const payments = state.operator?.payments || [];
      const pendingCount = payments.filter(p => p.category === 'monthly_fee' && p.status === 'created').length;
      return pendingCount > settings.maxPendingPayments;
    },
    currentRole: (state): IRole | undefined => state.roles.find((role) => role.$id === state.operator?.role),
    /** O que o cargo atual pode fazer. O Administrador (travado) sempre pode tudo. Sem o cargo cadastrado, não pode nada. */
    capabilities(): Set<Capability> {
      const role = this.currentRole;
      return new Set<Capability>(role?.locked ? CAPABILITY_KEYS : (role?.capabilities ?? []));
    },
    /** Só UX (menu e telas): a barreira de verdade é o Appwrite e as funções, que conferem as mesmas capacidades. */
    can(): (capability: Capability) => boolean {
      return (capability) => this.capabilities.has(capability);
    },
    canAny(): (capabilities: Capability[]) => boolean {
      return (capabilities) => capabilities.some((capability) => this.capabilities.has(capability));
    },
    /** Tem alguma capacidade de gestão (mostra a seção "Gestão" do menu). */
    canManage(): boolean {
      return this.capabilities.size > 0 && [...this.capabilities].some((capability) => capability !== "school.view");
    },
    roleName: (state) => (key?: string) => state.roles.find((role) => role.$id === key)?.name ?? key ?? "",
    /** Cargos que o usuário pode atribuir: só os que não têm capacidade além das dele (o servidor confere de novo). */
    assignableRoles(): IRole[] {
      return this.roles.filter((role) => role.locked ? this.capabilities.size === CAPABILITY_KEYS.length : role.capabilities.every((capability) => this.capabilities.has(capability)));
    },
    missingCertifications: (state): SchoolCategory[] => {
      const schoolAnswers = state.operator.school_answers || [];
      return SchoolService.getMissingCertificationsFromAnswers(schoolAnswers);
    },
    isSchoolLocked(): boolean {
      // a escola é de quem tem school.view (recruta e visitante ficam de fora): sem ela, nada o empurra para as provas
      if (this.isVisitor || !this.capabilities.has("school.view")) return false;

      const baseDone = this.isProfileComplete && this.hasArsenal && this.hasLoadout;
      if (!baseDone) return false;

      const info = SchoolService.getSemesterInfo();
      const missing = this.missingCertifications;
      const hasCompletedAll = missing.length === 0;

      const status = SchoolService.getIReadinessLevel(
        info.daysRemaining,
        hasCompletedAll,
        info.isRecoveryPeriod
      );

      return !!status.force;
    }
  },

  actions: {
    async init() {
      this.loading = true;
      try {
        this.user = await account.get();
        if (this.user) {
          const [op, payments, schoolAnswers, roles] = await Promise.all([
            OperatorService.row(this.user.$id),
            PaymentService.listByOperator(this.user.$id),
            SchoolService.listCurrentSemesterAnswers(this.user.$id),
            RoleService.list(),
          ]);

          this.roles = roles;

          this.operator = op || {} as IOperator;
          this.operator.payments = payments;
          this.operator.school_answers = schoolAnswers;
        }
      } catch (error) {
        this.user = null;
        this.operator = {} as IOperator;
      } finally {
        this.loading = false;
      }
    },
    /** Depois de salvar um cargo com sucesso: troca ou acrescenta na lista local (sem pedir tudo de novo ao servidor). */
    setRole(role: IRole) {
      this.roles = [...this.roles.filter((item) => item.$id !== role.$id), role].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    },
    /** Depois de apagar um cargo com sucesso: tira da lista local. */
    dropRole(key: string) {
      this.roles = this.roles.filter((item) => item.$id !== key);
    },
    async fetchOperator() {
      if (!this.user) return;
      try {
        const [row, schoolAnswers] = await Promise.all([
          OperatorService.row(this.user.$id),
          SchoolService.listCurrentSemesterAnswers(this.user.$id)
        ]);
        this.operator = row || {} as IOperator;
        this.operator.school_answers = schoolAnswers;
      } catch (error) {
        console.error("Operador não encontrado no banco:", error);
        this.operator = {} as IOperator;
      }
    },
    async register(role: string, email: string, password: string, name: string, team?: string, consentVersion?: string) {
      try {
        const userAccount = await account.create({
          userId: ID.unique(),
          email,
          password,
          name,
        });

        await account.createEmailPasswordSession({ email, password });

        const codename = name.trim().split(" ")[0]!;

        const payload: IOperatorDraft = {
          $id: userAccount.$id,
          name,
          codename,
          role,
          status: false,
          avatar: "",
          rating: 0,
          xp: 0,
          level: 1,
          prestige: 0,
          arsenal: [],
          loadout: [],
          badges: [],
          featured_badges: [],
          birth_date: null,
          team,
          // aceite dos Termos de Uso e da Política de Privacidade: data e versão aceitas
          consent_accepted_at: consentVersion ? new Date().toISOString() : undefined,
          consent_version: consentVersion
        };

        const operator = await OperatorService.create(payload as IOperator, userAccount.$id);

        if (role === "recruit") {
          const description = `Matrícula · ${TEAM_NAME}`;

          const date = dayjs();
          const reference = date.format("MM/YYYY");
          const due_date = date.add(DUE_DATE, 'day').toISOString();

          const payment = {
            amount: MONTHLY_FEE,
            status: 'created',
            category: 'enrollment',
            reference,
            description,
            receipt_url: null,
            due_date,
            operator: operator.$id
          } as IPayment;

          await PaymentService.create(payment);
        }

        await this.init();

        return await account.createEmailVerification({
          url: `${window.location.origin}/verify-email`
        });
      } catch (error) {
        console.error("Erro no fluxo de registro:", error);
        throw error;
      }
    },

    async login(email: string, password: string) {
      await account.createEmailPasswordSession({ email, password });
      await this.init();
    },

    async logout() {
      // sem travar a saída se o aviso não puder ser desligado
      await releasePush().catch((error) => console.error("Não foi possível desligar os avisos deste aparelho:", error));
      await account.deleteSession({ sessionId: "current" });
      this.user = null;
      this.operator = {} as IOperator;
    },
    async resendVerification() {
      try {
        return await account.createEmailVerification({
          url: `${window.location.origin}/verify-email`
        });
      } catch (error) {
        console.error("Erro ao reenviar verificação:", error);
        throw error;
      }
    },
    async forgotPassword(email: string) {
      try {
        return await account.createRecovery({
          email,
          url: `${window.location.origin}/reset-password`
        });
      } catch (error) {
        console.error("Erro ao solicitar recuperação:", error);
        throw error;
      }
    },
    async resetPassword(userId: string, secret: string, password: string) {
      try {
        return await account.updateRecovery({
          userId,
          secret,
          password
        });
      } catch (error) {
        console.error("Erro ao resetar senha:", error);
        throw error;
      }
    },
    async updatePassword(newPassword: string, oldPassword: string) {
      try {
        return await account.updatePassword({ password: newPassword, oldPassword });
      } catch (error) {
        console.error("Erro ao atualizar senha:", error);
        throw error;
      }
    }
  },
});
