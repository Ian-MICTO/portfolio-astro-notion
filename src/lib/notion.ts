import type {
  CommentItem,
  ContactItem,
  ContentItem,
  HeroItem,
  InfoItem,
  SectionConfig,
  SectionId,
  StylePanelItem,
  WorkItem,
} from "@/types/portfolio";

const NOTION_API_URL = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

// ---------------------------------------------------------------------------
// Environment helpers
// ---------------------------------------------------------------------------

function getEnv(key: string): string {
  const value = (import.meta.env as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
}

function getNotionApiKey(): string {
  return getEnv("NOTION_API_KEY");
}

export function getNotionProxyBaseUrl(): string {
  return getEnv("NOTION_API_BASE_URL").replace(/\/+$/, "");
}

// ---------------------------------------------------------------------------
// Generic Notion REST API query helper
// ---------------------------------------------------------------------------

interface NotionPage {
  id: string;
  cover?: {
    type: "external" | "file";
    external?: { url: string };
    file?: { url: string };
  } | null;
  properties: Record<string, any>;
}

async function queryNotionDatabase(
  databaseId: string,
  body: Record<string, unknown> = {},
  label = databaseId,
): Promise<NotionPage[]> {
  const apiKey = getNotionApiKey();
  if (!apiKey || !databaseId) {
    if (import.meta.env.DEV) {
      console.warn(
        `[notion] Skipped "${label}": ${!apiKey ? "NOTION_API_KEY" : "database ID"} is empty (restart pnpm dev if you just edited .env).`,
      );
    }
    return [];
  }

  try {
    const res = await fetch(`${NOTION_API_URL}/databases/${databaseId}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      console.error(
        `Notion API error (${res.status} ${res.statusText}) for database "${databaseId}"${
          errBody?.message ? `: ${errBody.message}` : ""
        }`,
      );
      return [];
    }

    const json = await res.json();
    return Array.isArray(json.results) ? json.results : [];
  } catch (error) {
    console.error(`Failed to query Notion database "${databaseId}":`, error);
    return [];
  }
}

export async function fetchFromNotionProxy<T>(
  endpoint: string,
): Promise<T | null> {
  const baseUrl = getNotionProxyBaseUrl();
  if (!baseUrl) return null;

  try {
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await fetch(`${baseUrl}${cleanEndpoint}`);
    if (!res.ok) {
      console.error(`Notion proxy error (${res.status}) for ${cleanEndpoint}`);
      return null;
    }
    const json = await res.json();
    return json?.success ? (json.data as T) : null;
  } catch (error) {
    console.error(`Failed to fetch from Notion proxy (${endpoint}):`, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Notion property extractors
// ---------------------------------------------------------------------------

function pickProp(page: NotionPage, names: string[]): any {
  for (const name of names) {
    if (page.properties?.[name] !== undefined) {
      return page.properties[name];
    }
  }
  return undefined;
}

function getTitle(page: NotionPage, names = ["Name", "Title"]): string {
  const prop = pickProp(page, names);
  return (prop?.title || [])
    .map((t: any) => t.plain_text || "")
    .join("")
    .trim();
}

function getRichText(page: NotionPage, names: string[]): string {
  const prop = pickProp(page, names);
  return (prop?.rich_text || [])
    .map((t: any) => t.plain_text || "")
    .join("")
    .trim();
}

function getSelect(page: NotionPage, names: string[]): string {
  const prop = pickProp(page, names);
  return prop?.select?.name?.trim() || "";
}

function getBoolean(
  page: NotionPage,
  names: string[],
  fallback = false,
): boolean {
  const prop = pickProp(page, names);
  if (!prop) return fallback;

  if (typeof prop.checkbox === "boolean") {
    return prop.checkbox;
  }

  // Handles select / status / rich_text values like "true", "yes", "enabled"
  const raw = (
    prop.select?.name ||
    prop.status?.name ||
    (prop.rich_text || []).map((t: any) => t.plain_text || "").join("")
  )
    .toLowerCase()
    .trim();

  if (!raw) return fallback;
  if (["true", "yes", "enabled", "on", "1", "active"].includes(raw))
    return true;
  if (["false", "no", "disabled", "off", "0", "inactive"].includes(raw))
    return false;
  return fallback;
}

function getNumber(page: NotionPage, names: string[], fallback = 0): number {
  const prop = pickProp(page, names);
  return typeof prop?.number === "number" ? prop.number : fallback;
}

function getUrl(page: NotionPage, names: string[]): string | null {
  const prop = pickProp(page, names);
  if (typeof prop?.url === "string" && prop.url.trim()) {
    return prop.url.trim();
  }
  const text = getRichText(page, names);
  return text || null;
}

function getImageUrl(page: NotionPage, names: string[]): string | null {
  const prop = pickProp(page, names);

  if (prop?.type === "url" && prop.url) {
    return prop.url.trim();
  }

  if (
    prop?.type === "files" &&
    Array.isArray(prop.files) &&
    prop.files.length > 0
  ) {
    const file = prop.files[0];
    return file?.external?.url || file?.file?.url || null;
  }

  if (page.cover) {
    return page.cover.external?.url || page.cover.file?.url || null;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Section ID normalization & defaults
// ---------------------------------------------------------------------------

export const SECTION_META: Record<
  SectionId,
  { label: string; aliases: string[] }
> = {
  home: { label: "Home", aliases: ["home", "hero"] },
  about: { label: "About", aliases: ["about", "contents"] },
  info: { label: "Info", aliases: ["info", "infos"] },
  style: { label: "Style", aliases: ["style", "styles", "style_panels"] },
  works: { label: "Works", aliases: ["works", "work", "album"] },
  contact: { label: "Connect", aliases: ["contact", "contacts", "connect"] },
  comments: { label: "Comments", aliases: ["comments", "comment"] },
};

function normalizeSectionId(raw: string): SectionId | null {
  const cleaned = raw.toLowerCase().replace(/^#/, "").trim();
  for (const [id, meta] of Object.entries(SECTION_META) as [
    SectionId,
    { label: string; aliases: string[] },
  ][]) {
    if (meta.aliases.includes(cleaned)) return id;
  }
  return null;
}

export const DEFAULT_SECTIONS: SectionConfig[] = (
  Object.entries(SECTION_META) as [
    SectionId,
    { label: string; aliases: string[] },
  ][]
).map(([id, meta]) => ({
  id,
  label: meta.label,
  enabled: true,
}));

// ---------------------------------------------------------------------------
// Notion database getters (matched to your 8 Notion databases)
// ---------------------------------------------------------------------------

/** Database: "sections" — Columns: sectionId (title), isEnabled (select) */
export async function getSections(): Promise<SectionConfig[]> {
  const dbId = getEnv("NOTION_SECTIONS_DB_ID");
  const pages = await queryNotionDatabase(dbId, {}, "NOTION_SECTIONS_DB_ID");

  if (pages.length === 0) return DEFAULT_SECTIONS;

  const overrides = new Map<SectionId, boolean>();
  for (const page of pages) {
    const rawId = getTitle(page, ["sectionId", "SectionId", "Name"]);
    const normalized = normalizeSectionId(rawId);
    if (!normalized) continue;
    overrides.set(normalized, getBoolean(page, ["isEnabled", "Enabled"], true));
  }

  if (overrides.size === 0) return DEFAULT_SECTIONS;

  return DEFAULT_SECTIONS.map((section) => ({
    ...section,
    enabled: overrides.has(section.id)
      ? Boolean(overrides.get(section.id))
      : false,
  }));
}

export function isSectionEnabled(
  sections: SectionConfig[] | undefined | null,
  sectionId: SectionId,
): boolean {
  if (!sections || sections.length === 0) return true;
  const found = sections.find((s) => s.id === sectionId);
  return found ? found.enabled : true;
}

/** Database: "heroes" — Columns: SectionId (title), imageUrl (url) */
export async function getHeroes(): Promise<HeroItem[]> {
  const dbId = getEnv("NOTION_HEROES_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages.map((page) => ({
    id: page.id,
    sectionId: getTitle(page, ["SectionId", "sectionId", "Name"]),
    imageUrl: getImageUrl(page, ["imageUrl", "image"]),
  }));
}

export async function getHero(sectionId = "home"): Promise<HeroItem | null> {
  const heroes = await getHeroes();
  if (heroes.length === 0) return null;

  const target = sectionId.toLowerCase().trim();
  const matched = heroes.find(
    (h) => h.sectionId.toLowerCase().trim() === target,
  );
  return matched || (target === "home" ? heroes[0] : null);
}

/** Database: "contents" — Columns: Name (title), content (rich_text), tag (select), image (files) */
export async function getContents(): Promise<ContentItem[]> {
  const dbId = getEnv("NOTION_CONTENTS_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages.map((page) => ({
    id: page.id,
    name: getTitle(page, ["Name", "Title"]) || "Untitled",
    tag: getSelect(page, ["tag", "Tag"]) || undefined,
    content: getRichText(page, ["content", "Content"]),
    imageUrl: getImageUrl(page, ["image", "Image"]),
  }));
}

/** Database: "infos" — Columns: Name (title), type (select), content (rich_text) */
export async function getInfos(): Promise<InfoItem[]> {
  const dbId = getEnv("NOTION_INFOS_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages.map((page) => ({
    id: page.id,
    name: getTitle(page, ["Name", "Title"]) || "Info",
    type: getSelect(page, ["type", "Type"]) || undefined,
    content: getRichText(page, ["content", "Content"]),
  }));
}

/** Database: "style_panels" — Columns: Name (title), panelNumber (number), description (rich_text), imageUrl (url) */
export async function getStylePanels(): Promise<StylePanelItem[]> {
  const dbId =
    getEnv("NOTION_STYLE_PANELS_DB_ID") || getEnv("NOTION_STYLES_DB_ID");
  const pages = await queryNotionDatabase(dbId, {
    sorts: [{ property: "panelNumber", direction: "ascending" }],
  });

  return pages.map((page, index) => ({
    id: page.id,
    name: getTitle(page, ["Name", "Title"]) || `Panel ${index + 1}`,
    panelNumber: getNumber(page, ["panelNumber"], index + 1),
    description: getRichText(page, ["description", "Description"]),
    imageUrl: getImageUrl(page, ["imageUrl", "image"]),
  }));
}

/** Database: "works" — Columns: Name (title), image (url) */
export async function getWorks(): Promise<WorkItem[]> {
  const dbId = getEnv("NOTION_WORKS_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages.map((page) => ({
    id: page.id,
    name: getTitle(page, ["Name", "Title"]) || "Untitled Work",
    imageUrl: getImageUrl(page, ["image", "imageUrl"]),
  }));
}

/** Database: "contacts" — Columns: Name (title), description (rich_text), link (url) */
export async function getContacts(): Promise<ContactItem[]> {
  const dbId = getEnv("NOTION_CONTACTS_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages
    .map((page) => ({
      id: page.id,
      name: getTitle(page, ["Name", "Title"]),
      description: getRichText(page, ["description", "Description"]),
      link: getUrl(page, ["link", "Link", "url"]),
    }))
    .filter((item) => Boolean(item.name || item.description));
}

/** Database: "comments" — Columns: Name (title), comment (rich_text), profileLink (url) */
export async function getComments(): Promise<CommentItem[]> {
  const dbId = getEnv("NOTION_COMMENTS_DB_ID");
  const pages = await queryNotionDatabase(dbId);

  return pages
    .map((page) => ({
      id: page.id,
      name: getTitle(page, ["Name", "Title"]) || "Anonymous",
      comment: getRichText(page, ["comment", "Comment"]),
      profileLink: getUrl(page, ["profileLink", "link"]),
    }))
    .filter((item) => Boolean(item.comment));
}
