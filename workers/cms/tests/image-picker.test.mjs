import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const require = createRequire(resolve(root, "package.json"));
const { JSDOM } = require("jsdom");

test("image selections and validated uploads are staged until Use image, with safe cancellation and upload locking", async t => {
  const dom = new JSDOM("<!doctype html><main><div id='app'></div></main>", { url: "http://localhost", pretendToBeVisual: true });
  const saved = new Map(), requests = [], uploads = [];
  const asset = { id: "f27a01a0-4ab9-4cba-b399-16fefffa7596", filename: "new-banner.png", status: "ready", width: 1600, height: 600, default_alt: "Service team", original_bytes: 1200 };
  let releaseValidation, failValidation = false;
  const fetch = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ url, body });
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.headers["x-cms-request"], "editor");
    if (body?.action === "grant") return Response.json({ uploadUrl: "http://localhost/upload", token: "one-use-test-grant", assetId: asset.id });
    if (body?.action === "validate") {
      await new Promise(resolve => { releaseValidation = resolve; });
      return failValidation ? Response.json({ error: "Image validation failed." }, { status: 400 }) : Response.json({ asset });
    }
    return Response.json({ assets: [], nextOffset: null });
  };
  class XMLHttpRequest {
    upload = {};
    status = 200;
    headers = {};
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(key, value) { this.headers[key] = value; }
    send(file) { uploads.push({ file, method: this.method, headers: this.headers }); queueMicrotask(() => this.onload()); }
  }
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, Node: dom.window.Node, XMLHttpRequest, fetch, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); this.querySelector("button")?.focus(); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  t.after(() => {
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const output = await build({ absWorkingDir: root, entryPoints: ["src/featured/admin-test/ImagePicker.tsx"], bundle: true,
    write: false, outfile: "image-picker-test.cjs", platform: "node", format: "cjs", packages: "external", jsx: "automatic",
    alias: { "@": resolve(root, "src") }, loader: { ".css": "empty" } });
  const module = { exports: {} };
  new Function("require", "module", "exports", output.outputFiles[0].text)(require, module, module.exports);
  const Picker = module.exports.default;
  const React = require("react"), { createRoot } = require("react-dom/client");
  const changes = [], container = document.getElementById("app"), mounted = createRoot(container);
  const initial = "/images/original.jpg";
  function Harness() {
    const [open, setOpen] = React.useState(false), [busy, setBusy] = React.useState(false);
    return React.createElement("form", { onSubmit() { assert.fail("The picker must not submit the editor form."); } },
      React.createElement("fieldset", { disabled: busy },
        React.createElement("button", { type: "button", id: "opener", onClick: () => setOpen(true) }, "Replace"),
        open && React.createElement(Picker, { value: initial, disabled: busy, onBusyChange: setBusy, shape: "hero",
          siteImages: [{ label: "Team photo", source: "/images/team.jpg" }, { label: "Family photo", source: "/images/family.jpg" }],
          onChoose(image) { changes.push(image); setOpen(false); }, onClose() { setOpen(false); } })));
  }
  const button = label => [...document.querySelectorAll("button")].find(item => item.textContent === label);
  const click = async label => React.act(async () => { assert.ok(button(label), label); button(label).click(); });
  const open = async () => { document.getElementById("opener").focus(); await click("Replace"); };
  const fileChange = async file => React.act(async () => {
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  try {
    await React.act(async () => mounted.render(React.createElement(React.StrictMode, null, React.createElement(Harness))));
    document.body.style.overflow = "scroll";
    await open();
    assert.equal(document.querySelector("dialog").parentElement.tagName, "MAIN", "modal is outside the form and its disabled fieldset");
    assert.equal(document.body.style.overflow, "hidden");
    assert.equal(document.querySelector('[role="tab"][aria-selected="true"]').textContent, "Upload from device");
    await click("Choose from library");
    await click("Team photo");
    assert.deepEqual(changes, [], "a library click cannot change the page");
    assert.equal(button("Team photo").getAttribute("aria-pressed"), "true");
    await click("Cancel");
    assert.deepEqual(changes, []);
    assert.equal(document.querySelector("dialog"), null);
    assert.equal(document.body.style.overflow, "scroll");
    assert.equal(document.activeElement.id, "opener");

    await open();
    await click("Choose from library");
    await click("Family photo");
    await click("Use image");
    assert.deepEqual(changes, ["/images/family.jpg"]);

    await open();
    await fileChange(new window.File(["bad"], "bad.svg", { type: "image/svg+xml" }));
    assert.match(document.querySelector('[role="alert"]').textContent, /JPEG/);
    assert.equal(requests.filter(item => item.body?.action === "grant").length, 0);
    await fileChange(new window.File(["pixels"], "new-banner.png", { type: "image/png" }));
    assert.equal(button("Use image").disabled, true);
    assert.equal(button("Cancel").disabled, true);
    assert.equal(document.querySelector("dialog").closest("fieldset"), null);
    await React.act(async () => document.querySelector("dialog").dispatchEvent(new window.Event("cancel", { cancelable: true })));
    assert.ok(document.querySelector("dialog"), "Escape cannot detach an in-flight upload");
    const unload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    assert.equal(unload.defaultPrevented, true);
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].method, "PUT");
    assert.equal(uploads[0].headers.Authorization, "Bearer one-use-test-grant");
    await React.act(async () => releaseValidation());
    assert.equal(button("Use image").disabled, false);
    assert.deepEqual(changes, ["/images/family.jpg"], "a completed upload is still only a staged selection");
    await click("Use image");
    assert.deepEqual(changes[1], { assetId: asset.id, width: 1600, height: 600, alt: "Service team", decorative: false });

    await open();
    failValidation = true;
    await fileChange(new window.File(["pixels"], "failed.png", { type: "image/png" }));
    await React.act(async () => releaseValidation());
    assert.match(document.querySelector('[role="alert"]').textContent, /validation failed/);
    assert.equal(changes.length, 2, "validation failures do not change page content");
    await React.act(async () => document.querySelector("dialog").dispatchEvent(new window.Event("cancel", { cancelable: true })));
    assert.equal(document.querySelector("dialog"), null);
    assert.equal(document.body.style.overflow, "scroll");
    assert.equal(requests.some(item => item.body?.action === "draft" || item.body?.action === "publish"), false);
  } finally { await React.act(async () => mounted.unmount()); }
});
