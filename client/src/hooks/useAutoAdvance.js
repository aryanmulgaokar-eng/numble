import { useEffect, useRef, useState } from "react";

export default function useAutoAdvance(enabled, onAdvance, seconds = 15) {
  const [remaining, setRemaining] = useState(seconds);
  const fired = useRef(false);
  const advanceRef = useRef(onAdvance);
  advanceRef.current = onAdvance;

  useEffect(() => {
    if (!enabled || fired.current) return;
    fired.current = true;
    setRemaining(seconds);
    const id = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          clearInterval(id);
          advanceRef.current?.();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [enabled, seconds]);

  return remaining;
}
