"use client";

import { useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSite } from "./SiteContext";

const primaryLinks = [
  ["Heating", "/heating"], ["Air Conditioning", "/cooling"],
  ["Indoor Air Quality", "/indoor-quality"], ["Comfort Club", "/comfort-club"], ["Financing", "/financing"],
] as const;

const moreLinks = [
  ["Emergency service", "/emergency"], ["Promotions", "/promotions"],
  ["Reviews", "/reviews"], ["Gallery", "/gallery"], ["Contact Us", "/contact-us"],
] as const;

const aboutLinks = [
  ["Meet the HVAC experts", "/meet-the-hvac-experts"],
  ["Why Choose Breeze", "/why-choose-breeze"], ["Going green", "/going-green"],
] as const;

export default function TemplateHeader() {
  const site = useSite();
  const pathname = usePathname();
  const requestHref = pathname === "/" ? "#service-form" : "/contact-us#service-form";
  const RequestLink = pathname === "/" ? "a" : Link;
  const [menuOpen, setMenuOpen] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<"more" | "about" | null>(null);

  useEffect(() => { setMenuOpen(false); setOpenSubmenu(null); }, [pathname]);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".site-nav")) {
        const toggle = document.querySelector<HTMLButtonElement>(".menu-toggle[aria-expanded=true]")
          ?? active.closest(".is-open")?.querySelector<HTMLButtonElement>(".nav-parent > button");
        toggle?.focus();
      }
      closeMenu();
    }
    function onClick(event: MouseEvent) {
      if (!(event.target as HTMLElement).closest(".site-header")) closeMenu();
    }
    function onResize() { if (window.innerWidth > 930) closeMenu(); }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  function closeMenu() { setMenuOpen(false); setOpenSubmenu(null); }

  function requestService(event: ReactMouseEvent<HTMLAnchorElement>) {
    closeMenu();
    if (pathname !== "/" || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const form = document.getElementById("service-form");
    if (!form) return;
    event.preventDefault();
    if (window.location.hash !== "#service-form") {
      window.history.pushState(window.history.state, "", "#service-form");
    }
    form.dispatchEvent(new Event("breeze:load-service-form"));
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function submenu(key: "more" | "about", label: string, href: string | null, links: readonly (readonly [string, string])[]) {
    const expanded = openSubmenu === key;
    return <li
      className={`has-submenu${expanded ? " is-open" : ""}`}
      onPointerEnter={(event) => {
        if (key === "about" && event.pointerType === "mouse" && window.innerWidth > 930) {
          setOpenSubmenu(current => current ?? key);
        }
      }}
      onPointerLeave={(event) => {
        if (key === "about" && event.pointerType === "mouse" && window.innerWidth > 930 && !event.currentTarget.contains(document.activeElement)) {
          setOpenSubmenu(current => current === key ? null : current);
        }
      }}
    >
      <div className="nav-parent">
        {href && <Link className={`nav-link${pathname === href ? " current" : ""}`} href={href} onClick={closeMenu}>{label}</Link>}
        <button className={href ? "submenu-toggle" : "nav-link nav-more"} type="button" aria-label={href ? `Toggle ${label} submenu` : undefined} aria-controls={`${key}-submenu`} aria-expanded={expanded} onClick={() => setOpenSubmenu(expanded ? null : key)}>
          {!href && label}<span aria-hidden="true">⌄</span>
        </button>
      </div>
      <ul className={`submenu${key === "about" ? " submenu-about" : ""}`} id={`${key}-submenu`}>
        {links.map(([name, route]) => <li key={route}><Link href={route} onClick={closeMenu}>{name}</Link></li>)}
      </ul>
    </li>;
  }

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header" id="top">
      <div className="header-topbar">
        <nav className="header-secondary-nav wrap" aria-label="Quick contact">
          <RequestLink className="header-request header-mobile-request" href={requestHref} onClick={requestService}><span aria-hidden="true">↗</span> Request service</RequestLink>
          <span className="header-tagline">1st Class Service With A Smile. <span className="header-tagline-smile" aria-hidden="true">☺</span></span>
          <Link href="/emergency" className="header-emergency" onClick={closeMenu}>Emergency service</Link>
          <a className="header-call" href={site.phoneHref} aria-label={`Call Breeze at ${site.phone}`}>
            <span className="call-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" focusable="false"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01z" /></svg></span>
            <span className="call-text">{site.phone}</span>
          </a>
        </nav>
      </div>
      <div className="header-inner wrap">
        <Link className="brand" href="/" aria-label="Breeze Heating and Cooling home" onClick={closeMenu}>
          <img src="/template-2/breeze-logo-light.svg" alt="Breeze Heating & Cooling" width="211" height="41" />
        </Link>
        <nav className={`site-nav${menuOpen ? " is-open" : ""}`} id="site-nav" aria-label="Main navigation">
          <ul className="nav-list">
            {primaryLinks.map(([label, href]) => <li key={href}><Link className={`nav-link${pathname === href ? " current" : ""}`} href={href} onClick={closeMenu}>{label}</Link></li>)}
            {submenu("about", "About Us", "/about-us", aboutLinks)}
            <li><Link className={`nav-link${pathname === "/careers" ? " current" : ""}`} href="/careers" onClick={closeMenu}>Careers</Link></li>
            {submenu("more", "More", null, [["All services", "/services"], ...moreLinks])}
          </ul>
        </nav>
        <div className="header-actions">
          <RequestLink className="header-request" href={requestHref} onClick={requestService}>Request service <span aria-hidden="true">↗</span></RequestLink>
          <button className="menu-toggle" type="button" aria-controls="site-nav" aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => { setMenuOpen(!menuOpen); if (menuOpen) setOpenSubmenu(null); }}><span /><span /><span /></button>
        </div>
      </div>
    </header>
  </>;
}
