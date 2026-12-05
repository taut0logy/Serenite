import { BANKS, SCALES, type BankItem } from '@serenite/assessment-banks';

export const ITEMS: ReadonlyMap<string, BankItem> = new Map(
  Object.values(BANKS).flatMap((bank) => bank.map((item) => [item.id, item] as const)),
);

export const optionLabels = (item: BankItem): string[] =>
  SCALES[item.scaleId]!.options.map((o) => o.label);
