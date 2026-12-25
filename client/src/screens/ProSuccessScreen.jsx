import { useState, useEffect } from "react";
import { usePro } from "../hooks/usePro";

export default function ProSuccessScreen({ sessionId, onDone }) {
  const { activateKey } = usePro();
  const [key, setKey] = useState(null);
  const [phase, setPhase] = useState("loading"); // loading | ready | activating | done | error
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function fetchKey() {
      try {
        const res = await fetch("/api/pro/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sessionId }),
        });
        const data = await res.json();
        if (data.key) { setKey(data.key); setPhase("ready"); }
        else setPhase("error");
      } catch { setPhase("error"); }
    }
    fetchKey();
  }, [sessionId]);

  async function handleActivate() {
    setPhase("activating");
    const ok = await activateKey(key);
    if (ok) setPhase("done");
    else setPhase("error");
  }

  function copyKey() {
    navigator.clipboard.writeText(key).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (phase === "loading") return (
    <div className="screen pro-screen">
      <div className="pro-screen-inner">
        <div className="pro-loading">Confirming your payment…</div>
      </div>
    </div>
  );

  if (phase === "done") return (
    <div className="screen pro-screen">
      <div className="pro-screen-inner">
        <div className="pro-hero-icon">🚀</div>
        <h1 className="pro-title">You're a Pro!</h1>
        <p className="pro-sub">Practice and Archive are now unlocked on this device.</p>
        <button className="btn-primary" onClick={onDone}>Start Playing</button>
      </div>
    </div>
  );

  if (phase === "error") return (
    <div className="screen pro-screen">
      <div className="pro-screen-inner">
        <h1 className="pro-title">Something went wrong</h1>
        <p className="pro-sub">Your payment went through but we couldn't retrieve your key. Contact us and we'll sort it out.</p>
        <button className="btn-primary" onClick={onDone}>Back to Game</button>
      </div>
    </div>
  );

  return (
    <div className="screen pro-screen">
      <div className="pro-screen-inner">
        <div className="pro-hero-icon">⚡</div>
        <h1 className="pro-title">Payment confirmed!</h1>
        <p className="pro-sub">Save your license key — you'll need it to activate Pro on other devices.</p>

        <div className="pro-key-display">
          <code className="pro-key-code">{key}</code>
          <button className="pro-copy-btn" onClick={copyKey}>
            {copied ? "Copied ✓" : "Copy"}
          </button>
        </div>

        <p className="pro-fine-print">Keep this key somewhere safe (email it to yourself).</p>

        <button className="btn-primary pro-subscribe-btn" onClick={handleActivate}>
          Activate on this device
        </button>
      </div>
    </div>
  );
}
