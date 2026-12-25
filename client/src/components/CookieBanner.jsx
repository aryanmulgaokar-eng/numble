import { useState, useEffect } from "react";

const KEY = "tallyon_cookies_accepted";

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setVisible(true);
    } catch {}
  }, []);

  function accept() {
    try { localStorage.setItem(KEY, "1"); } catch {}
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="cookie-banner" role="alertdialog" aria-label="Cookie notice">
      <p className="cookie-text">
        We use cookies for analytics and ads. See our Privacy Policy in the footer.
      </p>
      <button type="button" className="cookie-accept" onClick={accept}>
        Got it
      </button>
    </div>
  );
}
