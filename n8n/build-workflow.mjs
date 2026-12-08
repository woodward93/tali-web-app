// Builds n8n/tali-whatsapp-agent.json from this file and n8n/system-prompt.md.
// Run: node n8n/build-workflow.mjs
//
//   WhatsApp Trigger → Extract message → Typing indicator → Tali session → Route
//     Route "reply" (menu, greetings, not registered, voice notes...) → fixed messages
//     Route "agent" → Tali Agent (Claude + memory + 14 Tali tools) → Prepare replies
//   → Send to WhatsApp (Graph API: text, menu list, buttons, documents)
//
// Users are recognised by their WhatsApp number matching the phone in their
// Tali profile. Each tool posts { action, wa_id, params } to the
// whatsapp-agent-api edge function; wa_id comes from the webhook, never from
// the model.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// --- Things you may want to change -----------------------------------------
const MODEL = 'claude-opus-5-5';
const MEMORY_MESSAGES = 20;
const MAX_AGENT_ITERATIONS = 12;
const GRAPH = 'https://graph.facebook.com/v23.0';
// ----------------------------------------------------------------------------

const CRED = {
  whatsAppTrigger: { whatsAppTriggerApi: { id: 'REPLACE_ME', name: 'WhatsApp OAuth (Tali app)' } },
  whatsApp: { whatsAppApi: { id: 'REPLACE_ME', name: 'WhatsApp (Tali number)' } },
  agentSecret: { httpHeaderAuth: { id: 'REPLACE_ME', name: 'Tali agent secret' } },
  anthropic: { anthropicApi: { id: 'REPLACE_ME', name: 'Anthropic' } },
  postgres: { postgres: { id: 'REPLACE_ME', name: 'Tali Supabase Postgres (chat memory)' } },
};

const SRC = "$('Route').item.json";

// --- Agent tools -------------------------------------------------------------------
// [action, description shown to the model, params description or null]
const PERIODS =
  'today | yesterday | this_week | last_week | last_7_days | this_month | last_month | last_30_days | last_3_months | last_6_months | this_quarter | this_year | last_year | all_time | custom';
const TOOLS = [
  ['business_profile', 'Get the business name, currency, country, address and time zone.', null],
  [
    'list_items',
    'Search the business products and services with prices and stock. Use before recording sales or expenses to find the right item and price.',
    'JSON object, all optional: {search: part of the name, type: product | service, low_stock_only: boolean, limit: number up to 100}. Use {} to list everything.',
  ],
  [
    'upsert_item',
    'Add a new product or service, or update one (price, cost, name, stock). Only after the user confirmed.',
    'JSON object: {item_id: id or exact name of the item to update (omit to add, or to match by name), name: string, type: product | service, selling_price: number, cost_price: number (optional), quantity: whole number in stock for products (optional), description: string (optional)}',
  ],
  [
    'adjust_stock',
    'Change the stock of a product: add new stock, remove damaged stock, or set the counted quantity. Only after the user confirmed.',
    'JSON object: {item: item name or id, and exactly one of quantity_change: whole number (positive adds, negative removes) or set_quantity: whole number}',
  ],
  ['delete_item', 'Delete a product or service. Past sales keep their history. Only after the user confirmed.', 'JSON object: {item: item name or id}'],
  ['list_contacts', 'List or search customers and suppliers with their phone numbers.', 'JSON object, all optional: {type: customer | supplier, search: part of the name}'],
  [
    'record_transaction',
    'Record a sale or an expense through Tali (stock for products sold goes down automatically). Only after the user confirmed the summary.',
    'JSON object: {type: sale | expense, items: [{item: item name or id, quantity: whole number, unit_price: number (optional, this sale only)}], contact_name: customer or supplier name (optional), contact_phone: string (optional), discount: number (optional), payment_method: cash | card | bank_transfer | mobile_money, payment_status: paid | partially_paid | unpaid (optional), amount_paid: number (needed for partially_paid), date: YYYY-MM-DD (optional, default today)}',
  ],
  [
    'list_transactions',
    'List recent sales or expenses, filtered by period, customer or payment status. payment_status owing gives unpaid and part-paid ones.',
    `JSON object, all optional: {type: sale | expense, period: ${PERIODS}, from: YYYY-MM-DD, to: YYYY-MM-DD, contact: customer or supplier name, payment_status: paid | partially_paid | unpaid | owing, limit: number up to 50}`,
  ],
  [
    'record_payment',
    'Record money received for an unpaid or part-paid sale (or paid on an expense). Only after the user confirmed.',
    'JSON object: {transaction: the transaction ref or id, amount: number (omit to settle the full balance), payment_method: cash | card | bank_transfer | mobile_money (optional)}',
  ],
  [
    'delete_transaction',
    'Delete a sale or expense recorded by mistake, with its receipts, and put sold stock back. Only after the user confirmed.',
    'JSON object: {transaction: the transaction ref or id, restore_stock: boolean (default true)}',
  ],
  [
    'issue_document',
    'Create a receipt (paid sale) or invoice (money still owed) PDF. It is sent to the user automatically after your reply; never paste its link.',
    'JSON object: {transaction: the sale ref or id, type: receipt | invoice (optional)}',
  ],
  [
    'analytics',
    'Business performance for a period: sales, expenses, profit, comparison, top products, customers and expenses, money owed, low stock.',
    `JSON object: {period: ${PERIODS}, from: YYYY-MM-DD, to: YYYY-MM-DD (from and to only for custom)}`,
  ],
];

// --- Shared JavaScript for the Code nodes -------------------------------------------
const WA_HELPERS = String.raw`
const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const MENU_BUTTON = { id: 'menu', title: '📋 Menu' };
const wa = {
  text: (to, body) => ({ messaging_product: 'whatsapp', to, type: 'text', text: { body: cut(body, 4096), preview_url: false } }),
  buttons: (to, body, buttons) => ({
    messaging_product: 'whatsapp', to, type: 'interactive',
    interactive: { type: 'button', body: { text: cut(body, 1024) },
      action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: cut(b.id, 256), title: cut(b.title, 20) } })) } },
  }),
  list: (to, header, body, button, sections, footer) => ({
    messaging_product: 'whatsapp', to, type: 'interactive',
    interactive: { type: 'list', header: { type: 'text', text: cut(header, 60) }, body: { text: cut(body, 1024) },
      ...(footer ? { footer: { text: cut(footer, 60) } } : {}),
      action: { button: cut(button, 20), sections: sections.map((s) => ({ title: cut(s.title, 24),
        rows: s.rows.map((r) => ({ id: r.id, title: cut(r.title, 24), description: cut(r.description || '', 72) })) })) } },
  }),
  link: (to, body, label, url) => ({
    messaging_product: 'whatsapp', to, type: 'interactive',
    interactive: { type: 'cta_url', body: { text: cut(body, 1024) }, action: { name: 'cta_url', parameters: { display_text: cut(label, 20), url } } },
  }),
  document: (to, link, filename, caption) => ({ messaging_product: 'whatsapp', to, type: 'document', document: { link, filename, caption: cut(caption || '', 1024) } }),
};
`;

const MENU_JS = String.raw`
// The main menu. Ids are mapped to requests for the agent in MENU_PROMPTS.
const MENU_SECTIONS = [
  { title: 'Record', rows: [
    { id: 'sale', title: '💰 Record a sale', description: 'Log something you sold' },
    { id: 'expense', title: '🧾 Record an expense', description: 'Log money you spent' },
    { id: 'payment', title: '💵 Record a payment', description: 'A customer paid what they owed' },
  ] },
  { title: 'Products', rows: [
    { id: 'products', title: '📦 Products & stock', description: 'Prices and stock levels' },
    { id: 'add_product', title: '➕ Add/edit product', description: 'New item, new price or a stock count' },
  ] },
  { title: 'Documents', rows: [
    { id: 'receipt', title: '📄 Receipt / invoice', description: 'Send a PDF for a sale' },
    { id: 'recent', title: '📒 Recent transactions', description: 'Your latest sales and expenses' },
  ] },
  { title: 'Reports', rows: [
    { id: 'today', title: "📊 Today's summary", description: 'Sales, expenses and profit today' },
    { id: 'report', title: '📈 Business report', description: 'Any period: week, month, year' },
    { id: 'debts', title: '👥 Who owes me', description: 'Customers with unpaid balances' },
  ] },
];
const MENU_PROMPTS = {
  sale: 'I want to record a sale.',
  expense: 'I want to record an expense.',
  payment: 'A customer has paid money they owed me. Help me record the payment.',
  products: 'Show my products and stock levels.',
  add_product: 'I want to add a new product or service, or update one.',
  receipt: 'I want to send a receipt or invoice for a sale.',
  recent: 'Show my recent transactions.',
  today: "Give me today's summary.",
  report: 'I want a business report.',
  debts: 'Who owes me money?',
};
const menuMessage = (to, firstName, businessName) => wa.list(
  to,
  'Tali menu',
  (firstName ? 'Hi ' + firstName + ' 👋' : 'Hi 👋') + '\n\nWhat would you like to do for *' + businessName + '*?\n\n' +
    'Tap *Open menu* to pick an option, or just type what happened, e.g.\n_Sold 2 bags of rice to Musa for 90,000 cash_',
  'Open menu',
  MENU_SECTIONS,
  'Type menu any time to see this again',
);
`;

const EXTRACT_JS = String.raw`// ==== Configuration ==========================================================
const API_URL = 'https://mrdjlcvybphxeqmnbtpi.supabase.co/functions/v1/whatsapp-agent-api';
const APP_URL = 'https://app.tali.ng';
// =============================================================================

// One item per user message. Status updates (sent/delivered/read) give no items.
const out = [];
for (const item of $input.all()) {
  const v = item.json;
  const contacts = v.contacts || [];
  for (const m of v.messages || []) {
    const contact = contacts.find((c) => c.wa_id === m.from) || contacts[0] || {};
    let text = '';
    let replyId = null;
    if (m.type === 'text') text = (m.text && m.text.body) || '';
    else if (m.type === 'interactive') {
      const r = m.interactive.list_reply || m.interactive.button_reply || {};
      replyId = r.id || null;
      text = r.title || '';
    } else if (m.type === 'button') text = (m.button && m.button.text) || '';
    else text = (m.image && m.image.caption) || (m.document && m.document.caption) || '';
    out.push({ json: {
      api_url: API_URL,
      app_url: APP_URL,
      phone_number_id: v.metadata && v.metadata.phone_number_id,
      wa_id: m.from,
      message_id: m.id,
      profile_name: (contact.profile && contact.profile.name) || null,
      type: m.type,
      reply_id: replyId,
      text: text.trim().slice(0, 4000),
    } });
  }
}
return out;`;

const ROUTE_JS = String.raw`${WA_HELPERS}${MENU_JS}
// Decides what to do with each message: answer with a fixed message (route
// "reply", no AI needed) or hand it to the agent (route "agent").
const GREETING = /^(hi+|hello+|hey+|helo|hy|hiya|yo|good (morning|afternoon|evening|day)|menu|start|main menu|options|help|0)[\s!.👋]*$/i;
const out = [];
$input.all().forEach((item, i) => {
  const msg = $('Extract message').itemMatching(i).json;
  const res = item.json || {};
  const to = msg.wa_id;
  const reply = (...payloads) => out.push({ json: { ...msg, route: 'reply', outbound: payloads } });

  if (!res.ok) {
    reply(wa.buttons(to, '😕 Sorry, I could not reach Tali just now. Please try again in a minute.', [MENU_BUTTON]));
    return;
  }
  const s = res.data;
  if (s.duplicate) return; // Meta delivered this message twice

  if (s.status === 'unregistered') {
    reply(wa.link(to,
      '👋 Welcome to *Tali*!\n\nI couldn’t find a Tali account with this WhatsApp number (+' + to + ').\n\n' +
      'To use Tali on WhatsApp:\n1️⃣ Sign up or log in to the Tali web app\n2️⃣ Go to *Settings → Profile* and save this number as your phone number\n3️⃣ Come back here and say *hi*',
      'Open Tali', msg.app_url));
    return;
  }
  if (s.status === 'ambiguous') {
    reply(wa.link(to,
      '⚠️ This WhatsApp number is saved on more than one Tali account, so I can’t tell which one is yours.\n\n' +
      'Please remove it from the account you don’t use (*Settings → Profile*), then say *hi* again.',
      'Open Tali', msg.app_url));
    return;
  }
  if (s.status === 'no_business') {
    reply(wa.link(to,
      '👋 Hi' + (s.first_name ? ' ' + s.first_name : '') + '! Your Tali account is almost ready.\n\n' +
      'Please complete your *business profile* (business name, country and currency) in the Tali web app, then say *hi* here.',
      'Open Tali', msg.app_url));
    return;
  }

  const firstName = s.first_name || msg.profile_name || '';
  const business = (s.business && s.business.name) || 'your business';
  if (msg.reply_id === 'menu' || (msg.type === 'text' && GREETING.test(msg.text))) {
    reply(menuMessage(to, firstName, business));
    return;
  }
  if (msg.type === 'audio') {
    reply(wa.buttons(to, '🎙️ I can’t listen to voice notes yet. Please type it instead, e.g. _Sold 3 crates of eggs to Ada, paid cash_.', [MENU_BUTTON]));
    return;
  }
  if (['image', 'video', 'document', 'sticker'].includes(msg.type) && !msg.text) {
    reply(wa.buttons(to, '📎 I can’t read files or photos yet. Please type the details instead.', [MENU_BUTTON]));
    return;
  }
  if (!['text', 'interactive', 'button', 'image', 'document', 'video'].includes(msg.type)) {
    reply(wa.buttons(to, 'I can only read text messages for now. Type what you need, or tap Menu.', [MENU_BUTTON]));
    return;
  }

  let text = msg.text;
  if (msg.reply_id && MENU_PROMPTS[msg.reply_id]) text = MENU_PROMPTS[msg.reply_id];
  else if (msg.reply_id === 'yes') text = 'Yes';
  else if (msg.reply_id === 'no') text = 'No';
  if (!text) {
    reply(menuMessage(to, firstName, business));
    return;
  }
  out.push({ json: {
    ...msg,
    route: 'agent',
    agent_text: text,
    session: { first_name: firstName, business: s.business },
    today: s.today,
    timezone: s.timezone,
  } });
});
return out;`;

const EXPLODE_JS = String.raw`// One item per WhatsApp message to send.
return $input.all().flatMap((item) =>
  (item.json.outbound || []).map((payload) => ({ json: { phone_number_id: item.json.phone_number_id, payload } })));`;

const PREPARE_JS = String.raw`${WA_HELPERS}
// Turns the agent's answer into WhatsApp messages:
// - the text, with a Menu button (plus Yes/No or quick choices from markers);
// - one document per receipt or invoice the agent created in this turn.
const out = [];
$input.all().forEach((item, i) => {
  const src = $('Route').itemMatching(i).json;
  const to = src.wa_id;
  const send = (payload) => out.push({ json: { phone_number_id: src.phone_number_id, payload } });

  let text = String(item.json.output || '').trim();
  let buttons = [MENU_BUTTON];
  const marker = text.match(/\n?\s*\[\[\s*(confirm|buttons\s*:([^\]]*))\s*\]\]\s*$/i);
  if (marker) {
    text = text.slice(0, marker.index).trim();
    if (/^confirm/i.test(marker[1])) {
      buttons = [{ id: 'yes', title: '✅ Yes' }, { id: 'no', title: '❌ No' }, MENU_BUTTON];
    } else {
      const options = marker[2].split('|').map((o) => o.trim()).filter(Boolean).slice(0, 2);
      buttons = [...options.map((o, n) => ({ id: 'quick_' + n, title: o })), MENU_BUTTON];
    }
  }
  text = text.replace(/\[\[[^\]]*\]\]/g, '').trim() || 'Done ✅';

  if (text.length <= 1024) {
    send(wa.buttons(to, text, buttons));
  } else {
    while (text.length > 4000) {
      let at = text.lastIndexOf('\n', 4000);
      if (at < 2000) at = 4000;
      send(wa.text(to, text.slice(0, at)));
      text = text.slice(at).trim();
    }
    send(wa.text(to, text));
    send(wa.buttons(to, buttons.length > 1 ? 'Choose an option:' : 'Anything else?', buttons));
  }

  for (const step of item.json.intermediateSteps || []) {
    let obs = step.observation;
    try {
      if (typeof obs === 'string') obs = JSON.parse(obs);
      if (Array.isArray(obs)) obs = obs[0];
      if (obs && typeof obs.response === 'string') obs = JSON.parse(obs.response);
    } catch (e) {
      continue;
    }
    const d = obs && obs.ok && obs.data;
    if (d && d.url && d.filename && (d.type === 'receipt' || d.type === 'invoice')) {
      send(wa.document(to, d.url, d.filename, d.caption));
    }
  }
});
return out;`;

const AGENT_ERROR_JS = String.raw`${WA_HELPERS}
return $input.all().map((item, i) => {
  const src = $('Route').itemMatching(i).json;
  return { json: { phone_number_id: src.phone_number_id, payload: wa.buttons(src.wa_id,
    '😕 Sorry, I couldn’t finish that just now. Nothing new was saved unless I told you so. Please try again, or tap Menu.',
    [MENU_BUTTON]) } };
});`;

// --- System prompt ---------------------------------------------------------------
const prompt = readFileSync(join(here, 'system-prompt.md'), 'utf8')
  .replace('{{SESSION}}', `{{ JSON.stringify(${SRC}.session) }}`)
  .replace('{{TODAY}}', `{{ ${SRC}.today }}`)
  .replace('{{TIMEZONE}}', `{{ ${SRC}.timezone }}`)
  .replace('{{APP_URL}}', `{{ ${SRC}.app_url }}`);
if (/\{\{(SESSION|TODAY|TIMEZONE|APP_URL)\}\}/.test(prompt)) throw new Error('Unreplaced placeholder in prompt');

// --- Nodes ------------------------------------------------------------------------
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const nodes = [];
const connections = {};
const node = (name, type, typeVersion, position, parameters, extra = {}) => {
  nodes.push({ id: id(), name, type, typeVersion, position, parameters, ...extra });
  return name;
};
const link = (from, to, type = 'main', fromIndex = 0) => {
  connections[from] ??= {};
  connections[from][type] ??= [];
  while (connections[from][type].length <= fromIndex) connections[from][type].push([]);
  connections[from][type][fromIndex].push({ node: to, type, index: 0 });
};
const graphPost = (urlExpr, bodyExpr) => ({
  method: 'POST',
  url: urlExpr,
  authentication: 'predefinedCredentialType',
  nodeCredentialType: 'whatsAppApi',
  sendBody: true,
  specifyBody: 'json',
  jsonBody: bodyExpr,
});

node('WhatsApp Trigger', 'n8n-nodes-base.whatsAppTrigger', 1, [0, 300], { updates: ['messages'] }, {
  credentials: CRED.whatsAppTrigger,
});
node('Extract message', 'n8n-nodes-base.code', 2, [220, 300], { jsCode: EXTRACT_JS });
node(
  'Typing indicator',
  'n8n-nodes-base.httpRequest',
  4.2,
  [440, 300],
  {
    ...graphPost(
      `=${GRAPH}/{{ $json.phone_number_id }}/messages`,
      '={{ JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: $json.message_id, typing_indicator: { type: "text" } }) }}',
    ),
    options: { timeout: 10000 },
  },
  { credentials: CRED.whatsApp, onError: 'continueRegularOutput', notes: 'Marks the message read and shows "typing…". Failures are ignored.' },
);
node(
  'Tali session',
  'n8n-nodes-base.httpRequest',
  4.2,
  [660, 300],
  {
    method: 'POST',
    url: "={{ $('Extract message').item.json.api_url }}",
    authentication: 'genericCredentialType',
    genericAuthType: 'httpHeaderAuth',
    sendBody: true,
    specifyBody: 'json',
    jsonBody:
      "={{ JSON.stringify({ action: 'session', wa_id: $('Extract message').item.json.wa_id, params: { message_id: $('Extract message').item.json.message_id } }) }}",
    options: { timeout: 30000, response: { response: { neverError: true } } },
  },
  { credentials: CRED.agentSecret, notes: 'Finds the Tali user whose profile phone matches this WhatsApp number.' },
);
node('Route', 'n8n-nodes-base.code', 2, [880, 300], { jsCode: ROUTE_JS }, {
  notes: 'Menu, greetings, unregistered numbers and unsupported messages get fixed replies; everything else goes to the agent.',
});

const ruleFor = (value) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: id(), leftValue: '={{ $json.route }}', rightValue: value, operator: { type: 'string', operation: 'equals' } }],
    combinator: 'and',
  },
  renameOutput: true,
  outputKey: value,
});
node('Agent or reply?', 'n8n-nodes-base.switch', 3.2, [1100, 300], {
  rules: { values: [ruleFor('agent'), ruleFor('reply')] },
  options: {},
});

node('Tali Agent', '@n8n/n8n-nodes-langchain.agent', 1.7, [1360, 180], {
  promptType: 'define',
  text: '={{ $json.agent_text }}',
  options: { systemMessage: `=${prompt}`, maxIterations: MAX_AGENT_ITERATIONS, returnIntermediateSteps: true },
}, { onError: 'continueErrorOutput' });

node('Claude', '@n8n/n8n-nodes-langchain.lmChatAnthropic', 1.3, [1200, 460], {
  model: { __rl: true, mode: 'id', value: MODEL },
  options: { maxTokensToSample: 4096 },
}, { credentials: CRED.anthropic });

node('Chat memory', '@n8n/n8n-nodes-langchain.memoryPostgresChat', 1.3, [1340, 460], {
  sessionIdType: 'customKey',
  sessionKey: `={{ 'wa:' + ${SRC}.wa_id }}`,
  tableName: 'n8n_chat_histories',
  contextWindowLength: MEMORY_MESSAGES,
}, { credentials: CRED.postgres });

link('WhatsApp Trigger', 'Extract message');
link('Extract message', 'Typing indicator');
link('Typing indicator', 'Tali session');
link('Tali session', 'Route');
link('Route', 'Agent or reply?');
link('Agent or reply?', 'Tali Agent', 'main', 0);
link('Claude', 'Tali Agent', 'ai_languageModel');
link('Chat memory', 'Tali Agent', 'ai_memory');

TOOLS.forEach(([action, description, paramsDesc], i) => {
  const desc = paramsDesc && paramsDesc.replace(/"/g, '');
  if (desc && /\{\{|\}\}/.test(desc)) throw new Error(`Description for ${action} contains {{ or }}`);
  const params = desc ? `$fromAI('params', "${desc}", 'json')` : '{}';
  const name = node(
    action,
    'n8n-nodes-base.httpRequestTool',
    4.2,
    [1480 + (i % 6) * 150, 460 + Math.floor(i / 6) * 170],
    {
      descriptionType: 'manual',
      toolDescription: description,
      method: 'POST',
      url: `={{ ${SRC}.api_url }}`,
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendBody: true,
      specifyBody: 'json',
      jsonBody: `={{ JSON.stringify({ action: '${action}', wa_id: ${SRC}.wa_id, params: ${params} }) }}`,
      options: { timeout: 60000 },
    },
    { credentials: CRED.agentSecret },
  );
  link(name, 'Tali Agent', 'ai_tool');
});

node('Prepare replies', 'n8n-nodes-base.code', 2, [1700, 120], { jsCode: PREPARE_JS });
node('Agent error reply', 'n8n-nodes-base.code', 2, [1700, 300], { jsCode: AGENT_ERROR_JS });
node('Fixed replies', 'n8n-nodes-base.code', 2, [1360, 640], { jsCode: EXPLODE_JS });
node(
  'Send to WhatsApp',
  'n8n-nodes-base.httpRequest',
  4.2,
  [1960, 300],
  {
    ...graphPost(`=${GRAPH}/{{ $json.phone_number_id }}/messages`, '={{ JSON.stringify($json.payload) }}'),
    // One at a time, in order, so the text arrives before its PDF.
    options: { timeout: 20000, batching: { batch: { batchSize: 1, batchInterval: 250 } } },
  },
  { credentials: CRED.whatsApp },
);

link('Tali Agent', 'Prepare replies', 'main', 0);
link('Tali Agent', 'Agent error reply', 'main', 1);
link('Agent or reply?', 'Fixed replies', 'main', 1);
link('Prepare replies', 'Send to WhatsApp');
link('Agent error reply', 'Send to WhatsApp');
link('Fixed replies', 'Send to WhatsApp');

const workflow = {
  name: 'Tali WhatsApp Agent',
  nodes,
  connections,
  settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all' },
  pinData: {},
  meta: { templateCredsSetupCompleted: false },
};

const outPath = join(here, 'tali-whatsapp-agent.json');
writeFileSync(outPath, JSON.stringify(workflow, null, 2) + '\n');
console.log(`Wrote ${outPath} (${nodes.length} nodes, ${TOOLS.length} tools)`);
