export type Defaults = { locale: 'en' | 'bn'; timeZone: string };

export async function sendDefaultsOnce(
  userId: string,
  defaults: Defaults,
  send: (d: Defaults) => Promise<void>,
  store: Pick<Storage, 'getItem' | 'setItem'>,
): Promise<void> {
  const key = `serenite.notify.defaults.${userId}`;
  if (store.getItem(key)) return;
  await send(defaults).then(
    () => store.setItem(key, '1'),
    () => undefined,
  );
}
