import { useEffect, useRef, useState } from 'react';

interface UseInactivityLogoutOptions {
  enabled: boolean;
  timeoutMs?: number;
  warningLeadMs?: number;
  onTimeout: () => void;
}

export function useInactivityLogout({
  enabled,
  timeoutMs = 15 * 60 * 1000, // 15 minutes default
  warningLeadMs = 60 * 1000, // 60s warning banner
  onTimeout,
}: UseInactivityLogoutOptions) {
  const [showWarning, setShowWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const lastActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled) {
      setShowWarning(false);
      return;
    }

    const touch = () => {
      lastActivityRef.current = Date.now();
      setShowWarning(false);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, touch, { passive: true }));

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = timeoutMs - elapsed;

      if (remaining <= 0) {
        setShowWarning(false);
        onTimeout();
      } else if (remaining <= warningLeadMs) {
        setShowWarning(true);
        setSecondsLeft(Math.ceil(remaining / 1000));
      } else {
        setShowWarning(false);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, touch));
      window.clearInterval(interval);
    };
  }, [enabled, timeoutMs, warningLeadMs, onTimeout]);

  const staySignedIn = () => {
    lastActivityRef.current = Date.now();
    setShowWarning(false);
  };

  return { showWarning, secondsLeft, staySignedIn };
}
