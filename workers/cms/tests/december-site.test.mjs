import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import test from "node:test";
import { build } from "esbuild";
import { root } from "./helpers.mjs";

const require = createRequire(resolve(root, "package.json"));
const React = require("react");
const { JSDOM } = require("jsdom");
const output = await build({
  stdin: { contents: `
    export { default as Tracking, disableConversionTracking } from "./src/components/analytics/ConversionTracking";
    export { housecallBookingLink } from "./src/lib/integrations/housecall-pro";
    export { localBusinessJsonLd } from "./src/featured/seo/local-business";
  `, resolveDir: root },
  bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic",
});
const module = { exports: {} };
new Function("require", "module", "exports", output.outputFiles[0].text)(
  name => name === "next/script" ? () => null : require(name), module, module.exports,
);
const { Tracking, disableConversionTracking, housecallBookingLink, localBusinessJsonLd } = module.exports;

test("online booking cannot accidentally reuse lead intake or an unrelated domain", () => {
  const booking = "https://book.housecallpro.com/book/Breeze/sample";
  const lead = "https://book.housecallpro.com/lead-form/Breeze/sample";
  assert.equal(housecallBookingLink(booking), booking);
  assert.equal(housecallBookingLink(lead), undefined);
  assert.equal(housecallBookingLink(lead, true), lead);
  assert.equal(housecallBookingLink("https://book.housecallpro.com.example.com/book/Breeze"), undefined);
});

test("local business markup preserves the configured details and escapes script boundaries", () => {
  const name = "Breeze </script>";
  const markup = localBusinessJsonLd({
    fullName: name, phoneHref: "tel:+15555550100",
    address: { street: "1 Example St", city: "Nashville", state: "TN", zip: "37201", country: "US" },
  });
  assert.doesNotMatch(markup, /</);
  assert.equal(JSON.parse(markup).name, name);
  assert.equal(JSON.parse(markup).telephone, "+15555550100");
});

test("tracking sends click intent only, ignores query text and stops after withdrawal", async () => {
  const dom = new JSDOM(`<div id="root"></div>
    <a id="estimate" data-breeze-placement="home_estimate" href="tel:+15555550100">Estimate</a>
    <a id="explore" data-breeze-placement="home_club" href="/comfort-club">Explore the Club</a>
    <a id="inquiry" data-breeze-placement="club_inquiry" href="/contact-us?request=comfort-club#service-form">Join</a>`, {
    url: "https://example.com/?private=example",
  });
  const globals = { window: dom.window, document: dom.window.document, Element: dom.window.Element, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const mounted = require("react-dom/client").createRoot(document.getElementById("root"));
  const id = "G-EXAMPLE";
  try {
    await React.act(async () => mounted.render(React.createElement(Tracking, { id })));
    for (const link of document.querySelectorAll("a")) {
      link.addEventListener("click", event => event.preventDefault());
      link.click();
    }
    const events = () => window.dataLayer.filter(row => row[0] === "event").map(row => Array.from(row));
    assert.deepEqual(events().map(row => row[1]), ["phone_click", "estimate_click", "membership_explore_click", "membership_click"]);
    assert.equal(events()[1][2].page_location, "https://example.com/");
    assert.equal(events()[1][2].placement, "home_estimate");
    assert.doesNotMatch(JSON.stringify(events()), /555555|private=/);
    disableConversionTracking(id);
    document.getElementById("inquiry").click();
    assert.equal(events().length, 4);
  } finally {
    await React.act(async () => mounted.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
