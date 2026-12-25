import { useState } from "react";

const CONTACT_EMAIL = "contact@tallyon.io";
const BUSINESS_EMAIL = "business@tallyon.io";

function EmailPopup({ email, subject, title, onClose }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard?.writeText(email).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="tly-popup-overlay" onClick={onClose}>
      <div className="tly-email-popup" onClick={e => e.stopPropagation()}>
        <button type="button" className="tly-popup-close" onClick={onClose}>✕</button>
        <p className="tly-popup-title">{title}</p>
        <div className="tly-email-row">
          <span className="tly-email-addr">{email}</span>
          <button type="button" className="tly-copy-btn" onClick={copy}>
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
        <a
          href={`mailto:${email}?subject=${encodeURIComponent(subject)}`}
          className="tly-open-mail-btn"
          onClick={onClose}
        >
          Open in Mail App
        </a>
      </div>
    </div>
  );
}

export default function ContactFooter() {
  const [contactType, setContactType] = useState(null);

  return (
    <>
      <div className="tly-contact-footer">
        <span className="tly-cf-prompt">Found a bug? Have feedback?</span>
        <button type="button" className="tly-cf-btn tly-cf-cta" onClick={() => setContactType("bug")}>
          Contact Us
        </button>
        <span className="tly-cf-sep">·</span>
        <button type="button" className="tly-cf-btn" onClick={() => setContactType("business")}>
          Business Inquiries
        </button>
      </div>

      {contactType === "bug" && (
        <EmailPopup
          email={CONTACT_EMAIL}
          subject="Bug Report — Tallyon"
          title="Report a bug or share feedback"
          onClose={() => setContactType(null)}
        />
      )}
      {contactType === "business" && (
        <EmailPopup
          email={BUSINESS_EMAIL}
          subject="Business Inquiry — Tallyon"
          title="Business & partnership inquiries"
          onClose={() => setContactType(null)}
        />
      )}
    </>
  );
}
