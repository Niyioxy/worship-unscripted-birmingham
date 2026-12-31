"use client";
import { useEffect, useRef, useState } from "react";
const key = "wu-reader-v1";
function identify() {
  try {
    const [id, expires] = (localStorage.getItem(key) || "").split("|");
    if (id && Number(expires) > Date.now()) return id;
    if (id) localStorage.removeItem(key);
  } catch {}
  return null;
}
export default function ReadMeter({ slug }: { slug: string }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const sendNow = useRef(() => {});
  useEffect(() => {
    if (
      navigator.doNotTrack === "1" ||
      (navigator as Navigator & { globalPrivacyControl?: boolean })
        .globalPrivacyControl ||
      !crypto.randomUUID
    )
      return;
    setAllowed(Boolean(identify()));
    const id = crypto.randomUUID();
    let ref = "";
    try {
      ref = document.referrer ? new URL(document.referrer).origin : "";
    } catch {}
    let started = false,
      elapsed = 0,
      since = 0,
      active = false;
    function send(seconds: number | null) {
      void fetch("/api/blog-read", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, id, ref, seconds, visitor: identify() }),
      }).catch(() => {});
    }
    function show() {
      if (document.visibilityState !== "visible" || active) return;
      active = true;
      since = performance.now();
      if (!started) {
        started = true;
        send(null);
      }
    }
    function flush() {
      if (!active) return;
      elapsed += performance.now() - since;
      active = false;
      send(Math.min(1800, Math.round(elapsed / 1000)));
    }
    const visibility = () =>
      document.visibilityState === "visible" ? show() : flush();
    sendNow.current = () => {
      flush();
      show();
    };
    // Skip React's development-only effect probe.
    const frame = requestAnimationFrame(show);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("pageshow", show);
    return () => {
      cancelAnimationFrame(frame);
      flush();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("pageshow", show);
    };
  }, [slug]);
  if (allowed === null) return null;
  return (
    <aside
      style={{
        fontSize: 13,
        lineHeight: 1.6,
        color: "#45574e",
        borderTop: "1px solid #d5d4ca",
        paddingTop: 15,
        marginTop: 32,
      }}
    >
      We count visits and time on this page without storing your IP address.{" "}
      {allowed
        ? "This browser is counted across visits."
        : "You can also let us count returning readers with a random browser ID for 90 days."}{" "}
      <button
        type="button"
        style={{
          textDecoration: "underline",
          background: "none",
          border: 0,
          color: "inherit",
          padding: 0,
        }}
        onClick={() => {
          try {
            if (allowed) localStorage.removeItem(key);
            else
              localStorage.setItem(
                key,
                crypto.randomUUID() + "|" + (Date.now() + 90 * 86400000),
              );
            setAllowed(!allowed);
            sendNow.current();
          } catch {
            setAllowed(null);
          }
        }}
      >
        {allowed
          ? "Stop counting this browser"
          : "Allow returning-reader count"}
      </button>
    </aside>
  );
}
