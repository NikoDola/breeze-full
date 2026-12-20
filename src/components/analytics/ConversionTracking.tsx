"use client";

import { useEffect } from "react";
import Script from "next/script";

type GoogleAnalytics = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

const denied = { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };

export function disableConversionTracking(id: string) {
  const google: GoogleAnalytics = window;
  Reflect.set(google, `ga-disable-${id}`, true);
  google.gtag?.("consent", "update", denied);
}

export default function ConversionTracking({ id }: { id: string }) {
  useEffect(() => {
    const google: GoogleAnalytics = window;
    const optOutKey = `ga-disable-${id}`;
    Reflect.set(google, optOutKey, false);
    google.dataLayer ??= [];
    // Google’s gtag bootstrap queues an arguments object.
    // eslint-disable-next-line prefer-rest-params
    google.gtag ??= function gtag() { google.dataLayer?.push(arguments); };
    google.gtag("consent", "default", denied);
    google.gtag("consent", "update", { ...denied, analytics_storage: "granted" });
    google.gtag("js", new Date());
    google.gtag("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: window.location.origin + window.location.pathname,
      page_referrer: "",
    });

    function record(event: MouseEvent) {
      if (event.defaultPrevented || Reflect.get(google, optOutKey) || /^\/admin/.test(window.location.pathname)) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link) return;
      const placement = link.dataset.breezePlacement;
      const phone = link.protocol === "tel:";
      const intent = placement === "home_estimate" ? "estimate"
        : placement === "home_club" ? "membership_explore"
        : placement === "club_inquiry" ? "membership"
        : placement === "home_booking" ? "booking" : null;

      const page = window.location.origin + window.location.pathname;
      const location = intent ? placement
        : link.closest("header") ? "header" : link.closest("footer") ? "footer" : link.closest(".hero") ? "hero" : "main";
      const fields = { send_to: id, page_location: page, page_referrer: "", placement: location };
      if (phone) google.gtag?.("event", "phone_click", { ...fields, intent: "phone" });
      if (intent) google.gtag?.("event", `${intent}_click`, { ...fields, intent });
    }

    // Next links can cancel native navigation while still following the link.
    document.addEventListener("click", record, true);
    return () => {
      document.removeEventListener("click", record, true);
      disableConversionTracking(id);
    };
  }, [id]);

  return <Script id="breeze-analytics" src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="lazyOnload" />;
}
