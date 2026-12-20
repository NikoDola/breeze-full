"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";

export default function HousecallProChat() {
  // The shared 404 page can also render for an unavailable admin route.
  if (usePathname()?.startsWith("/admin")) return null;

  return (
    <Script
      id="housecall-pro-chat-bubble"
      src="https://chat.housecallpro.com/proChat.js"
      strategy="lazyOnload"
      data-color="#1893f2"
      data-organization="286c0550-639f-4205-ad6c-e95568946e01"
      onReady={() => {
        document.getElementById("proChatIframe")?.setAttribute("title", "Chat with Breeze Heating and Cooling");
      }}
    />
  );
}
