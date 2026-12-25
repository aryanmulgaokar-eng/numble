import { useState } from "react";

export default function PrivacyModal() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="tly-cf-btn tly-legal-link" onClick={() => setOpen(true)}>
        Privacy Policy
      </button>

      {open && (
        <div className="htp-overlay" onClick={() => setOpen(false)}>
          <div className="htp-modal" onClick={e => e.stopPropagation()}>
            <div className="htp-header">
              <h2>Privacy Policy</h2>
              <button type="button" className="htp-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="htp-body">
              <p className="htp-hint">Last updated {new Date().getFullYear()}.</p>

              <div className="htp-section">
                <h3>What we collect</h3>
                <p>Tallyon collects as little as possible. Your daily scores and stats are stored only in your browser's local storage — nothing is sent to our servers unless you join a multiplayer game. In multiplayer, the server holds your chosen display name and game answers only while your room is active; this data is discarded when the room ends.</p>
                <p>If you purchase a Pro license, we store your Stripe subscription ID to verify your Pro status. We do not store your name, email, or card details — Stripe handles all of that.</p>
              </div>

              <div className="htp-section">
                <h3>Cookies and local storage</h3>
                <p>We use browser local storage to remember your game stats, settings, and Pro license key so they persist between visits. We do not set tracking cookies. Third-party services (see below) may set their own cookies.</p>
              </div>

              <div className="htp-section">
                <h3>Third-party services</h3>
                <p>This site uses Google Analytics to understand how players use the game (page views, session length). Google may use cookies for this. You can opt out at <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener noreferrer">tools.google.com/dlpage/gaoptout</a>.</p>
                <p>This site may display ads served by Google AdSense. Google uses cookies to show relevant ads. You can manage ad preferences at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>. Pro subscribers see no ads.</p>
                <p>If you upgrade to Pro via Stripe, Stripe handles your payment details. We store only your subscription ID, not your card information.</p>
              </div>

              <div className="htp-section">
                <h3>Children</h3>
                <p>Tallyon is not directed at children under 13. We do not knowingly collect personal information from children under 13.</p>
              </div>

              <div className="htp-section">
                <h3>Your rights</h3>
                <p>Your game data lives in your own browser — you can clear it at any time by clearing site data. For Pro subscription data, contact us and we will respond within 30 days.</p>
              </div>

              <div className="htp-section">
                <h3>Changes</h3>
                <p>This policy may be updated as the game and its services change. The "last updated" date at the top will reflect any revision.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
