"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useState } from "react";
import styles from "./housecall-pro-chat.module.css";

const CHAT_COLOR = "#1893f2";
const CHAT_ORIGIN = "https://messages.housecallpro.com";

function getChatFrame() {
  return document.querySelector<HTMLIFrameElement>("iframe#proChatIframe");
}

export default function HousecallProChat() {
  // The shared 404 page can also render for an unavailable admin route.
  const isAdmin = usePathname()?.startsWith("/admin") ?? false;
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isAdmin) return;

    const timeout = window.setTimeout(() => setLoading(false), 20_000);

    function receive(event: MessageEvent) {
      if (event.origin !== CHAT_ORIGIN) return;
      const frame = getChatFrame();
      if (!frame || event.source !== frame.contentWindow) return;

      // The widget sends its initial open/closed state after rendering the launcher.
      try {
        const message = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (message?.type !== "toggleChat" || typeof message.open !== "boolean") return;
      } catch {
        return;
      }

      frame.dataset.breezeChatReady = "true";
      setLoading(false);
      stopWatching();
    }

    function stopWatching() {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receive);
    }

    window.addEventListener("message", receive);
    return stopWatching;
  }, [isAdmin]);

  if (isAdmin) return null;

  return (
    <>
      {loading && <span className={styles.loading} style={{ backgroundColor: CHAT_COLOR }} role="status" aria-label="Loading live chat" />}
      <Script
        id="housecall-pro-chat-bubble"
        src="https://chat.housecallpro.com/proChat.js"
        strategy="lazyOnload"
        data-color={CHAT_COLOR}
        data-organization="286c0550-639f-4205-ad6c-e95568946e01"
        onReady={() => {
          const frame = getChatFrame();
          frame?.setAttribute("title", "Chat with Breeze Heating and Cooling");
          if (frame?.dataset.breezeChatReady === "true") setLoading(false);
        }}
        onError={() => setLoading(false)}
      />
    </>
  );
}
