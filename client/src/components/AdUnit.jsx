import { useEffect, useRef } from "react";
import { AD_CLIENT, ADS_ENABLED } from "../adConfig";
import { usePro } from "../hooks/usePro";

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

export default function AdUnit({ slot, format = "auto" }) {
  const { isPro } = usePro();
  const pushed = useRef(false);

  useEffect(() => {
    if (!ADS_ENABLED || !slot || slot.includes("REPLACE") || pushed.current || isPro) return;
    pushed.current = true;
    injectAdScript();
    setTimeout(() => {
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
    }, 150);
  }, [slot, isPro]);

  if (!ADS_ENABLED || !slot || slot.includes("REPLACE") || isPro) return null;

  return (
    <div className="ad-unit-wrap">
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
