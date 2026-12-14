import dayjs from 'dayjs';
import { saveAs } from 'file-saver';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { type FormResolverOptions } from '@primevue/forms';
import { z } from "zod";

import { BUCKET_ID, storage } from '@/services/appwrite';
import { CATEGORIES_OPTIONS, EVENT_TYPES, MAINTENANCE_STATUS_TYPES, MAINTENANCE_TYPES } from '@/constants/airsoft';
import { useSettingsStore } from '@/stores/settings';
import router from '@/router';
import type { Component } from 'vue';
import type { IPayment } from '@/services/payment';

dayjs.extend(customParseFormat);

export type FormComponent = Component & { name?: string };

export type FormPropValue = string | number | boolean | Date | File | null | undefined | object | Function | FormPropValue[];
export type FormValue = string | number | boolean | Date | File | null | undefined | object | FormValue[];
export type FormRecord = Record<string, FormValue>;

export interface IFields<T = FormRecord> {
  name: string;
  label: string;
  component: FormComponent;
  col?: string;
  width?: string;
  props?: Record<string, FormPropValue>;
  isTag?: boolean;
  isRating?: boolean;
  isHtml?: boolean;
  hidden?: boolean;
  hiddenTable?: boolean;
  icon?: string;
  iconColor?: string;
  emptyMessage?: string;
  button?: {
    label?: string;
    icon?: string;
    severity?: string;
    callback: (data: T) => void;
  };
  callback?: (data: FormValue) => string;
}

export interface FormInstance {
  setFieldValue: <V>(field: string, value: V) => void;
  setValues: (values: FormRecord) => void;
  reset: () => void;
  validate: () => Promise<boolean | FormRecord>;
  states: Record<string, { value?: FormValue; invalid?: boolean; error?: { message?: string } }>;
  getValues: () => FormRecord;
}

export interface FieldChangePayload<T> {
  name: keyof T;
  value: FormValue;
  form: FormInstance;
  data: T;
}

export type AppFormResolver = (e: FormResolverOptions) => Promise<object> | object | undefined;

export interface ViaCepResponse {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string; // Cidade
  uf: string;
  erro?: boolean;
}

export interface AdminAction {
  /** Nome do atalho (vira o aria-label e a dica do botão, que só tem ícone). */
  label: string;
  icon: string;
  to?: string;
  command?: () => void;
  /** Quem tem ao menos uma destas capacidades vê o atalho (só UX; o servidor confere de novo). */
  can: string[];
}

export type StringRequired = string | null | undefined;

export function zRequired(message: string, minLength: number = 1) {
  return z.preprocess(
    (v: StringRequired) => (!v ? "" : v),
    z.string().min(minLength, message)
  );
}

export function getSearchableKeys<T extends object>(item?: T, fallback: string[] = []): string[] {
  if (!item) return fallback;

  const dynamicKeys = Object.entries(item)
    .filter(([key, val]) => !key.startsWith('$') && typeof val !== 'object' && val !== null && val !== undefined)
    .map(([key]) => key);

  return Array.from(new Set([...fallback, ...dynamicKeys]));
}

export async function addressByCep(
  cep: string
): Promise<ViaCepResponse | null> {
  const cleanCep = cep.replace(/\D/g, "");

  if (cleanCep.length !== 8) {
    return null;
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
    const data = await response.json();

    if (data.erro) {
      return null;
    }

    return data as ViaCepResponse;
  } catch (error) {
    console.error("Erro ao buscar CEP:", error);
    throw new Error("Falha na conexão com serviço de CEP");
  }
}

export const formatDate = (date: Date | string | number | null | undefined): Date => {
  if (!date) {
    return new Date();
  }

  let parsed: Date;

  if (date instanceof Date) {
    parsed = date;
  }
  else if (typeof date === 'string' && date.trim().length > 0 && date.includes('/')) {
    const parts = date.split('/');

    if (parts.length === 3) {
      const day = parseInt(parts[0] ?? "1", 10);
      const month = parseInt(parts[1] ?? "1", 10) - 1;
      const year = parseInt(parts[2] ?? "1970", 10);

      parsed = new Date(year, month, day);
    } else {
      parsed = new Date(date);
    }
  }
  else {
    parsed = new Date(date);
  }

  return isNaN(parsed.getTime()) ? new Date() : parsed;
};

export const playBeep = () => {
  const audio = new Audio("/sounds/beep.mp3");
  audio.volume = 0.5;
  audio.play().catch((e) => console.error("Erro ao reproduzir som:", e));
};

export const isBirthdayToday = (date: Date | string | null) => {
  if (!date) return false;

  const today = new Date();
  const birthDate = new Date(date);

  return (
    today.getMonth() === birthDate.getMonth() &&
    today.getDate() === birthDate.getDate()
  );
};

export const isBirthdayTodayOrYesterday = (date: Date | string | null) => {
  if (!date) return false;

  const today = dayjs();
  const yesterday = dayjs().subtract(1, 'day');
  const birth = dayjs(date);

  const isToday = today.month() === birth.month() && today.date() === birth.date();
  const isYesterday = yesterday.month() === birth.month() && yesterday.date() === birth.date();

  return isToday || isYesterday;
};

export const normalizeEventTypes = (types: string[] | number[]): string => {
  return types.map(t => EVENT_TYPES[t as keyof typeof EVENT_TYPES]).filter(Boolean).join(' · ');
};

export const processImage = async (file: File) => {
  const options = {
    maxSizeMB: 0.2,
    maxWidthOrHeight: 1200,
    useWebWorker: true,
    fileType: 'image/webp',
    initialQuality: 0.8
  };

  try {
    const { default: imageCompression } = await import('browser-image-compression');
    const compressedBlob = await imageCompression(file, options);

    const fileName = file.name.replace(/\.[^/.]+$/, "") + ".webp";
    const finalFile = new File([compressedBlob], fileName, {
      type: 'image/webp',
      lastModified: Date.now(),
    });

    console.log(`Original: ${(file.size / 1024).toFixed(2)} KB`);
    console.log(`WebP Otimizado: ${(finalFile.size / 1024).toFixed(2)} KB`);

    return finalFile;
  } catch (error) {
    console.error("Erro na conversão para WebP:", error);
    return file;
  }
}

export const getShortName = (name: string) => {
  if (!name) return 'Operador';

  const parts = name.trim().split(/\s+/);

  if (parts.length <= 1) return parts[0];

  return `${parts[0]} ${parts[parts.length - 1]}`;
};

export const goToEvent = (id: string) => router.push(`/events/${id}?t=${dayjs().unix()}`);

export const normalize = (str: string) =>
  str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const search = (query: string, sourceArray: string[]): string[] => {
  const queryNormalized = normalize(query);

  if (!queryNormalized) return [];

  const results = sourceArray.filter((item) => {
    const itemNormalized = normalize(item);
    return itemNormalized.includes(queryNormalized);
  });

  const hasExactMatch = results.some(item => normalize(item) === queryNormalized);

  if (query.trim() && !hasExactMatch) {
    return [query.trim(), ...results];
  }

  return results;
};

export const uploadFile = async (rowId: string, file: File, filename?: string, convert: boolean = true): Promise<string> => {
  const fileId = `${filename || 'file'}-${rowId}`;

  const fileToUpload = await (async () => {
    if (convert && file.type === 'application/pdf') {
      try {
        const fileConverted = await convertPdfToImage(file);
        return await processImage(fileConverted);
      } catch (err) {
        console.warn("Falha ao converter PDF em imagem. Mantendo arquivo original:", err);
        return file;
      }
    }

    if (file.type.includes('image/')) {
      return await processImage(file);
    }

    return file;
  })();

  try {
    await storage.createFile({
      bucketId: BUCKET_ID,
      fileId,
      file: fileToUpload,
    });

    const url = storage.getFileView({ bucketId: BUCKET_ID, fileId });
    return `${url.toString()}&v=${Date.now()}`;
  } catch (error) {
    console.error("Erro no upload do arquivo:", error);
    throw new Error("Falha ao processar o arquivo para o servidor.");
  }
};

export const deleteFile = async (rowId: string, filename?: string): Promise<{}> => {
  const fileId = `${filename || 'file'}-${rowId}`;

  try {
    return await storage.deleteFile({ bucketId: BUCKET_ID, fileId });
  } catch (error) {
    console.error("Erro ao excluir da imagem:", error);
    throw new Error("Falha ao processar imagem da missão.");
  }
}

export const convertPdfToImage = async (file: File): Promise<File> => {
  const filename = file.name.replace(/\.[^/.]+$/, "");
  const type = 'image/png';

  const arrayBuffer = await file.arrayBuffer();
  const typedArray = new Uint8Array(arrayBuffer);

  // o leitor de PDF só é baixado quando alguém envia um PDF (é grande demais para a abertura do app)
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default;
  const pdf = await pdfjsLib.getDocument({ data: typedArray, verbosity: 0 }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2.0 });

  const canvas = document.createElement('canvas');
  const canvasContext = canvas.getContext('2d');
  if (!canvasContext) {
    throw new Error("Não foi possível obter contexto 2D do Canvas.");
  }

  canvas.height = viewport.height;
  canvas.width = viewport.width;

  console.log(`Convertendo o PDF (${file.name}) para imagem...`);

  await page.render({ canvasContext, viewport, canvas }).promise;

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(new File([blob], `${filename}.png`, { type }));
      } else {
        reject(new Error("Falha ao gerar blob do PDF"));
      }
    }, type);
  });
};

export const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const getSpecialtyLabel = (val?: number) => {
  return CATEGORIES_OPTIONS.find(a => a.value === val)?.label || 'Sem especialidade';
};

export const getAvailabilityLabel = (val?: string) => {
  const maps: Record<string, string> = { saturday: 'Sábados', sunday: 'Domingos', both: 'Fim de Semana', none: 'Indisponível' };
  return maps[val || 'none'];
};

export const getMaintenanceStatusLabel = (val?: string) => {
  return MAINTENANCE_STATUS_TYPES.find(a => a.value === val)?.label || 'Sem status';
};

export const getMaintenanceTypeLabel = (val?: string) => {
  return MAINTENANCE_TYPES.find(a => a.value === val)?.label || 'Indisponível';
};

export const dateToISOString = (date: Date | string) => dayjs(date, typeof date === 'string' ? 'DD/MM/YYYY' : undefined).toISOString()
export const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

/**
 * Ordena um array de objetos por uma chave específica.
 * @param array - O array a ser ordenado.
 * @param key - A chave do objeto pela qual ordenar.
 * @param order - 'asc' para ascendente (padrão) ou 'desc' para descendente.
 */
export const sortByKey = <T>(array: T[], key: keyof T, order: 'asc' | 'desc' = 'asc'): T[] => {
  return [...array].sort((a, b) => {
    const valA = a[key];
    const valB = b[key];

    // Trata valores nulos ou indefinidos
    if (valA === valB) return 0;
    if (valA === null || valA === undefined) return 1;
    if (valB === null || valB === undefined) return -1;

    let comparison = 0;

    if (typeof valA === 'string' && typeof valB === 'string') {
      // localeCompare é essencial para nomes com acentos (ex: Álvaro, Êxodo)
      comparison = valA.localeCompare(valB, 'pt-BR', { sensitivity: 'base' });
    } else {
      comparison = valA < valB ? -1 : 1;
    }

    return order === 'asc' ? comparison : -comparison;
  });
};

export const cleanHtml = (html: string) => {
  if (!html) return "";

  return html
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
};

export const limitWords = (text: string, limit: number) => {
  if (!text) return "";

  const cleanText = text.replace(/&quot;/g, '"').trim();
  const words = cleanText.split(/\s+/);

  if (words.length <= limit) return cleanText;

  return words.slice(0, limit)
    .join(" ")
    .replace(/[.,!?;:]+$/, "")
    .trim() + "...";
};

/** A data vem das configurações como dd/mm/aaaa (ou ISO, na variável de ambiente); o parser padrão leria dd/mm como mm/dd. */
export const parseRegistrationDate = (value: string) => dayjs(value, ["DD/MM/YYYY", "YYYY-MM-DD"], true);

export const checkRegistrationPeriod = () => {
  const settings = useSettingsStore();

  if (!settings.registrationStartDate) return false;

  const now = dayjs();
  const startDate = parseRegistrationDate(settings.registrationStartDate);

  if (!startDate.isValid()) return false;

  const endDate = startDate.add(20, 'day');

  return now.isAfter(startDate) && now.isBefore(endDate) && settings.recruitmentIsOpen;
};

export const export2CSV = <T extends object>(filename: string, rows: T[], headers: string[], separator: string = ";") => {
  if (!rows || !rows.length) return;

  const csvContent = [
    headers.join(separator),
    ...rows.map(row =>
      Object.values(row)
        .map(value => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(separator)
    )
  ].join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");

  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
};

export const export2Excel = async <T extends object>(
  filename: string,
  data: T[],
  sheetName: string = 'Principal',
  styleBooleanCells: boolean = false
) => {
  if (!data || !data.length) return;

  const { default: ExcelJS } = await import('exceljs'); // só carrega ao exportar (a biblioteca é grande)
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);

  const columns = Object.keys(data[0]!).map(key => ({
    header: key,
    key,
  }));

  worksheet.columns = columns;
  worksheet.addRows(data);

  worksheet.columns.forEach(column => {
    let maxLength = 0;
    column.eachCell!({ includeEmpty: true }, (cell) => {
      const columnLength = cell.value ? cell.value.toString().length : 10;
      if (columnLength > maxLength) {
        maxLength = columnLength;
      }
    });
    column.width = maxLength < 12 ? 12 : maxLength + 2;
  });

  const headerRow = worksheet.getRow(1);
  headerRow.font = { size: 12, bold: true };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };

  if (styleBooleanCells) {
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell) => {
        if (cell.value === 'Sim') {
          cell.font = { color: { argb: 'FF15803D' }, bold: true };
          cell.alignment = { horizontal: 'center' };
        } else if (cell.value === 'Não') {
          cell.font = { color: { argb: 'FF991B1B' } };
          cell.alignment = { horizontal: 'center' };
        }
      });
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

  saveAs(blob, `${filename}.xlsx`);
};

export const toSentenceCase = (str: string): string => {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
};

export const toCapitalizedCase = (str: string): string => {
  if (!str) return "";
  return str.replace(/^\w/, (c) => c.toUpperCase());
};

export const toTitleCase = (str: string): string => {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const fisherYatesShuffle = <T>(array: T[]): T[] => {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    const temp = result[i] as T;
    result[i] = result[j] as T;
    result[j] = temp;
  }
  return result;
};

export const openPage = (url: string, newTab: boolean = true) => window.open(url, newTab ? "_blank" : "_self");

export const invoice = (payment: IPayment): { overdue: boolean; days: string } => {
  if (['paid', 'pending'].includes(payment.status)) {
    return {
      overdue: false,
      days: '0'
    }
  }
  const today = dayjs();
  const dueDate = dayjs(payment?.due_date);

  const days = today.diff(dueDate, 'days');

  return {
    overdue: today.isAfter(dueDate) && days > 0,
    days: `${days} dia${days > 1 ? 's' : ''}`
  }
}

const NATIVE_INPUT_COMPONENTS = ['InputText', 'Textarea', 'InputMask'];

/**
 * Liga o rótulo ao campo: componentes com input nativo recebem `id`; os demais (Select, DatePicker,
 * InputNumber...) recebem `inputId` e `ariaLabelledby`, apontando para o `<label :id="`${name}_label`">`.
 */
export const fieldIdProps = (component: { name?: string } | undefined, name: string) =>
  NATIVE_INPUT_COMPONENTS.includes(component?.name || '')
    ? { id: name }
    : { inputId: name, ariaLabelledby: `${name}_label` };

/**
 * Copia texto para a área de transferência usando a Clipboard API com fallback para execCommand,
 * garantindo funcionamento em iOS Safari, PWAs e WebViews onde navigator.clipboard pode falhar.
 */
export const copyToClipboard = async (text: string): Promise<boolean> => {
  if (!text) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continua para o fallback legado abaixo
    }
  }

  if (typeof document === 'undefined') return false;

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';

  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, text.length);

  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
};
