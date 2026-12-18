// AI data-analysis assistant.
//  • With ANTHROPIC_API_KEY set  → answers come from Claude.
//  • Without a key               → a built-in knowledge base answers common data-analysis questions.
const router = require('express').Router();
const { requireAuth, wrap } = require('../middleware/auth');

router.use(requireAuth);

const SYSTEM_PROMPT = `You are "Insight", the assistant inside ShopInsights, a data cleaning and analysis service.
You help company users and the admin analyst with data analysis topics: data cleaning (duplicates, missing values, outliers,
date/number/text standardisation, validation), Excel and Google Sheets formulas, pivot tables, SQL, Python/pandas, statistics,
KPIs, charts and dashboards, ETL and data modelling.
Also help with using the portal: companies upload messy files with requirements; the admin cleans them and re-uploads the cleaned
file, which the company can then download and rate; both portals can export data to CSV or Excel.
Style: friendly, concise, practical. Prefer short steps and small code/formula examples. Ask a clarifying question when a request is vague.
If a question is unrelated to data, politely steer back to data topics. Never claim to have seen a user's file contents.`;

// ---- simple per-user rate limit (20 messages / minute) ----
const hits = new Map();
function limited(userId) {
  const now = Date.now();
  const arr = (hits.get(userId) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(userId, arr);
  return arr.length > 20;
}

// ---- offline knowledge base ----
const KB = [
  { k: ['duplicate', 'dedupe', 'duplicates'], a: `**Removing duplicates**\n• Excel: Data → Remove Duplicates (choose the key columns), or =UNIQUE(A2:D100).\n• SQL: \`SELECT DISTINCT ...\` or keep the first row with \`ROW_NUMBER() OVER (PARTITION BY key ORDER BY id)\` and filter \`= 1\`.\n• pandas: \`df.drop_duplicates(subset=['email'], keep='first')\`.\nTip: decide the "key" first (e.g. email, or order_id) — dropping rows that are only partly identical can delete real data.` },
  { k: ['missing', 'null', 'blank', 'empty', 'nan', 'impute'], a: `**Handling missing values**\n1. Measure first: pandas \`df.isna().sum()\`.\n2. Choose a strategy per column: drop the row (few missing), fill with a constant like "N/A", fill with mean/median (numeric), mode (categorical), or forward-fill (time series).\n3. Flag it — add an \`is_missing\` column so analysis can account for it.\nExample: \`df['phone'] = df['phone'].fillna('N/A')\`; \`df['age'] = df['age'].fillna(df['age'].median())\`.` },
  { k: ['date', 'format', 'timestamp', 'datetime'], a: `**Standardising dates**\n• Pick one format (ISO \`YYYY-MM-DD\` is safest).\n• pandas: \`df['date'] = pd.to_datetime(df['date'], errors='coerce', dayfirst=True)\` then \`.dt.strftime('%Y-%m-%d')\`.\n• Excel: =TEXT(A2,"yyyy-mm-dd"); if dates are text, use DATEVALUE.\n• Watch out for 03/04/2024 — it means different dates in US vs UK/India formats, so confirm which one the source uses.` },
  { k: ['outlier', 'anomaly', 'extreme'], a: `**Finding outliers**\n• IQR rule: flag values below Q1−1.5×IQR or above Q3+1.5×IQR.\n• Z-score: |z| > 3 for roughly normal data.\n• Plot first — a box plot or histogram shows them instantly.\nDon't delete automatically: an outlier may be a data-entry error (fix it) or a genuine big order (keep it).` },
  { k: ['vlookup', 'xlookup', 'lookup', 'index match'], a: `**Lookups in Excel**\n• Modern: \`=XLOOKUP(A2, Products!A:A, Products!C:C, "Not found")\`.\n• Classic: \`=VLOOKUP(A2, Products!A:C, 3, FALSE)\` (FALSE = exact match).\n• Flexible: \`=INDEX(C:C, MATCH(A2, A:A, 0))\`.\nCommon failure: trailing spaces or number-stored-as-text — clean with TRIM() and VALUE() first.` },
  { k: ['pivot', 'summar', 'group by', 'groupby', 'aggregate'], a: `**Summarising data**\n• Excel: Insert → PivotTable; drop a category into Rows and a number into Values (Sum/Average/Count).\n• SQL: \`SELECT category, SUM(amount) FROM sales GROUP BY category;\`\n• pandas: \`df.groupby('category')['amount'].sum().reset_index()\`.\nAlways sanity-check: totals of the summary should equal the total of the raw data.` },
  { k: ['sql', 'join', 'query', 'select'], a: `**SQL essentials**\n• INNER JOIN keeps only matching rows; LEFT JOIN keeps all rows from the left table.\n• Filter before grouping with WHERE, after grouping with HAVING.\n• Example — monthly sales: \`SELECT DATE_FORMAT(order_date,'%Y-%m') m, SUM(total) FROM orders GROUP BY m ORDER BY m;\`\nTell me your tables and what you want and I'll draft the query.` },
  { k: ['pandas', 'python', 'dataframe'], a: `**pandas cleaning starter**\n\`\`\`python\nimport pandas as pd\ndf = pd.read_csv('data.csv')\ndf.columns = df.columns.str.strip().str.lower().str.replace(' ', '_')\ndf = df.drop_duplicates()\ndf['email'] = df['email'].str.strip().str.lower()\ndf['date'] = pd.to_datetime(df['date'], errors='coerce')\ndf.to_csv('clean.csv', index=False)\n\`\`\`` },
  { k: ['phone', 'email', 'validate', 'validation', 'regex'], a: `**Validating fields**\n• Email regex (basic): \`^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$\`.\n• Phone: strip non-digits, then check length (e.g. 10 digits for India, plus the +91 prefix if needed).\n• Report invalid rows in a separate sheet instead of silently deleting them, so the owner can fix the source.` },
  { k: ['mean', 'median', 'mode', 'average', 'std', 'variance', 'statistic', 'correlation'], a: `**Core statistics**\n• Mean = typical value but sensitive to outliers; median = middle value, robust to them.\n• Standard deviation measures spread; correlation (−1 to 1) measures linear relationship — and correlation ≠ causation.\n• Excel: AVERAGE, MEDIAN, STDEV.S, CORREL. pandas: \`df.describe()\`, \`df.corr(numeric_only=True)\`.` },
  { k: ['chart', 'graph', 'visual', 'dashboard', 'plot'], a: `**Choosing a chart**\n• Trend over time → line chart.\n• Compare categories → bar chart (sorted).\n• Part of a whole (few slices) → stacked bar or donut.\n• Relationship between two numbers → scatter plot.\n• Distribution → histogram / box plot.\nKeep one message per chart, label axes with units, and start bar charts at zero.` },
  { k: ['kpi', 'metric', 'retention', 'churn', 'conversion', 'revenue', 'aov'], a: `**Common retail/shop KPIs**\n• Revenue = Σ(price × quantity). AOV = revenue ÷ orders.\n• Conversion rate = orders ÷ visits. Repeat rate = customers with 2+ orders ÷ customers.\n• Churn = customers lost in period ÷ customers at start.\nDefine each metric in writing (period, filters, refunds included or not) so everyone computes it the same way.` },
  { k: ['etl', 'pipeline', 'normaliz', 'schema', 'model', 'warehouse'], a: `**Data pipeline basics**\nExtract → Transform (clean, standardise, join) → Load. Keep the raw data untouched, do cleaning in repeatable steps (script or query), and log row counts at each stage so you notice if rows vanish. For modelling, separate facts (orders, payments) from dimensions (customers, products).` },
  { k: ['export', 'download', 'csv', 'excel', 'xlsx'], a: `**Exports in ShopInsights**\nUse the "Export CSV" / "Export Excel" buttons on the Files, Requirements and Reviews pages (admins also get Companies). Excel exports include a styled header row and filters. CSV files open directly in Excel.` },
  { k: ['upload', 'reupload', 're-upload', 'deliver', 'cleaned', 'portal', 'how do i', 'how to use'], a: `**How the portal works**\n1. Company uploads a messy file and writes requirements.\n2. Admin downloads it, cleans it, then uses **Deliver** to re-upload the cleaned file with notes.\n3. The company sees the status turn *completed*, downloads the cleaned file, and can rate the work.` },
];

const FALLBACK = `I can help with data analysis topics such as **removing duplicates, missing values, date standardisation, outliers, Excel formulas, SQL, pandas, statistics, KPIs and charts**, plus how to use this portal. Try asking something like "how do I handle missing values?" or "write a SQL query for monthly sales".`;

function offlineAnswer(text) {
  const t = text.toLowerCase();
  if (/^(hi|hello|hey|hola|good (morning|afternoon|evening))\b/.test(t))
    return `Hi! I'm Insight, your data analysis assistant. Ask me about cleaning data, Excel, SQL, pandas, statistics or charts.`;
  let best = null, bestScore = 0;
  for (const e of KB) {
    const score = e.k.reduce((s, kw) => s + (t.includes(kw) ? 1 : 0), 0);
    if (score > bestScore) { best = e; bestScore = score; }
  }
  return best ? best.a : FALLBACK;
}

router.post('/', wrap(async (req, res) => {
  if (limited(req.user.id)) return res.status(429).json({ error: 'Slow down a little — try again in a minute.' });

  const raw = Array.isArray(req.body && req.body.messages) ? req.body.messages : [];
  const messages = raw
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user')
    return res.status(400).json({ error: 'Send at least one user message' });

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.json({ reply: offlineAnswer(messages[messages.length - 1].content), source: 'built-in' });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 800,
        system: SYSTEM_PROMPT,
        messages,
      }),
    });
    if (!r.ok) throw new Error(`Anthropic API ${r.status}`);
    const data = await r.json();
    const reply = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    res.json({ reply: reply || FALLBACK, source: 'claude' });
  } catch (e) {
    console.error('Chat API error:', e.message);
    // never leave the user hanging: fall back to the built-in answers
    res.json({ reply: offlineAnswer(messages[messages.length - 1].content), source: 'built-in' });
  }
}));

module.exports = router;
