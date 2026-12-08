'use client';

import { createSession } from '@serenite/assessment-banks';
import type { Bytes } from '@serenite/crypto';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { initialState, localEscalation, reduce, submittedElsewhere } from './assessment-machine';
import type { Draft } from './context';
import { createDraftDriver } from './draft-driver';
import { openDraft, sealDraft } from './draft-codec';
import {
  classifyText,
  deleteStoredDraft,
  loadReassessment,
  loadStoredDraft,
  postAssessment,
  saveStoredDraft,
} from './profile-api';
import { answerFreeText as sendFreeText } from './free-text';
import { contribute } from './contribute';
import { rejectsBody } from './problem-message';
import { loadConsent, postContribution } from './results-api';
import { buildPending, runSubmit } from './submit-sitting';

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;

export function useAssessment(userId: string, key: Bytes) {
  const [state, dispatch] = useReducer(reduce, initialState);
  const [error, setError] = useState<unknown>(null);
  const [discarded, setDiscarded] = useState(false);
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const stateRef = useRef(state);
  const baseline = useRef<Pick<Draft, 'session' | 'pending'> | null>(null);
  const busy = useRef(false);
  const attempted = useRef(false);
  const [storedStands, setStoredStands] = useState(false);

  const driver = useMemo(
    () =>
      createDraftDriver({
        save: async (draft, expectedVersion) =>
          saveStoredDraft(draft.sittingId, expectedVersion, await sealDraft(key, userId, draft)),
        onState: (saveState) => dispatch({ type: 'saveState', saveState }),
        onHalt: (halt, cause) => {
          if (halt === 'unauthorized') redirectIfUnauthorized(cause);
          else if (halt === 'conflict') dispatch({ type: 'conflict' });
          else dispatch(submittedElsewhere(stateRef.current));
        },
      }),
    [key, userId],
  );

  useEffect(() => {
    stateRef.current = state;
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const stored = await loadStoredDraft();
      if (!stored) {
        driver.reset(0);
        const re = await loadReassessment().catch((cause) => {
          redirectIfUnauthorized(cause);
          return null;
        });
        setCompletedAt(re?.hasAssessment ? re.lastCompletedAt : null);
        return dispatch({ type: 'loaded', draft: null });
      }
      let draft: Draft;
      try {
        draft = await openDraft(key, userId, stored.blob);
      } catch {
        const removed = await deleteStoredDraft().then(
          () => true,
          () => false,
        );
        driver.reset(removed ? 0 : stored.version);
        setDiscarded(true);
        return dispatch({ type: 'loaded', draft: null });
      }
      driver.reset(stored.version);
      baseline.current = draft;
      dispatch({ type: 'loaded', draft });
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setError(cause);
    }
  }, [driver, key, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => () => driver.stop(), [driver]);

  // Layout timing keeps a render from showing "saved" between an answer and its save.
  useLayoutEffect(() => {
    const { phase, session, sittingId, pending } = state;
    if (!session || !sittingId) return;
    if (phase !== 'running' && phase !== 'finishing' && phase !== 'submitting') return;
    if (baseline.current?.session === session && baseline.current.pending === pending) return;
    driver.update({ sittingId, session, pending });
  }, [state.session, state.pending]);

  useEffect(() => {
    if (state.saveState === 'saved' || state.phase === 'done') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state.saveState, state.phase]);

  const begin = useCallback(async () => {
    setError(null);
    try {
      if (stateRef.current.offered || stateRef.current.sittingId) {
        await deleteStoredDraft();
        driver.reset(0);
      }
      const session = createSession(randomSeed());
      baseline.current = { session, pending: null };
      dispatch({ type: 'start', sittingId: crypto.randomUUID(), session });
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setError(cause);
    }
  }, [driver]);

  const resume = useCallback(() => dispatch({ type: 'resume' }), []);

  const reload = useCallback(async () => {
    await load();
    dispatch({ type: 'resume' });
  }, [load]);

  const answerFreeText = useCallback(
    (itemId: string, text: string, ms: number) =>
      sendFreeText(
        { classify: classifyText, dispatch, onError: redirectIfUnauthorized },
        itemId,
        text,
        ms,
      ),
    [],
  );

  const submit = useCallback(async () => {
    const s = stateRef.current;
    if (s.phase !== 'finishing' || !s.session || !s.sittingId || busy.current) return;
    const { session, sittingId } = s;
    busy.current = true;
    setError(null);
    try {
      const rebuilt = attempted.current && s.pending === null;
      const pending = s.pending ?? (await buildPending(key, userId, sittingId, session));
      dispatch({ type: 'submitStarted', pending });
      attempted.current = true;
      const result = await runSubmit(pending, {
        persist: (p) => {
          driver.update({ sittingId, session, pending: p });
          return driver.flush();
        },
        post: (p) => postAssessment(p.submissionKey, p.body),
      });
      if (result.kind === 'failed') throw result.error;
      driver.stop();
      setStoredStands(rebuilt && result.riskEscalated === null);
      dispatch({
        type: 'submitted',
        riskEscalated: result.riskEscalated ?? localEscalation(session),
      });
      if (result.riskEscalated !== null)
        void loadConsent().then(
          ({ consented }) => contribute(session, consented, postContribution),
          () => undefined,
        );
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setError(cause);
      dispatch({ type: 'submitFailed', dropPending: rejectsBody(cause) });
    } finally {
      busy.current = false;
    }
  }, [driver, key, userId]);

  return {
    state,
    dispatch,
    error,
    discarded,
    completedAt,
    storedStands,
    begin,
    resume,
    reload,
    load,
    answerFreeText,
    submit,
  };
}
