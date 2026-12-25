import { useState } from "react";
import PrivacyModal from "./PrivacyModal";
import TermsModal from "./TermsModal";

export default function ContactFooter() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!message.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      setSent(true);
    } catch {}
    setBusy(false);
  }

  if (!open) {
    return (
      <div className="tly-contact-footer">
        <span className="tly-cf-prompt">Found a bug? Have feedback?</span>
        <button type="button" className="tly-cf-btn tly-cf-cta" onClick={() => setOpen(true)}>
          Tell us
        </button>
        <div className="tly-legal-row">
          <TermsModal />
          <span className="tly-legal-sep">·</span>
          <PrivacyModal />
        </div>
      </div>
    );
  }

  return (
    <div className="tly-feedback-form">
      {sent ? (
        <p className="tly-feedback-thanks">Thanks! We read every message 🙏</p>
      ) : (
        <>
          <textarea
            className="tly-feedback-input"
            placeholder="Bug, suggestion, anything — we're listening"
            value={message}
            onChange={e => setMessage(e.target.value)}
            maxLength={500}
            rows={3}
            autoFocus
          />
          <div className="tly-feedback-actions">
            <button type="button" className="tly-cf-btn" onClick={() => { setOpen(false); setMessage(""); }}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary tly-feedback-submit"
              disabled={!message.trim() || busy}
              onClick={submit}
            >
              {busy ? "Sending…" : "Send"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
