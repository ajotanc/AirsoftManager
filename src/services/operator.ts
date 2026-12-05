import { tables, DATABASE_ID, realtime, listAllRows } from "@/services/appwrite";
import { callAction } from "@/services/action";
import { upsertOwned } from "@/services/owned";
import dayjs from "dayjs";
import { isValidCpf } from "@brazilian-utils/brazilian-utils";
import { Query, type Models } from "appwrite";
import type { IArsenal } from "./arsenal";
import type { ILoadout } from "./loadout";
import { deleteFile, formatDate, uploadFile, zRequired } from "@/functions/utils";
import type { ISchoolAnswer } from "./school";
import z from "zod";
import type { IPayment } from "./payment";

export const TABLE_OPERATORS = "operators";

export interface IOperator extends Models.Row {
  name: string;
  codename: string;
  identity?: string;
  general_registration?: string;
  blood_type?: string;
  birth_date: Date | string | null;
  mother_name?: string;
  father_name?: string;
  phone?: string;
  cep?: string;
  address?: string;
  address_number?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  health_plan?: boolean;
  health_plan_name?: string;
  health_plan_number?: string;
  emergency_contact?: string;
  emergency_contact_phone?: string;
  allergies?: Array<string>;
  continuous_medication?: boolean;
  medication_details?: Array<string>;
  category?: number;
  experience?: number;
  instagram?: string;
  shirt_size?: string;
  referral_source?: number;
  number_fdba?: string;
  role: string;
  avatar: string;
  status: boolean;
  rating: number;
  media_consent?: boolean;
  terms_accepted?: boolean;
  terms_accepted_at?: Date;
  /** Aceite dos Termos de Uso e da Política de Privacidade no cadastro (versão em src/constants/legal.ts). */
  consent_accepted_at?: string;
  consent_version?: string;
  quote?: string;
  xp: number;
  level: number;
  prestige: number;
  is_donor?: boolean;
  arsenal: IArsenal[];
  loadout: ILoadout[];
  badges: string[];
  featured_badges: string[];
  profession?: string;
  availability?: "saturday" | "sunday" | "both" | "none";
  team?: string;
  courses?: string[];
  school_answers?: ISchoolAnswer[];
  is_online?: boolean;
  last_seen?: string;
  latitude?: number;
  longitude?: number;
  heading?: number;
  payments?: IPayment[];
}

export type IOperatorDraft = Omit<IOperator, keyof Models.Row> & {
  $id: string;
};

interface IRealtimeRowEvent {
  events: string[];
  payload: IOperator;
}

interface IRealtimeSubscription {
  close: () => void;
}

export const operatorSchema = z
  .object({
    name: zRequired("Nome completo obrigatório"),
    codename: zRequired("Codinome obrigatório"),
    identity: zRequired("CPF obrigatório")
      .refine((v: string) => isValidCpf(v), "CPF inválido")
      .transform((v: string) => v.replace(/\D/g, "")),
    general_registration: zRequired("RG obrigatório")
      .transform((v: string) => v.replace(/\D/g, "")),
    birth_date: z
      .custom<string | Date>()
      .refine(
        (date: string | Date | null | undefined) => date instanceof Date || typeof date === "string",
        "Data obrigatória",
      )
      .transform((date: string | Date | null | undefined) => date ? formatDate(date).toISOString() : undefined),
    blood_type: zRequired("Tipo sanguíneo obrigatório"),
    mother_name: zRequired("Nome da mãe obrigatório"),
    phone: zRequired("Telefone obrigatório")
      .transform((v: string) => v.replace(/\D/g, "")),
    cep: zRequired("CEP obrigatório", 2)
      .transform((v: string) => v.replace(/\D/g, "")),
    address: zRequired("Endereço obrigatório"),
    address_number: zRequired("Número obrigatório"),
    neighborhood: zRequired("Bairro obrigatório"),
    city: zRequired("Cidade obrigatória"),
    state: zRequired("Estado obrigatório"),
    emergency_contact: zRequired("Nome do Contato obrigatório"),
    emergency_contact_phone: zRequired("Telefone do Contato obrigatório")
      .transform((v: string) => v.replace(/\D/g, "")),
    category: z.number({ error: "Categoria obrigatória" }),
    shirt_size: zRequired("Tamanho obrigatório"),
    terms_accepted: z
      .boolean({ error: "Aceite os termos obrigatório" })
      .refine((v: boolean) => v === true, "Aceite os termos obrigatório"),
    availability: zRequired("Escolha sua disponibilidade"),
    instagram: z
      .string()
      .regex(
        /^(?!.*\.\.)(?!.*\.$)[^\W][\w.]*$/,
        "Formato de usuário inválido (ex: exodoairsoft)",
      )
      .nullish()
      .transform((value: string | null | undefined) => value?.replace("@", "").toLowerCase()),
  })
  .loose();

export const visitorSchema = z
  .object({
    name: zRequired("Nome completo obrigatório"),
    codename: zRequired("Codinome obrigatório"),
    category: z.number({ error: "Categoria obrigatória" }),
    blood_type: zRequired("Tipo sanguíneo obrigatório"),
    birth_date: z
      .custom<string | Date>()
      .refine(
        (date: string | Date | null | undefined) => date instanceof Date || typeof date === "string",
        "Data obrigatória",
      )
      .transform((date: string | Date | null | undefined) => date ? formatDate(date).toISOString() : undefined),
    phone: zRequired("Telefone obrigatório")
      .transform((v: string) => v.replace(/\D/g, "")),
    emergency_contact: zRequired("Nome do Contato obrigatório"),
    emergency_contact_phone: zRequired("Telefone do Contato obrigatório")
      .transform((v: string) => v.replace(/\D/g, "")),
    terms_accepted: z
      .boolean({ error: "Aceite os termos obrigatório" })
      .refine((v: boolean) => v === true, "Aceite os termos obrigatório"),
  })
  .loose();

export const isOperatorProfileComplete = (operator?: IOperator | null, limited = operator?.role === "visitor"): boolean => {
  if (!operator?.$id) return false;
  const schema = limited ? visitorSchema : operatorSchema;
  return schema.safeParse(operator).success;
};

const ONLINE_STALE_MS = 45000;

export const TABLE_OPERATOR_PROGRESS = "operator_progress";
/** Online/visto por último: tabela só do próprio operador (o id da linha é o id dele), escrita direta sem passar pela função. */
export const TABLE_OPERATOR_PRESENCE = "operator_presence";

interface IProgress extends Models.Row {
  xp?: number;
  level?: number;
  prestige?: number;
  badges?: string[];
}

/**
 * XP, nível, prestígio e insígnias ficam em operator_progress (só o servidor escreve): o operador não consegue
 * editar o próprio progresso. As telas continuam lendo operator.xp / level / prestige / badges: aqui elas são preenchidas.
 */
const withProgress = <T extends IOperator>(op: T, progress?: IProgress): T => ({
  ...op,
  xp: progress?.xp ?? 0,
  level: progress?.level ?? 1,
  prestige: progress?.prestige ?? 0,
  badges: progress?.badges ?? [],
});

const progressById = async (): Promise<Map<string, IProgress>> => {
  try {
    const response = await listAllRows<IProgress>({
      databaseId: DATABASE_ID,
      tableId: TABLE_OPERATOR_PROGRESS,
      queries: [Query.limit(1000)],
    });
    return new Map(response.rows.map((row) => [row.$id, row]));
  } catch (error) {
    console.error("Erro ao buscar progresso dos operadores:", error);
    return new Map();
  }
};

const progressOf = async (rowId: string): Promise<IProgress | undefined> => {
  try {
    return await tables.getRow<IProgress>({ databaseId: DATABASE_ID, tableId: TABLE_OPERATOR_PROGRESS, rowId });
  } catch {
    return undefined; // operador novo, sem progresso gravado ainda
  }
};

export const TABLE_OPERATOR_PRIVATE = "operator_private";

/** Dados pessoais e de saúde: ficam em operator_private (só o dono, admin, administrativo e eventos leem). Mesma lista da função operators. */
const PRIVATE_FIELDS = [
  "identity", "general_registration", "blood_type", "mother_name", "father_name", "cep", "address", "address_number", "neighborhood", "city", "state",
  "health_plan", "health_plan_name", "health_plan_number", "emergency_contact", "emergency_contact_phone", "allergies", "continuous_medication", "medication_details",
] as const;

const withPrivate = <T extends IOperator>(op: T, row?: Models.Row & Record<string, unknown>): T =>
  row ? { ...op, ...Object.fromEntries(PRIVATE_FIELDS.filter((key) => key in row).map((key) => [key, row[key]])) } : op;

/** Linhas de dados pessoais que o usuário pode ler: a própria, ou todas para admin/administrativo/eventos. */
const privateById = async (): Promise<Map<string, Models.Row>> => {
  try {
    const response = await listAllRows({ databaseId: DATABASE_ID, tableId: TABLE_OPERATOR_PRIVATE, queries: [Query.limit(1000)] });
    return new Map(response.rows.map((row) => [row.$id, row]));
  } catch (error) {
    console.error("Erro ao buscar dados pessoais:", error);
    return new Map();
  }
};

const privateOf = async (rowId: string): Promise<Models.Row | undefined> => {
  try {
    return await tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE_OPERATOR_PRIVATE, rowId });
  } catch {
    return undefined; // sem permissão (outro operador) ou ainda sem dados
  }
};

export const OperatorService = {
  async row(rowId: string): Promise<IOperator> {
    try {
      const [row, progress, personal] = await Promise.all([
        tables.getRow<IOperator>({
          databaseId: DATABASE_ID,
          tableId: TABLE_OPERATORS,
          rowId,
          queries: [Query.select(["*", "arsenal.*", "loadout.*"])],
        }),
        progressOf(rowId),
        privateOf(rowId),
      ]);
      return withPrivate(withProgress(row, progress), personal);
    } catch (error) {
      console.error("Erro ao buscar usuário:", error);
      return {} as IOperator;
    }
  },
  async list(): Promise<IOperator[]> {
    try {
      const response = await listAllRows<IOperator>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATORS,
        queries: [
          // school_answers: a coluna "Escola" da gestão precisa das provas (nota e aprovação vêm gravadas nelas)
          Query.select(["*", "arsenal.*", "loadout.*", "school_answers.*"]),
          Query.orderAsc("codename"),
          Query.limit(1000),
        ],
      });

      const [progress, personal] = await Promise.all([progressById(), privateById()]);
      return response.rows.map((op) => withPrivate(withProgress(op, progress.get(op.$id)), personal.get(op.$id)));
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
      return [];
    }
  },
  /** Dados pessoais e de saúde por operador (admin, administrativo e eventos leem todos; os demais, só o próprio). */
  async personalById(): Promise<Map<string, IOperator>> {
    return new Map([...(await privateById())].map(([id, row]) => [id, withPrivate({} as IOperator, row)]));
  },
  async listActive(): Promise<IOperator[]> {
    try {
      const response = await listAllRows<IOperator>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATORS,
        queries: [
          Query.orderAsc("codename"),
          Query.select(["*", "arsenal.*", "loadout.*"]),
          Query.equal("status", true),
          // Query.notEqual("role", "visitor"),
          Query.limit(1000),
        ],
      });

      const progress = await progressById();
      return response.rows.map((op) => withProgress(op, progress.get(op.$id)));
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
      return [];
    }
  },
  async all(): Promise<IOperator[]> {
    try {
      const response = await listAllRows<IOperator>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATORS,
        queries: [
          Query.equal("status", true),
          Query.limit(1000),
        ],
      });

      const progress = await progressById();
      return response.rows.map((op) => withProgress(op, progress.get(op.$id)));
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
      return [];
    }
  },
  async listOnline(): Promise<IOperator[]> {
    try {
      const presence = await listAllRows<Models.Row & { is_online?: boolean; last_seen?: string }>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATOR_PRESENCE,
        queries: [Query.equal("is_online", true), Query.limit(1000)],
      });

      // Ignora quem não manda heartbeat há muito tempo (sessão morta/travada)
      const now = Date.now();
      const alive = presence.rows.filter((row) => !row.last_seen || now - new Date(row.last_seen).getTime() <= ONLINE_STALE_MS).map((row) => row.$id);
      if (alive.length === 0) return [];

      const operators: IOperator[] = [];
      for (let i = 0; i < alive.length; i += 100) {
        const page = await listAllRows<IOperator>({
          databaseId: DATABASE_ID,
          tableId: TABLE_OPERATORS,
          queries: [Query.equal("$id", alive.slice(i, i + 100)), Query.equal("status", true), Query.orderAsc("codename"), Query.limit(1000)],
        });
        operators.push(...page.rows);
      }

      const progress = await progressById();
      return operators.map((op) => withProgress(op, progress.get(op.$id)));
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
      return [];
    }
  },
  async setOnlineStatus(rowId: string, isOnline: boolean): Promise<void> {
    try {
      await upsertOwned(TABLE_OPERATOR_PRESENCE, rowId, { is_online: isOnline, last_seen: new Date().toISOString() });
    } catch (error) {
      console.error("Erro ao atualizar status online:", error);
    }
  },
  async heartbeat(rowId: string): Promise<void> {
    try {
      await upsertOwned(TABLE_OPERATOR_PRESENCE, rowId, { last_seen: new Date().toISOString() });
    } catch (error) {
      console.error("Erro ao enviar heartbeat:", error);
    }
  },
  subscribeOnlineChanges(callback: (payload: IOperator, event: string) => void): () => void {
    let subscription: IRealtimeSubscription | null = null;
    let isCancelled = false;
    const codenames = new Map<string, string>();

    realtime
      .subscribe(
        `databases.${DATABASE_ID}.collections.${TABLE_OPERATOR_PRESENCE}.documents`,
        (response: IRealtimeRowEvent) => {
          const events = response.events || [];
          const isRelevant = events.some(
            (e: string) =>
              e.endsWith(".update") ||
              e.endsWith(".create") ||
              e.endsWith(".delete")
          );
          if (!isRelevant) return;

          const event = events[events.length - 1] || "";
          const { $id } = response.payload;
          const known = codenames.get($id);
          if (known) return callback({ ...response.payload, codename: known }, event);
          // a presença não traz o codinome: busca uma vez e guarda
          tables
            .getRow<IOperator>({ databaseId: DATABASE_ID, tableId: TABLE_OPERATORS, rowId: $id, queries: [Query.select(["codename"])] })
            .then((row) => {
              codenames.set($id, row.codename);
              callback({ ...response.payload, codename: row.codename }, event);
            })
            .catch(() => undefined);
        }
      )
      .then((sub: IRealtimeSubscription) => {
        if (isCancelled) {
          sub.close();
          return;
        }
        subscription = sub;
      })
      .catch((error: Error) => {
        console.error("Erro ao inscrever-se em mudanças de operadores:", error);
      });

    return () => {
      isCancelled = true;
      if (subscription) {
        subscription.close();
      }
    };
  },
  /** O próprio operador grava o perfil. O servidor ignora papel, status, nota, XP e relações. */
  async update(_rowId: string, data: Partial<IOperator>): Promise<IOperator> {
    return (await callAction<{ operator: IOperator }>("operator.save", { data })).operator;
  },
  /** Gestão (admin/administrativo): nota, cursos, status e papel de qualquer operador. Só o admin mexe em papéis. */
  async manage(rowId: string, data: Partial<Pick<IOperator, "rating" | "courses" | "status" | "role">>): Promise<IOperator> {
    return (await callAction<{ operator: IOperator }>("operator.manage", { operatorId: rowId, data })).operator;
  },
  /** Cadastro da conta recém-criada: o servidor só aceita recruta ou visitante e começa desativado. */
  async create(data: IOperator, _rowId: string): Promise<IOperator> {
    return (await callAction<{ operator: IOperator }>("operator.register", { role: data.role, data })).operator;
  },
  async changeAvatar(
    operator: IOperator,
    file: File,
  ): Promise<IOperator> {
    if (operator.avatar) {
      await deleteFile(operator.$id, "avatar");
    }

    const urlFormatted = await uploadFile(operator.$id, file, "avatar");

    return await this.update(operator.$id, { avatar: urlFormatted });
  },
  async listBirthdays(includeNextMonth: boolean = false): Promise<IOperator[]> {
    try {
      const response = await listAllRows<IOperator>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATORS,
        queries: [
          Query.equal("status", true),
          Query.notEqual("role", "visitor"),
          Query.limit(1000)
        ],
      });

      const now = dayjs();
      const currentMonth = now.month();
      const nextMonth = now.add(1, "month").month();

      const progress = await progressById();
      const filtered = response.rows.map((op) => withProgress(op, progress.get(op.$id))).filter((operator) => {
        if (!operator.birth_date) return false;

        const birthDate = dayjs(operator.birth_date);
        const birthMonth = birthDate.month();

        if (includeNextMonth) {
          return birthMonth === currentMonth || birthMonth === nextMonth;
        }

        return birthMonth === currentMonth;
      });

      return filtered.sort((a, b) => {
        const dayA = dayjs(a.birth_date).date();
        const dayB = dayjs(b.birth_date).date();

        const monthA = dayjs(a.birth_date).month();
        const monthB = dayjs(b.birth_date).month();

        if (monthA !== monthB) return monthA - monthB;
        return dayA - dayB;
      });
    } catch (error) {
      console.error("Erro ao buscar aniversariantes:", error);
      return [];
    }
  },
  async getByUsername(username: string): Promise<IOperator> {
    try {
      const response = await listAllRows<IOperator>({
        databaseId: DATABASE_ID,
        tableId: TABLE_OPERATORS,
        queries: [Query.limit(1000), 
          Query.or([
            Query.equal("instagram", username),
            Query.equal("$id", username),
          ]),
        ],
      });

      if (response.total !== 1) return {} as IOperator;
      const found = response.rows[0] as IOperator;
      const [progress, personal] = await Promise.all([progressOf(found.$id), privateOf(found.$id)]);
      return withPrivate(withProgress(found, progress), personal);
    } catch (error) {
      console.error("Erro ao buscar usuário:", error);
      return {} as IOperator;
    }
  },
  async activate(rowId: string): Promise<IOperator> {
    return await this.manage(rowId, { status: true, role: "operator" });
  },
};