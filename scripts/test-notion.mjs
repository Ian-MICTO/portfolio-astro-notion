const NOTION_API_URL = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

const apiKey = (process.env.NOTION_API_KEY || "").trim();

if (!apiKey) {
  console.error("❌ NOTION_API_KEY is missing or empty in .env");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${apiKey}`,
  "Notion-Version": NOTION_VERSION,
  "Content-Type": "application/json",
};

function extractTitle(titleArr) {
  return (titleArr || [])
    .map((t) => t.plain_text || "")
    .join("")
    .trim();
}

function summarizeProperty(prop) {
  if (!prop) return "";
  switch (prop.type) {
    case "title":
      return extractTitle(prop.title);
    case "rich_text":
      return extractTitle(prop.rich_text);
    case "select":
      return prop.select?.name ?? "";
    case "status":
      return prop.status?.name ?? "";
    case "multi_select":
      return (prop.multi_select || []).map((o) => o.name).join(", ");
    case "checkbox":
      return String(prop.checkbox);
    case "number":
      return prop.number ?? "";
    case "url":
      return prop.url ?? "";
    case "email":
      return prop.email ?? "";
    case "date":
      return prop.date?.start ?? "";
    case "files":
      return `${(prop.files || []).length} file(s)`;
    default:
      return `[${prop.type}]`;
  }
}

async function testAuth() {
  console.log("1) Testing NOTION_API_KEY...");
  const res = await fetch(`${NOTION_API_URL}/users/me`, { headers });
  const json = await res.json();

  if (!res.ok) {
    console.error(
      `   ❌ Auth failed (${res.status}): ${json.message || res.statusText}`,
    );
    process.exit(1);
  }

  console.log(`   ✅ Connected as: ${json.name || json.id} (${json.type})\n`);
}

async function testDatabase(envName, dbId) {
  console.log(`Checking ${envName} (${dbId})...`);

  // 1. Fetch database metadata (title + columns/schema)
  const metaRes = await fetch(`${NOTION_API_URL}/databases/${dbId}`, {
    headers,
  });
  const meta = await metaRes.json();

  if (!metaRes.ok) {
    console.error(
      `   ❌ Metadata fetch failed (${metaRes.status} ${meta.code || ""}): ${meta.message || metaRes.statusText}\n`,
    );
    return;
  }

  const dbTitle = extractTitle(meta.title) || "(Untitled database)";
  const columns = Object.entries(meta.properties || {}).map(
    ([name, def]) => `${name} (${def.type})`,
  );

  console.log(`   ✅ Database title: "${dbTitle}"`);
  console.log(`   Columns: ${columns.join(", ") || "(none)"}`);

  // 2. Query up to 3 rows
  const queryRes = await fetch(`${NOTION_API_URL}/databases/${dbId}/query`, {
    method: "POST",
    headers,
    body: JSON.stringify({ page_size: 3 }),
  });
  const query = await queryRes.json();

  if (!queryRes.ok) {
    console.error(
      `   ❌ Row query failed (${queryRes.status} ${query.code || ""}): ${query.message || queryRes.statusText}\n`,
    );
    return;
  }

  const rows = query.results || [];
  console.log(
    `   Sample rows fetched: ${rows.length}${query.has_more ? "+" : ""}`,
  );

  rows.forEach((page, i) => {
    const summary = Object.entries(page.properties || {})
      .map(([k, v]) => `${k}: ${JSON.stringify(summarizeProperty(v))}`)
      .join(" | ");
    console.log(`     Row ${i + 1}: ${summary}`);
  });

  console.log("");
}

async function main() {
  await testAuth();

  // Discover all NOTION_*_DB_ID env vars (known + any custom ones in .env)
  const knownKeys = [
    "NOTION_SECTIONS_DB_ID",
    "NOTION_WORKS_DB_ID",
    "NOTION_CONTACTS_DB_ID",
    "NOTION_COMMENTS_DB_ID",
    "NOTION_HEROES_DB_ID",
    "NOTION_INFOS_DB_ID",
    "NOTION_STYLE_PANELS_DB_ID",
    "NOTION_CONTENTS_DB_ID",
  ];
  const extraKeys = Object.keys(process.env).filter(
    (k) =>
      k.startsWith("NOTION_") && k.endsWith("_DB_ID") && !knownKeys.includes(k),
  );
  const allDbKeys = [...knownKeys, ...extraKeys];

  console.log("2) Testing configured databases...\n");
  let tested = 0;

  for (const key of allDbKeys) {
    const id = (process.env[key] || "").trim();
    if (!id) {
      console.log(`⏭️  ${key}: not set (skipped)\n`);
      continue;
    }
    tested++;
    await testDatabase(key, id);
  }

  if (tested === 0) {
    console.log("⚠️  No NOTION_*_DB_ID values are set in .env yet.");
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
