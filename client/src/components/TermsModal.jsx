import { useState } from "react";

export default function TermsModal() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="tly-cf-btn tly-legal-link" onClick={() => setOpen(true)}>
        Terms of Use
      </button>

      {open && (
        <div className="htp-overlay" onClick={() => setOpen(false)}>
          <div className="htp-modal" onClick={e => e.stopPropagation()}>
            <div className="htp-header">
              <h2>Terms of Use</h2>
              <button type="button" className="htp-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="htp-body">
              <p className="htp-hint">Last updated {new Date().getFullYear()}. By using Tallyon, you agree to the following.</p>

              <div className="htp-section">
                <h3>What this is</h3>
                <p>Tallyon is a free, browser-based daily number game with optional multiplayer. The daily challenge resets each day. Multiplayer rooms exist only in the server's memory while players are active — when a room empties, everything in it is discarded.</p>
              </div>

              <div className="htp-section">
                <h3>Acceptable use</h3>
                <p>This game is meant to be played by people, for fun. Don't use bots, scripts, or automated tools to manipulate scores or leaderboards. Don't attempt to disrupt the service for other players or abuse the AI question-generation system.</p>
              </div>

              <div className="htp-section">
                <h3>Age</h3>
                <p>Tallyon is intended for a general audience. If you're under 13, please only play with a parent or guardian's permission.</p>
              </div>

              <div className="htp-section">
                <h3>Pro subscriptions</h3>
                <p>Pro is a recurring monthly subscription billed through Stripe. You may cancel at any time through the billing portal — your Pro access continues until the end of the billing period. Refunds are handled on a case-by-case basis; contact us within 7 days of a charge if you believe there's been an error.</p>
              </div>

              <div className="htp-section">
                <h3>No warranty</h3>
                <p>Tallyon is provided "as is," with no guarantee it will always be available, bug-free, or error-free. Game state (scores, leaderboards) can be lost at any time. Don't rely on it for anything important.</p>
              </div>

              <div className="htp-section">
                <h3>Ownership</h3>
                <p>The Tallyon game, its code, design, and branding belong to Decoy Games. Using the game doesn't give you any rights to copy, redistribute, or build on it.</p>
              </div>

              <div className="htp-section">
                <h3>Changes</h3>
                <p>These terms may be updated as the game changes. Continuing to play after an update means you accept the current version.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
