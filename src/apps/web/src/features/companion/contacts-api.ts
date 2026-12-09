import { api, authedApi } from '@/lib/api';
import { unwrap } from './companion-api';
import type { ContactBody } from './contact-draft';

export type Answer = 'accept' | 'decline' | 'never';

export const contactsApi = {
  list: async () => unwrap(await authedApi.assistant.GET('/v1/assistant/contacts')).contacts,

  add: async (body: ContactBody) =>
    unwrap(await authedApi.assistant.POST('/v1/assistant/contacts', { body })),

  remove: async (id: string) =>
    unwrap(
      await authedApi.assistant.DELETE('/v1/assistant/contacts/{contact_id}', {
        params: { path: { contact_id: id } },
      }),
    ),

  invite: async (token: string) =>
    unwrap(
      await api.assistant.GET('/v1/assistant/contact-invites/{token}', {
        params: { path: { token } },
      }),
    ),

  answer: async (token: string, answer: Answer) =>
    unwrap(
      await api.assistant.POST('/v1/assistant/contact-invites/{token}', {
        params: { path: { token } },
        body: { answer },
      }),
    ),
};

export type Contact = Awaited<ReturnType<typeof contactsApi.list>>[number];
