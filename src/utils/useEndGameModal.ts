import { useCallback, useEffect, useRef, useState } from 'react';

export type GameStatus = 'playing' | 'won' | 'lost';

/**
 * Manages EndGameModal visibility safely across game and mode transitions:
 * - Schedules delayed opening after guess tile flip animations complete
 * - Cancels any pending reveal timer and closes the modal whenever the active
 *   puzzle session changes, returns to 'playing', or the component unmounts
 * - Guarantees the modal never opens while the active puzzle is still in progress
 */
export function useEndGameModal(
  status: GameStatus,
  sessionKey: string,
  delayMs: number = 800
) {
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey);
  const [openedForSession, setOpenedForSession] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSessionRef = useRef(sessionKey);

  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey);
    setOpenedForSession(null);
  }

  const cancelPendingOpen = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const close = useCallback(() => {
    cancelPendingOpen();
    setOpenedForSession(null);
  }, [cancelPendingOpen]);

  const openNow = useCallback(() => {
    cancelPendingOpen();
    if (status !== 'playing') {
      setOpenedForSession(activeSessionRef.current);
    }
  }, [cancelPendingOpen, status]);

  const scheduleOpen = useCallback(() => {
    cancelPendingOpen();
    const scheduledSession = activeSessionRef.current;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (activeSessionRef.current === scheduledSession) {
        setOpenedForSession(scheduledSession);
      }
    }, delayMs);
  }, [cancelPendingOpen, delayMs]);

  useEffect(() => {
    activeSessionRef.current = sessionKey;
    cancelPendingOpen();
  }, [sessionKey, cancelPendingOpen]);

  useEffect(() => {
    if (status === 'playing') {
      cancelPendingOpen();
    }
  }, [status, cancelPendingOpen]);

  useEffect(() => {
    return () => {
      cancelPendingOpen();
    };
  }, [cancelPendingOpen]);

  return {
    isOpen: openedForSession === sessionKey && status !== 'playing',
    openNow,
    scheduleOpen,
    close,
  };
}
