import { useEffect, useRef, useState } from "react";
import { usePro } from "../hooks/usePro";
import { AD_CLIENT, AD_SLOTS, ADS_ENABLED } from "../adConfig";

let scriptInjected = false;

function injectAdScript() {
  if (scriptInjected || !ADS_ENABLED) return;
  scriptInjected = true;
  const s = document.createElement("script");
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`;
  s.async = true;
  s.crossOrigin = "anonymous";
  document.head.appendChild(s);
}

function pushAd() {
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
}

function AdSlot({ slotId, format, style, className }) {
  const pushed = useRef(false);
  useEffect(() => {
    if (pushed.current || !slotId || slotId.includes("REPLACE")) return;
    pushed.current = true;
    setTimeout(pushAd, 200);
  }, [slotId]);

  if (!slotId || slotId.includes("REPLACE")) return null;

  return (
    <div className={className} style={style}>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive={format === "auto" ? "true" : undefined}
      />
    </div>
  );
}

export default function StickyAds() {
  const { isPro, loading } = usePro();
  const [isWide, setIsWide] = useState(() => window.innerWidth >= 1060);
  const injected = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1060px)");
    const handler = (e) => setIsWide(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (!ADS_ENABLED || loading || isPro || injected.current) return;
    injected.current = true;
    injectAdScript();
  }, [loading, isPro]);

  // Add bottom padding to body so content isn't hidden behind bottom bar
  useEffect(() => {
    if (!ADS_ENABLED || loading || isPro || isWide) {
      document.body.style.paddingBottom = "";
      return;
    }
    document.body.style.paddingBottom = "60px";
    return () => { document.body.style.paddingBottom = ""; };
  }, [loading, isPro, isWide]);

  if (!ADS_ENABLED || loading || isPro) return null;

  if (isWide) {
    return (
      <>
        <AdSlot
          slotId={AD_SLOTS.sideLeft}
          format="rectangle"
          className="sticky-ad sticky-ad-left"
        />
        <AdSlot
          slotId={AD_SLOTS.sideRight}
          format="rectangle"
          className="sticky-ad sticky-ad-right"
        />
      </>
    );
  }

  return (
    <AdSlot
      slotId={AD_SLOTS.bottomBanner}
      format="auto"
      className="sticky-ad sticky-ad-bottom"
    />
  );
}
