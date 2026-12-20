"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CmsImage from "@/components/sections/CmsImage";
import Icon from "@/components/ui/Icon";
import { cmsSiteImages } from "@/lib/cms/images";
import { MAX_UPLOAD_BYTES, type ImageReference, type MediaAsset, type MediaPlacement } from "../../../cms/shared/media";
import css from "./image-picker.module.css";

async function mediaRequest<T>(body?: Record<string, unknown>, query = ""): Promise<T> {
  const response = await fetch(`/api/cms/media${query}`, {
    method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "x-cms-request": "editor" }, body: body ? JSON.stringify(body) : undefined,
  });
  let value;
  try { value = await response.json(); } catch { throw new Error("The image library could not respond. Please try again."); }
  if (!response.ok) throw new Error(value.error || "The image request failed.");
  return value;
}

function uploadFile(url: string, token: string, file: File, progress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url); xhr.timeout = 120000;
    xhr.setRequestHeader("Authorization", `Bearer ${token}`); xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { resolve(); return; }
      let message = "Upload failed. Check the library before trying again.";
      try { message = JSON.parse(xhr.responseText).error || message; } catch { /* Keep the safe fallback. */ }
      reject(new Error(message));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error("The upload connection was interrupted. Check the library before uploading again."));
    xhr.send(file);
  });
}

const messageOf = (error: unknown) => error instanceof Error ? error.message : "The image request failed.";
const placement = (asset: MediaAsset): MediaPlacement => ({ assetId: asset.id, width: asset.width!, height: asset.height!, alt: asset.default_alt || asset.filename.replace(/\.[^.]+$/, "").replace(/[_-]/g, " "), decorative: false });
const matches = (reference: ImageReference | null, other: ImageReference) => typeof reference === "string" || typeof other === "string"
  ? reference === other : reference?.assetId === other.assetId;

type Props = {
  value?: ImageReference | null;
  title?: string;
  shape?: "image" | "hero" | "social";
  siteImages?: readonly { label: string; source: string }[];
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onChoose: (image: ImageReference) => void;
  onClose: () => void;
};

export default function ImagePicker({ value = null, title = "Choose an image", shape = "image", siteImages = cmsSiteImages, disabled, onBusyChange, onChoose, onClose }: Props) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null), dialog = useRef<HTMLDialogElement>(null), fileInput = useRef<HTMLInputElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<"upload" | "library">("upload");
  const [selected, setSelected] = useState<ImageReference | null>(value);
  const [selectedName, setSelectedName] = useState(value ? "Current image" : "");
  const [assets, setAssets] = useState<MediaAsset[]>([]), [query, setQuery] = useState("");
  const [nextOffset, setNextOffset] = useState<number | null>(null), [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false), [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null), [notice, setNotice] = useState(""), [error, setError] = useState("");
  const active = useRef(false), requestNumber = useRef(0);
  const blocked = disabled || busy;

  // Keep the dialog in the admin's styling scope, outside the editor form and disabled fieldset.
  useEffect(() => { setHost(anchor.current?.closest("main") ?? window.document.body); }, []);
  useEffect(() => {
    const element = dialog.current;
    if (!host || !element) return;
    const previousFocus = window.document.activeElement;
    const previousOverflow = window.document.body.style.overflow;
    element.showModal();
    window.document.body.style.overflow = "hidden";
    return () => {
      element.close();
      window.document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [host]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (active.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const load = useCallback(async (offset = 0) => {
    const number = ++requestNumber.current;
    setLoading(true);
    try {
      const result = await mediaRequest<{ assets: MediaAsset[]; nextOffset: number | null }>(undefined, `?q=${encodeURIComponent(query)}&offset=${offset}`);
      if (number === requestNumber.current) {
        setAssets(current => offset ? [...current, ...result.assets] : result.assets);
        setNextOffset(result.nextOffset);
      }
    } catch (error) { if (number === requestNumber.current) setError(messageOf(error)); }
    finally { if (number === requestNumber.current) setLoading(false); }
  }, [query]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => { window.clearTimeout(timer); requestNumber.current++; };
  }, [load]);

  function select(reference: ImageReference, name: string) {
    if (blocked || active.current) return;
    setSelected(reference); setSelectedName(name); setNotice("Image selected. Click Use image to apply it to your page.");
  }
  async function upload(files: File[]) {
    if (blocked || active.current || !files.length) return;
    if (files.length !== 1) { setError("Choose one image at a time."); return; }
    const file = files[0];
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || !file.size || file.size > MAX_UPLOAD_BYTES) {
      setError("Choose a JPEG, PNG, WebP or AVIF image up to 10 MB."); return;
    }
    active.current = true; setBusy(true); onBusyChange(true); setError(""); setNotice(`Uploading ${file.name}…`); setProgress(0);
    try {
      const grant = await mediaRequest<{ uploadUrl: string; token: string; assetId: string }>({ action: "grant", filename: file.name, mime: file.type, bytes: file.size });
      await uploadFile(grant.uploadUrl, grant.token, file, setProgress);
      setProgress(null); setNotice(`Checking ${file.name} and preparing its preview…`);
      const result = await mediaRequest<{ asset: MediaAsset }>({ action: "validate", assetId: grant.assetId });
      if (result.asset.status !== "ready") throw new Error("This image is still processing. Check the library before trying again.");
      setSelected(placement(result.asset)); setSelectedName(result.asset.filename);
      setNotice("Upload complete. Your image is selected. Click Use image to apply it.");
    } catch (error) { setError(messageOf(error)); setNotice(""); }
    finally {
      active.current = false; setBusy(false); onBusyChange(false); setProgress(null);
      if (fileInput.current) fileInput.current.value = "";
      await load();
    }
  }
  async function retry(asset: MediaAsset) {
    if (blocked || active.current) return;
    active.current = true; setBusy(true); onBusyChange(true); setError(""); setNotice(`Checking ${asset.filename}…`);
    try {
      const result = await mediaRequest<{ asset: MediaAsset }>({ action: "validate", assetId: asset.id });
      if (result.asset.status !== "ready") throw new Error("The image is still processing. Refresh the library in a moment.");
      setSelected(placement(result.asset)); setSelectedName(result.asset.filename); setNotice("Image is ready and selected.");
    } catch (error) { setError(messageOf(error)); setNotice(""); }
    finally { active.current = false; setBusy(false); onBusyChange(false); await load(); }
  }
  async function saveDetails(asset: MediaAsset) {
    if (blocked || active.current) return;
    active.current = true; setBusy(true); onBusyChange(true); setError("");
    try {
      await mediaRequest({ action: "metadata", assetId: asset.id, alt: asset.default_alt, archived: false });
      setNotice("Library description saved for future selections. Existing page descriptions are unchanged.");
    } catch (error) { setError(messageOf(error)); }
    finally { active.current = false; setBusy(false); onBusyChange(false); }
  }
  function close() { if (!active.current) onClose(); }
  const localImages = siteImages.filter(image => `${image.label} ${image.source}`.toLowerCase().includes(query.trim().toLowerCase()));
  const invalidDescription = selected && typeof selected !== "string" && !selected.decorative && !selected.alt.trim();

  return <><div ref={anchor} />{host && createPortal(<dialog ref={dialog} className={css.dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-help`}
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className={css.header}>
      <div><h2 id={`${id}-title`}>{title}</h2><p id={`${id}-help`}>Upload a new photo or reuse one from your image library.</p></div>
      <button type="button" className={css.iconButton} disabled={busy} onClick={close} aria-label="Close image picker"><Icon name="x" /></button>
    </header>
    <div className={css.tabs} role="tablist" aria-label="Image source">{(["upload", "library"] as const).map((source, index) => <button type="button" key={source} id={`${id}-${source}-tab`} role="tab" aria-selected={tab === source} aria-controls={`${id}-${source}-panel`} tabIndex={tab === source ? 0 : -1} disabled={busy} onClick={() => setTab(source)} onKeyDown={event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "upload" : event.key === "End" ? "library" : index === 0 ? "library" : "upload";
      setTab(next); window.document.getElementById(`${id}-${next}-tab`)?.focus();
    }}><Icon name={source === "upload" ? "image" : "grid"} />{source === "upload" ? "Upload from device" : "Choose from library"}</button>)}</div>
    <div className={css.body}>
      <div className={css.sources}>
        {error && <p className={css.error} role="alert">{error}</p>}
        {notice && <p className={css.notice} role="status">{notice}</p>}
        <section id={`${id}-upload-panel`} role="tabpanel" aria-labelledby={`${id}-upload-tab`} hidden={tab !== "upload"}>
          <div className={`${css.dropzone}${dragging ? ` ${css.dragging}` : ""}`} aria-busy={busy}
            onDragOver={event => { event.preventDefault(); if (!blocked) setDragging(true); }}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
            onDrop={event => { event.preventDefault(); setDragging(false); void upload(Array.from(event.dataTransfer.files)); }}>
            <Icon name="image" /><h3>Drag an image here</h3><p>or choose a file from your device</p>
            <button type="button" className={css.secondaryButton} disabled={blocked} onClick={() => fileInput.current?.click()}>Browse files</button>
            <input ref={fileInput} className={css.fileInput} type="file" aria-label="Upload image from device" accept="image/jpeg,image/png,image/webp,image/avif" disabled={blocked} onChange={event => { void upload(Array.from(event.target.files ?? [])); event.currentTarget.value = ""; }} />
            <small>JPEG, PNG, WebP or AVIF · up to 10 MB</small>
            {progress !== null && <div className={css.progress}><progress aria-label="Image upload progress" max={100} value={progress} /><span>{progress}%</span></div>}
          </div>
          <p className={css.help}>Still images only, up to 24 megapixels and 8192 pixels per side. Uploaded images stay in your library even if you cancel.</p>
        </section>
        <section id={`${id}-library-panel`} role="tabpanel" aria-labelledby={`${id}-library-tab`} hidden={tab !== "library"}>
          <div className={css.searchRow}><label className={css.field}><span>Find an image</span><input type="search" value={query} disabled={busy} placeholder="Search names or descriptions" onChange={event => setQuery(event.target.value)} /></label>
            <button type="button" className={css.textButton} disabled={busy || loading} onClick={() => { setError(""); void load(); }}>Refresh</button></div>
          <h3 className={css.groupTitle}>Uploaded images</h3>
          {loading && <p className={css.help} role="status">Loading images…</p>}
          <div className={css.library} aria-label="Uploaded images" aria-busy={loading}>{assets.map(asset => <div key={asset.id} className={css.asset}>
            <button type="button" className={css.imageChoice} aria-pressed={matches(selected, placement(asset))} aria-label={`Select ${asset.filename}`} disabled={blocked || asset.status !== "ready"} onClick={() => select(placement(asset), asset.filename)}>
              <span className={css.thumb}>{asset.status === "ready" ? <CmsImage reference={placement(asset)} sizes="180px" thumbnail preview /> : <span className={css.pending}>{asset.status === "failed" ? "Needs attention" : "Processing"}</span>}</span>
              <span className={css.imageName}>{asset.filename}</span>{matches(selected, placement(asset)) && <span className={css.check}><Icon name="check" /></span>}
            </button>
            <small>{asset.width ? `${asset.width} × ${asset.height} · ` : ""}{(asset.original_bytes / 1024 / 1024).toFixed(2)} MB</small>
            {asset.status === "ready" && <details className={css.details}><summary>Image details</summary>
              <label className={css.field}><span>Default description</span><input value={asset.default_alt} maxLength={500} disabled={blocked} onChange={event => setAssets(current => current.map(item => item.id === asset.id ? { ...item, default_alt: event.target.value } : item))} /></label>
              <p className={css.help}>{asset.used_by ? `Retained by ${asset.used_by} published revision${asset.used_by === 1 ? "" : "s"}.` : "Not published yet."} Description changes apply to future selections.</p>
              <button type="button" className={css.textButton} disabled={blocked} onClick={() => void saveDetails(asset)}>Save description</button>
            </details>}
            {asset.error && <small className={css.error}>{asset.error}</small>}
            {["uploaded", "validating"].includes(asset.status) && <button type="button" className={css.textButton} disabled={blocked} onClick={() => void retry(asset)}>Retry validation</button>}
            {["pending", "uploading"].includes(asset.status) && <small>Refresh after upload. If interrupted, select the file again.</small>}
          </div>)}</div>
          {!assets.length && !loading && <p className={css.empty}>{query ? "No uploaded images match your search." : "No uploads yet. Add your first photo from Upload from device."}</p>}
          {nextOffset !== null && <button type="button" className={css.secondaryButton} disabled={busy || loading} onClick={() => void load(nextOffset)}>Load more images</button>}
          <h3 className={css.groupTitle}>Website images</h3>
          <div className={css.library} aria-label="Website images">{localImages.map(image => <button type="button" className={css.imageChoice} key={image.source} disabled={blocked} aria-pressed={matches(selected, image.source)} onClick={() => select(image.source, image.label)}>
            <span className={css.thumb}><CmsImage reference={image.source} sizes="180px" thumbnail /></span><span className={css.imageName}>{image.label}</span>{matches(selected, image.source) && <span className={css.check}><Icon name="check" /></span>}
          </button>)}</div>
          {!localImages.length && <p className={css.empty}>No website images match your search.</p>}
        </section>
      </div>
      <aside className={css.selection} aria-label="Selected image preview">
        <h3>Selected image</h3>
        {selected ? <><div className={`${css.preview} ${shape === "hero" ? css.heroPreview : shape === "social" ? css.socialPreview : ""}`}><CmsImage reference={selected} sizes="(max-width: 700px) 90vw, 300px" preview /></div>
          <strong className={css.selectedName}>{selectedName}</strong>
          {shape === "hero" && <p className={css.help}>Banner crop preview. The visible area varies with the screen size.</p>}
          {typeof selected !== "string" && <><label className={css.field}><span>Image description</span><input value={selected.alt} maxLength={500} disabled={blocked || selected.decorative} placeholder="Describe what the image shows" onChange={event => setSelected({ ...selected, alt: event.target.value })} /></label>
            <label className={css.checkbox}><input type="checkbox" checked={selected.decorative} disabled={blocked} onChange={event => setSelected({ ...selected, decorative: event.target.checked, alt: event.target.checked ? "" : selected.alt })} />Decorative image (no description needed)</label>
            {invalidDescription && <p className={css.help}>Add a description or mark this image as decorative.</p>}</>}
        </> : <div className={css.placeholder}><Icon name="image" /><p>Your selected image will appear here.</p></div>}
      </aside>
    </div>
    <footer className={css.footer}><p>Use image updates your editor. Save a draft or publish when ready.</p><div>
      <button type="button" className={css.secondaryButton} disabled={busy} onClick={close}>Cancel</button>
      <button type="button" className={css.primaryButton} disabled={blocked || !selected || Boolean(invalidDescription)} onClick={() => { if (selected && !active.current && !disabled) onChoose(selected); }}><Icon name="check" />Use image</button>
    </div></footer>
  </dialog>, host)}</>;
}
