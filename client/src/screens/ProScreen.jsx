import { useState } from "react";
import { usePro } from "../hooks/usePro";

export default function ProScreen({ onBack, onActivated }) {
  const { isPro, proUntil, activateKey, deactivate } = usePro();
  const [keyInput, setKeyInput] = useState("");
  const [phase, setPhase] = useState("main"); // main | enter_key | loading | error
  const [errorMsg, setErrorMsg] = useState("");

  async function handleSubscribe() {
    setPhase("loading");
    try {
      const res = await fetch("/api/pro/checkout", { method: "POST" });
      const { url, error } = await res.json();
      if (error || !url) throw new Error(error ?? "No URL");
      window.location.href = url;
    } catch (err) {
      setErrorMsg("Could not start checkout. Try again.");
      setPhase("error");
    }
  }

  async function handleActivate() {
    if (!keyInput.trim()) return;
    setPhase("loading");
    const ok = await activateKey(keyInput);
    if (ok) {
      onActivated?.();
    } else {
      setErrorMsg("That key isn't valid or the subscription has expired.");
      setPhase("enter_key");
    }
  }

  if (isPro) {
    return (
      <div className="screen pro-screen">
        <div className="pro-screen-inner">
          <button className="back-btn" onClick={onBack}>← Back</button>
          <div className="pro-active-badge">⚡ PRO ACTIVE</div>
          <h1 className="pro-title">You're a Tallyon Pro</h1>
          {proUntil && (
            <p className="pro-sub">Renews {new Date(proUntil).toLocaleDateString()}</p>
          )}
          <div className="pro-features-list">
            <div className="pro-feature">∞ Unlimited Practice</div>
            <div className="pro-feature">📅 Full Archive — every past day</div>
          </div>
          <button className="pro-cancel-link" onClick={deactivate}>
            Remove key from this device
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen pro-screen">
      <div className="pro-screen-inner">
        <button className="back-btn" onClick={onBack}>← Back</button>

        <div className="pro-hero">
          <div className="pro-hero-icon">⚡</div>
          <h1 className="pro-title">Tallyon Pro</h1>
          <div className="pro-price">$4.99<span className="pro-price-period">/month</span></div>
        </div>

        <div className="pro-features-list">
          <div className="pro-feature">∞ Unlimited Practice — endless questions, any time</div>
          <div className="pro-feature">📅 Full Archive — replay every past daily challenge</div>
          <div className="pro-feature">🚫 No ads</div>
        </div>

        {phase === "loading" && (
          <div className="pro-loading">Setting up checkout…</div>
        )}

        {phase === "error" && (
          <div className="pro-error">{errorMsg}</div>
        )}

        {phase !== "loading" && phase !== "enter_key" && (
          <>
            <button className="btn-primary pro-subscribe-btn" onClick={handleSubscribe}>
              Subscribe — $4.99/mo
            </button>
            <button className="pro-have-key-btn" onClick={() => setPhase("enter_key")}>
              I already have a key
            </button>
          </>
        )}

        {phase === "enter_key" && (
          <div className="pro-key-entry">
            <p className="pro-key-label">Enter your license key</p>
            <input
              className="pro-key-input"
              type="text"
              placeholder="Paste your key here"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              autoFocus
            />
            {errorMsg && <div className="pro-error">{errorMsg}</div>}
            <button className="btn-primary" onClick={handleActivate} disabled={!keyInput.trim()}>
              Activate
            </button>
            <button className="pro-have-key-btn" onClick={() => { setPhase("main"); setErrorMsg(""); }}>
              ← Back
            </button>
          </div>
        )}

        <p className="pro-fine-print">Cancel anytime from your Stripe customer portal.</p>
      </div>
    </div>
  );
}
