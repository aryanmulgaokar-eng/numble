import { useState, useEffect, useCallback } from "react";

const KEY_STORAGE = "tallyon_pro_key";
const CACHE_STORAGE = "tallyon_pro_cache";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

function readKey() {
  try { return localStorage.getItem(KEY_STORAGE) ?? null; } catch { return null; }
}
function saveKey(key) {
  try { localStorage.setItem(KEY_STORAGE, key); } catch {}
}
function clearKey() {
  try { localStorage.removeItem(KEY_STORAGE); localStorage.removeItem(CACHE_STORAGE); } catch {}
}
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE);
    if (!raw) return null;
    const { pro, until, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return { pro, until };
  } catch { return null; }
}
function writeCache(pro, until) {
  try { localStorage.setItem(CACHE_STORAGE, JSON.stringify({ pro, until, ts: Date.now() })); } catch {}
}

export function usePro() {
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(true);
  const [proUntil, setProUntil] = useState(null);

  const verify = useCallback(async (key) => {
    if (!key) { setIsPro(false); setLoading(false); return false; }

    // Check cache first
    const cached = readCache();
    if (cached) {
      setIsPro(cached.pro);
      setProUntil(cached.until);
      setLoading(false);
      return cached.pro;
    }

    try {
      const res = await fetch("/api/pro/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = await res.json();
      setIsPro(data.pro);
      setProUntil(data.until ?? null);
      writeCache(data.pro, data.until ?? null);
      setLoading(false);
      return data.pro;
    } catch {
      setIsPro(false);
      setLoading(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const key = readKey();
    verify(key);
  }, [verify]);

  const activateKey = useCallback(async (key) => {
    const trimmed = key.trim();
    const ok = await verify(trimmed);
    if (ok) saveKey(trimmed);
    return ok;
  }, [verify]);

  const deactivate = useCallback(() => {
    clearKey();
    setIsPro(false);
    setProUntil(null);
  }, []);

  return { isPro, loading, proUntil, activateKey, deactivate };
}
