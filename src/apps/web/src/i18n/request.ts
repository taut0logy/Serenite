import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';
import * as rootParams from 'next/root-params';
import { routing } from './routing';

const messages = {
  en: () => import('./messages/en.json'),
  bn: () => import('./messages/bn.json'),
};

export default getRequestConfig(async ({ locale }) => {
  const resolved = locale ?? (await rootParams.locale());
  if (!hasLocale(routing.locales, resolved)) notFound();
  return { locale: resolved, messages: (await messages[resolved]()).default };
});
