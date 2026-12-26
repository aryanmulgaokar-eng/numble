import { useState, useEffect, Component } from "react";
import { GameProvider, useGame } from "./GameContext";
import HomeScreen from "./screens/HomeScreen";
import DailyScreen from "./screens/DailyScreen";
import ArchiveScreen from "./screens/ArchiveScreen";
import PracticeScreen from "./screens/PracticeScreen";
import ProfileScreen from "./screens/ProfileScreen";
import LobbyScreen from "./screens/LobbyScreen";
import QuestionScreen from "./screens/QuestionScreen";
import RevealScreen from "./screens/RevealScreen";
import FinalScreen from "./screens/FinalScreen";
import BombScreen from "./screens/BombScreen";
import BombRevealScreen from "./screens/BombRevealScreen";
import ReactionRevealScreen from "./screens/ReactionRevealScreen";
import ChainScreen from "./screens/ChainScreen";
import ChainRevealScreen from "./screens/ChainRevealScreen";
import NavMenu from "./components/NavMenu";
import SpaceBackground from "./components/SpaceBackground";
import ProScreen from "./screens/ProScreen";
import ProSuccessScreen from "./screens/ProSuccessScreen";
import StickyAds from "./components/StickyAds";
import CookieBanner from "./components/CookieBanner";
import { usePro } from "./hooks/usePro";
import { isSoundOn, setSoundOn } from "./sounds";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }
  static getDerivedStateFromError() { return { crashed: true }; }
  componentDidCatch(err, info) { console.error("Tallyon crash:", err, info?.componentStack); }
  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="error-boundary-screen">
        <div className="error-boundary-card">
          <div className="error-boundary-icon">🚀</div>
          <h2 className="error-boundary-title">Something went wrong</h2>
          <p className="error-boundary-sub">Houston, we have a problem. Try refreshing the page.</p>
          <button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}

function ReconnectingToast() {
  const { connected } = useGame();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!connected) {
      const t = setTimeout(() => setShow(true), 1200); // only show after 1.2s to avoid flicker
      return () => clearTimeout(t);
    }
    setShow(false);
  }, [connected]);
  if (!show) return null;
  return (
    <div className="reconnect-toast" role="alert" aria-live="assertive">
      <span className="reconnect-spinner" />
      Reconnecting…
    </div>
  );
}

function InGameHeader() {
  const { room, leaveRoom } = useGame();
  const [soundOn, setSoundOnState] = useState(isSoundOn);
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  if (!room || room.phase === "LOBBY" || room.phase === "GAME_OVER") return null;

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundOnState(next);
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch {}
    document.body.removeChild(ta);
  }

  function share() {
    const url = `${window.location.origin}?room=${room.code}`;
    if (navigator.share) {
      navigator.share({ title: "Join my Tallyon game", url }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => fallbackCopy(url));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      fallbackCopy(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <div className="ingame-code-bar">
      <span className="ingame-code-label">Room</span>
      <span className="ingame-code-value">{room.code}</span>
      <button type="button" className="ingame-code-share" onClick={share} title="Share room link">
        {copied ? "✓" : navigator.share ? "📤" : "🔗"}
      </button>
      <button type="button" className={`sound-toggle-btn${soundOn ? "" : " muted"}`} onClick={toggleSound} title={soundOn ? "Mute sounds" : "Unmute sounds"}>
        {soundOn ? "🔊" : "🔇"}
      </button>
      {confirmLeave ? (
        <>
          <button type="button" className="ingame-leave-confirm" onClick={leaveRoom}>Leave?</button>
          <button type="button" className="ingame-leave-cancel" onClick={() => setConfirmLeave(false)}>✕</button>
        </>
      ) : (
        <button type="button" className="ingame-leave-btn" onClick={() => setConfirmLeave(true)} title="Leave room">⬅</button>
      )}
    </div>
  );
}

function GameRouter() {
  const { room, leaveRoom, clearError } = useGame();
  const { isPro } = usePro();
  const [mode, setMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("pro_session")) return "pro_success";
    if (params.get("pro_cancelled")) return "pro";
    return params.get("room") ? "multi" : "daily";
  });
  const [proSession] = useState(() => new URLSearchParams(window.location.search).get("pro_session"));
  const [menuOpen, setMenuOpen] = useState(false);

  if (room) {
    switch (room.phase) {
      case "LOBBY":           return <LobbyScreen />;
      case "GENERATING":
      case "QUESTION":        return <><InGameHeader /><QuestionScreen /></>;
      case "REACT_QUESTION":  return <><InGameHeader /><QuestionScreen /></>;
      case "REVEAL":          return <><InGameHeader /><RevealScreen /></>;
      case "BOMB_QUESTION":   return <><InGameHeader /><BombScreen /></>;
      case "BOMB_REVEAL":     return <><InGameHeader /><BombRevealScreen /></>;
      case "REACT_REVEAL":    return <><InGameHeader /><ReactionRevealScreen /></>;
      case "CHAIN_QUESTION":  return <><InGameHeader /><ChainScreen /></>;
      case "CHAIN_REVEAL":    return <><InGameHeader /><ChainRevealScreen /></>;
      case "GAME_OVER":       return <FinalScreen onHome={() => { leaveRoom(); clearError(); setMode("daily"); }} />;
      default: break;
    }
  }

  function navigate(id) {
    clearError();
    if (id === "daily")    setMode("daily");
    if (id === "multi")    setMode("multi");
    if (id === "practice") setMode("practice");
    if (id === "archive")  setMode("archive");
    if (id === "profile")  setMode("profile");
    if (id === "pro")      setMode("pro");
  }

  function goHome() {
    // Clear query params from URL
    window.history.replaceState({}, "", window.location.pathname);
    setMode("daily");
  }

  if (mode === "pro_success" && proSession) {
    return <ProSuccessScreen sessionId={proSession} onDone={goHome} />;
  }

  return (
    <>
      {menuOpen && (
        <NavMenu
          currentMode={mode}
          isPro={isPro}
          onNavigate={navigate}
          onClose={() => setMenuOpen(false)}
        />
      )}

      {mode === "pro"      && <ProScreen onBack={() => setMode("daily")} onActivated={() => setMode("daily")} />}
      {mode === "multi"    && <HomeScreen onBack={() => setMode("daily")} />}
      {mode === "archive"  && <ArchiveScreen onBack={() => setMode("daily")} isPro={isPro} />}
      {mode === "practice" && <PracticeScreen onBack={() => setMode("daily")} onPro={() => setMode("pro")} isPro={isPro} />}
      {mode === "profile"  && <ProfileScreen onBack={() => setMode("daily")} />}
      {(mode === "daily" || !["pro","multi","archive","practice","profile","pro_success"].includes(mode)) && (
        <DailyScreen
          onMulti={() => setMode("multi")}
          onPractice={() => setMode("practice")}
          onArchive={() => setMode("archive")}
          onMenuOpen={() => setMenuOpen(true)}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameProvider>
        <SpaceBackground />
        <ReconnectingToast />
        <GameRouter />
        <StickyAds />
        <CookieBanner />
      </GameProvider>
    </ErrorBoundary>
  );
}
