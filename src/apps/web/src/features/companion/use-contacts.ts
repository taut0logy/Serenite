'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { contactsApi, type Contact } from './contacts-api';

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setContacts(await contactsApi.list());
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { contacts, failed, load };
}
