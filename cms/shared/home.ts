import { InputError, exactKeys, record, text } from "./validation";
import { HEADING_MAX_LENGTH, validateRichText, type RichText } from "./rich-text";
import { editableHero, homeHeroSchema, homeHeroSeed, legacyHomeHeroSchema, type HeroContent, type LegacyHeroContent } from "./home-hero";

export type TextField = { kind: "text"; label: string; max: number; multiline?: boolean; help?: string; format?: "maps-link" | "google-rating" | "review-count" };
export type ArrayField = { kind: "array"; label: string; min: number; max: number; fields: Record<string, TextField>; fixedIds?: readonly string[]; help?: string };
export type RichTextField = { kind: "rich-text"; label: string; max: number; help?: string };
export type Field = TextField | ArrayField | RichTextField | { kind: "boolean"; label: string };
export type SectionSchema = { type: string; version: 1 | 2; label: string; help: string; fields: Record<string, Field> };
const line = (label: string, max = 180, help?: string): TextField => ({ kind: "text", label, max, help });
const paragraph = (label: string): TextField => ({ kind: "text", label, max: 3000, multiline: true });

// This registry defines content and editor controls, never arbitrary layouts or markup.
export const homeSectionRegistry = {
  hero: homeHeroSchema,
  seasons: {
    type: "breeze.seasons", version: 1, label: "Heating & cooling",
    help: "The cooling and heating cards keep their icons, order, and service-request links.",
    fields: {
      headingLine1: line("Heading — first line"), headingLine2: line("Heading — second line"),
      headingAccent: line("Heading — orange text"), intro: paragraph("Introduction"),
      cards: { kind: "array", label: "Service cards", min: 2, max: 2, fixedIds: ["cooling", "heating"],
        fields: { title: line("Card heading"), label: line("Service label", 80), body: paragraph("Description"), buttonText: line("Link text", 100) } },
    },
  },
  contact: {
    type: "breeze.contact-intro", version: 1, label: "Contact introduction",
    help: "Edit the text beside the form. The phone number comes from Breeze's shared business details.",
    fields: { heading: line("Heading"), headingAccent: line("Heading — orange text"), intro: paragraph("Introduction"), phonePrompt: line("Phone prompt", 100) },
  },
  comfortClub: {
    type: "breeze.comfort-club", version: 2, label: "Comfort Club",
    help: "Introduce the membership and send visitors to the Comfort Club page for details.",
    fields: {
      enabled: { kind: "boolean", label: "Show on homepage" },
      heading: { kind: "rich-text", label: "Heading", max: HEADING_MAX_LENGTH },
      intro: paragraph("Introduction"),
      buttonText: line("Button text", 100),
    },
  },
  reviews: {
    type: "breeze.home-reviews", version: 1, label: "Reviews",
    help: "Edit the section heading and introduction here. Manage testimonials and homepage favorites in Reviews in the sidebar.",
    fields: {
      heading: line("Heading — first line"), headingAccent: line("Heading — orange second line"), intro: paragraph("Introduction"),
      items: { kind: "array", label: "Testimonials", min: 1, max: 12,
        fields: { name: line("Customer name", 180), quote: paragraph("Review") } },
    },
  },
  area: {
    type: "breeze.area", version: 1, label: "Service area",
    help: "The map remains the last section. Its location is a place name or address, not embed code.",
    fields: {
      heading: line("Heading"), headingAccent: line("Heading — orange text"), body: paragraph("Description"),
      linkText: line("Map link text"), mapsHref: { ...line("Google Maps link", 2048), format: "maps-link" },
      mapTitle: line("Accessible map title"), mapLocation: line("Map location", 300),
    },
  },
} as const satisfies Record<string, SectionSchema>;

export type HomeSlot = keyof typeof homeSectionRegistry;
const legacyHomeSlotOrder = ["seasons", "contact", "reviews", "area"] as const;
const heroHomeSlotOrder = ["hero", ...legacyHomeSlotOrder] as const;
export const homeSlotOrder: readonly HomeSlot[] = ["hero", "seasons", "comfortClub", "contact", "reviews", "area"];
export type ComfortClubContent = { enabled: boolean; heading: RichText; intro: string; buttonText: string };
const comfortClubSeed: ComfortClubContent = {
  enabled: false,
  heading: { version: 1, content: [{ type: "text", text: "Make comfort a year-round thing." }] },
  intro: "Ask Breeze about Comfort Club and find a maintenance plan for your heating and cooling system.",
  buttonText: "Explore Comfort Club",
};
export type LegacySeasonsContent = { headingLine1: string; headingLine2: string; headingAccent: string; intro: string; cards: { id: string; title: string; label: string; body: string; buttonText: string }[] };
export type LegacyContactContent = { heading: string; headingAccent: string; intro: string; phonePrompt: string };
export type LegacyReviewsContent = { heading: string; headingAccent: string; intro: string; items: { id: string; name: string; quote: string }[] };
export type LegacyAreaContent = { heading: string; headingAccent: string; body: string; linkText: string; mapsHref: string; mapTitle: string; mapLocation: string };
type RichContent<T> = Omit<T, "heading" | "headingLine1" | "headingLine2" | "headingAccent"> & { heading: RichText };
export type SeasonsContent = LegacySeasonsContent | RichContent<LegacySeasonsContent>;
export type ContactContent = LegacyContactContent | RichContent<LegacyContactContent>;
export type ReviewsContent = LegacyReviewsContent | RichContent<LegacyReviewsContent>;
export type AreaContent = LegacyAreaContent | RichContent<LegacyAreaContent>;
type Slot<T, Name extends string, Version extends 1 | 2 = 1> = { type: Name; version: Version; content: T };
export type LegacyHomeDocument = {
  schemaVersion: 2; template: "breeze.home"; templateVersion: 1; title: string;
  slots: {
    seasons: Slot<LegacySeasonsContent, "breeze.seasons">;
    contact: Slot<LegacyContactContent, "breeze.contact-intro">;
    reviews: Slot<LegacyReviewsContent, "breeze.home-reviews">;
    area: Slot<LegacyAreaContent, "breeze.area">;
  };
};
export type RichHomeDocument = Omit<LegacyHomeDocument, "templateVersion" | "slots"> & {
  templateVersion: 2;
  slots: {
    seasons: Slot<RichContent<LegacySeasonsContent>, "breeze.seasons", 2>;
    contact: Slot<RichContent<LegacyContactContent>, "breeze.contact-intro", 2>;
    reviews: Slot<RichContent<LegacyReviewsContent>, "breeze.home-reviews", 2>;
    area: Slot<RichContent<LegacyAreaContent>, "breeze.area", 2>;
  };
};
export type HeroHomeDocument = Omit<RichHomeDocument, "templateVersion" | "slots"> & {
  templateVersion: 3;
  slots: RichHomeDocument["slots"] & { hero: Slot<LegacyHeroContent, "breeze.hero"> | Slot<HeroContent, "breeze.hero", 2> };
};
export type EditableHomeDocument = Omit<HeroHomeDocument, "slots" | "templateVersion"> & {
  templateVersion: 4;
  slots: RichHomeDocument["slots"] & {
    hero: Slot<HeroContent, "breeze.hero", 2>;
    comfortClub: Slot<ComfortClubContent, "breeze.comfort-club", 2>;
  };
};
export type HomeDocument = LegacyHomeDocument | RichHomeDocument | HeroHomeDocument | EditableHomeDocument;

export const homeRichSectionRegistry = Object.fromEntries(homeSlotOrder.map(key => {
  const schema = homeSectionRegistry[key];
  if (key === "hero" || key === "comfortClub") return [key, schema];
  const fields: Record<string, Field> = { heading: { kind: "rich-text", label: "Heading", max: HEADING_MAX_LENGTH,
    help: "Select words to format them. Enter adds a line break. Colors follow the website's design." } };
  for (const [name, field] of Object.entries(schema.fields)) if (!name.startsWith("heading")) fields[name] = field;
  return [key, { ...schema, version: 2, fields }];
})) as Record<HomeSlot, SectionSchema>;

// Pure conversion: reading/opening a document never writes D1 or modifies history.
export function editableHome(doc: HomeDocument): EditableHomeDocument {
  if (doc.templateVersion === 4) return doc;
  const comfortClub = { type: "breeze.comfort-club", version: 2, content: structuredClone(comfortClubSeed) } as const;
  if (doc.templateVersion === 3) return { ...doc, templateVersion: 4, slots: { ...doc.slots, comfortClub,
    hero: { type: "breeze.hero", version: 2, content: editableHero(doc.slots.hero.content) },
  } };
  const slots = doc.templateVersion === 2 ? doc.slots : Object.fromEntries(legacyHomeSlotOrder.map(key => {
    const section = doc.slots[key];
    const { headingLine1, headingLine2, headingAccent, heading, ...rest } = section.content as unknown as Record<string, string>;
    const content: RichText["content"] = key === "seasons"
      ? [{ type: "text", text: headingLine1 }, { type: "break" }, { type: "text", text: headingLine2.trimEnd() + " " }]
      : key === "reviews" ? [{ type: "text", text: heading }, { type: "break" }]
      : [{ type: "text", text: heading.trimEnd() + " " }];
    content.push({ type: "text", text: headingAccent, color: "accent" });
    return [key, { type: section.type, version: 2, content: { heading: validateRichText({ version: 1, content }), ...rest } }];
  }));
  return { ...doc, templateVersion: 4, slots: {
    hero: { type: "breeze.hero", version: 2, content: structuredClone(homeHeroSeed) }, comfortClub, ...slots,
  } } as EditableHomeDocument;
}

function parseText(value: unknown, field: TextField, path: string) {
  const result = text(value, path, field.max, true);
  if (field.format === "google-rating" && !/^(?:[0-4](?:\.\d)?|5(?:\.0)?)$/.test(result)) {
    throw new InputError("Use a Google rating from 0 to 5, with at most one decimal place.");
  }
  if (field.format === "review-count" && !/^(?:0|[1-9]\d{0,6})$/.test(result)) {
    throw new InputError("Use a whole Google review count from 0 to 9999999, without commas.");
  }
  if (field.format === "maps-link") {
    let valid = false;
    try {
      const url = new URL(result);
      valid = url.protocol === "https:" && url.hostname === "www.google.com" && !url.port && !url.username && !url.password &&
        /^\/maps(?:\/|$)/.test(url.pathname) && !/[\s\\\u0000-\u001f\u007f]/.test(result);
    } catch { /* report the field below */ }
    if (!valid) throw new InputError("Use a full https://www.google.com/maps link.");
  }
  return result;
}

function parseContent(value: unknown, fields: Record<string, Field>, path: string) {
  const content = record(value), parsed: Record<string, unknown> = {};
  exactKeys(content, Object.keys(fields), path);
  for (const [key, field] of Object.entries(fields)) {
    const item = content[key], name = `${path} / ${field.label}`;
    if (field.kind === "text") { parsed[key] = parseText(item, field, name); continue; }
    if (field.kind === "rich-text") { parsed[key] = validateRichText(item, name); continue; }
    if (field.kind === "boolean") {
      if (typeof item !== "boolean") throw new InputError(`Invalid ${name}.`);
      parsed[key] = item;
      continue;
    }
    if (!Array.isArray(item) || item.length < field.min || item.length > field.max) throw new InputError(`${name} needs ${field.min}–${field.max} items.`);
    const ids = new Set<string>();
    parsed[key] = item.map((entry, index) => {
      const object = record(entry), id = text(object.id, `${name} ID`, 80, true);
      if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id) || (field.fixedIds && id !== field.fixedIds[index])) throw new InputError(`Invalid item order or ID in ${name}.`);
      ids.add(id);
      exactKeys(object, ["id", ...Object.keys(field.fields)], name);
      const result: Record<string, string> = { id };
      for (const [childKey, childField] of Object.entries(field.fields)) result[childKey] = parseText(object[childKey], childField, `${name} ${index + 1} / ${childField.label}`);
      return result;
    });
  }
  return parsed;
}

export function validateHomeDocument(value: unknown): HomeDocument {
  const doc = record(value);
  exactKeys(doc, ["schemaVersion", "template", "templateVersion", "title", "slots"], "homepage");
  if (doc.schemaVersion !== 2 || doc.template !== "breeze.home" || (doc.templateVersion !== 1 && doc.templateVersion !== 2 && doc.templateVersion !== 3 && doc.templateVersion !== 4)) throw new InputError("Unsupported homepage document version.");
  const source = record(doc.slots), slots: Record<string, unknown> = {};
  const order = doc.templateVersion === 4 ? homeSlotOrder : doc.templateVersion === 3 ? heroHomeSlotOrder : legacyHomeSlotOrder;
  exactKeys(source, order, "homepage sections");
  for (const key of order) {
    const section = record(source[key]);
    const schema = key === "hero" && doc.templateVersion === 3 && section.version === 1 ? legacyHomeHeroSchema
      : doc.templateVersion === 1 ? homeSectionRegistry[key] : homeRichSectionRegistry[key];
    exactKeys(section, ["type", "version", "content"], schema.label);
    if (section.type !== schema.type || section.version !== schema.version) throw new InputError(`Unsupported ${schema.label} section.`);
    slots[key] = { type: schema.type, version: schema.version, content: parseContent(section.content, schema.fields, schema.label) };
  }
  return { schemaVersion: 2, template: "breeze.home", templateVersion: doc.templateVersion, title: text(doc.title, "page title", 200, true), slots } as HomeDocument;
}

export function homeMapSource(location: string) {
  return `https://www.google.com/maps?q=${encodeURIComponent(location)}&output=embed`;
}
