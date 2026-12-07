// Builds n8n/tali-whatsapp-agent.json from this file and n8n/system-prompt.md.
// Run: node n8n/build-workflow.mjs
//
// The workflow:
//   WhatsApp Trigger -> Extract message -> Typing indicator -> Tali session
//   -> Build agent input -> Tali Agent (Claude + Postgres memory + 16 Tali tools)
//   -> Prepare replies -> Send text / Send document
//
// Each tool posts { action, wa_id, params } to the whatsapp-agent-api edge
// function. wa_id comes from the WhatsApp webhook, never from the model.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// --- Things you may want to change -----------------------------------------
const MODEL = 'claude-opus-5-5';
const MEMORY_MESSAGES = 20;
const MAX_AGENT_ITERATIONS = 12;
// ----------------------------------------------------------------------------

const CRED = {
  whatsAppTrigger: { whatsAppTriggerApi: { id: 'REPLACE_ME', name: 'WhatsApp OAuth (Tali app)' } },
  whatsApp: { whatsAppApi: { id: 'REPLACE_ME', name: 'WhatsApp (Tali number)' } },
  agentSecret: { httpHeaderAuth: { id: 'REPLACE_ME', name: 'Tali agent secret' } },
  anthropic: { anthropicApi: { id: 'REPLACE_ME', name: 'Anthropic' } },
  postgres: { postgres: { id: 'REPLACE_ME', name: 'Tali Supabase Postgres (chat memory)' } },
};

const SRC = "$('Build agent input').item.json";

// --- Tools -------------------------------------------------------------------
// [action, description shown to the model, params description or null]
const TOOLS = [
  [
    'signup',
    'Create a new Tali account and business for this WhatsApp number. Only after the user confirmed the details. Only when the number is not linked.',
    'JSON object: {"first_name": string, "last_name": string (optional), "email": string, "business_name": string, "country": ISO 3166 two-letter code like "NG", "currency": ISO 4217 code like "NGN"}',
  ],
  [
    'request_link_code',
    'Email a 6-digit code to an existing Tali user so they can connect this WhatsApp number to their account.',
    'JSON object: {"email": the email they use to log in to Tali}',
  ],
  [
    'verify_link_code',
    'Check the 6-digit code the user received by email and connect this WhatsApp number to their Tali account.',
    'JSON object: {"code": "6 digits", "business_name", "country", "currency" (these three only if a previous call returned NEEDS_BUSINESS_PROFILE)}',
  ],
  ['business_profile', 'Get the business name, currency, country, address and time zone.', null],
  [
    'list_items',
    'Search the business products and services with their prices and stock. Use before recording sales or expenses to find the right item and price.',
    'JSON object, all optional: {"search": part of the name, "type": "product" | "service", "low_stock_only": boolean, "limit": number up to 100}. Use {} to list everything.',
  ],
  [
    'upsert_item',
    'Add a new product or service, or update an existing one (price, cost, name, stock). Ask for confirmation first.',
    'JSON object: {"item_id": id or exact name of an existing item to update (omit to add or match by name), "name": string, "type": "product" | "service", "selling_price": number, "cost_price": number (optional), "quantity": stock count for products (optional), "description": string (optional)}',
  ],
  [
    'adjust_stock',
    'Change the stock of a product: add new stock, remove damaged stock, or set the counted quantity. Ask for confirmation first.',
    'JSON object: {"item": item name or id, and exactly one of "quantity_change": number (positive adds, negative removes) or "set_quantity": number}',
  ],
  [
    'delete_item',
    'Delete a product or service. Past sales keep their history. Ask for explicit confirmation first.',
    'JSON object: {"item": item name or id}',
  ],
  [
    'list_contacts',
    'List or search customers and suppliers with their phone numbers.',
    'JSON object, all optional: {"type": "customer" | "supplier", "search": part of the name}',
  ],
  [
    'record_transaction',
    'Record a sale or an expense, update stock, and save the customer or supplier. Only after the user confirmed the summary.',
    'JSON object: {"type": "sale" | "expense", "items": [{"item": item name or id, "quantity": number, "unit_price": number (optional, overrides the saved price for this sale only)}], "contact_name": customer or supplier name (optional), "contact_phone": string (optional), "discount": number (optional), "payment_method": "cash" | "card" | "bank_transfer" | "mobile_money", "payment_status": "paid" | "partially_paid" | "unpaid" (optional), "amount_paid": number (required for partially_paid), "date": "YYYY-MM-DD" (optional, default today)}',
  ],
  [
    'list_transactions',
    'List recent sales or expenses, filtered by period, customer or payment status. Use payment_status "owing" to see unpaid and part-paid ones.',
    'JSON object, all optional: {"type": "sale" | "expense", "period": "today" | "yesterday" | "this_week" | "last_week" | "last_7_days" | "this_month" | "last_month" | "last_30_days" | "this_quarter" | "this_year" | "last_year" | "all_time" | "custom", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "contact": customer or supplier name, "payment_status": "paid" | "partially_paid" | "unpaid" | "owing", "limit": number up to 50}',
  ],
  [
    'record_payment',
    'Record money received against an unpaid or part-paid sale (or paid against an expense). Ask for confirmation first.',
    'JSON object: {"transaction": the transaction ref or id, "amount": number (omit to settle the full balance), "payment_method": "cash" | "card" | "bank_transfer" | "mobile_money" (optional)}',
  ],
  [
    'delete_transaction',
    'Delete a sale or expense recorded by mistake, with its receipts, and put the stock back. Ask for explicit confirmation first.',
    'JSON object: {"transaction": the transaction ref or id, "restore_stock": boolean (default true)}',
  ],
  [
    'issue_document',
    'Create a receipt (paid sale) or invoice (unpaid or part-paid sale) PDF. The PDF is sent to the user automatically after your reply; do not paste its link.',
    'JSON object: {"transaction": the sale ref or id, "type": "receipt" | "invoice" (optional)}',
  ],
  [
    'analytics',
    'Business performance for a period: sales, expenses, profit, change against the previous period, top products, top customers, top expenses, money owed, low stock.',
    'JSON object: {"period": "today" | "yesterday" | "this_week" | "last_week" | "last_7_days" | "this_month" | "last_month" | "last_30_days" | "this_quarter" | "this_year" | "last_year" | "all_time" | "custom", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" (from/to only for custom)}',
  ],
  [
    'unlink',
    'Disconnect this WhatsApp number from the Tali account. Ask for explicit confirmation first.',
    null,
  ],
];

// --- Code node sources ---------------------------------------------------------
const EXTRACT_JS = String.raw`// ==== Configuration: set your Supabase project ref here =====================
const API_URL = 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/whatsapp-agent-api';
const APP_URL = 'https://app.tali.ng';
// =============================================================================

// Turns WhatsApp webhook payloads into one item per user message.
// Status updates (sent/delivered/read) produce no items, so the run ends.
const out = [];
for (const item of $input.all()) {
  const v = item.json;
  const messages = v.messages || [];
  const contacts = v.contacts || [];
  const phoneNumberId = v.metadata && v.metadata.phone_number_id;
  for (const m of messages) {
    const contact = contacts.find((c) => c.wa_id === m.from) || contacts[0] || {};
    let text = '';
    switch (m.type) {
      case 'text':
        text = (m.text && m.text.body) || '';
        break;
      case 'interactive':
        text =
          (m.interactive.button_reply && m.interactive.button_reply.title) ||
          (m.interactive.list_reply && m.interactive.list_reply.title) ||
          '';
        break;
      case 'button':
        text = (m.button && m.button.text) || '';
        break;
      case 'image':
      case 'document':
        text = '[The user sent a ' + m.type + (m.image?.caption || m.document?.caption ? ' with the caption: "' + (m.image?.caption || m.document?.caption) + '"' : '') + '. You cannot read files yet; ask them to type the details.]';
        break;
      case 'audio':
        text = '[The user sent a voice note. You cannot listen to voice notes yet; ask them to type the message.]';
        break;
      default:
        text = '[The user sent a ' + m.type + ' message, which is not supported. Ask them to type their request.]';
    }
    out.push({
      json: {
        api_url: API_URL,
        app_url: APP_URL,
        phone_number_id: phoneNumberId,
        wa_id: m.from,
        message_id: m.id,
        profile_name: (contact.profile && contact.profile.name) || null,
        type: m.type,
        text: text.slice(0, 4000),
      },
    });
  }
}
return out;`;

const BUILD_INPUT_JS = String.raw`// Drops messages Meta delivered twice and merges the session into the item.
const out = [];
$input.all().forEach((item, i) => {
  const msg = $('Extract message').itemMatching(i).json;
  const res = item.json || {};
  if (!res.ok) {
    throw new Error('Tali session call failed: ' + JSON.stringify(res.error || res));
  }
  if (res.data.duplicate) return; // already handled
  out.push({
    json: {
      ...msg,
      session: res.data,
      today: res.data.today || new Date().toISOString().slice(0, 10),
      timezone: res.data.timezone || 'Africa/Lagos',
    },
  });
});
return out;`;

const PREPARE_JS = String.raw`// One text reply (split to WhatsApp's 4096-character limit), then one document
// message per receipt or invoice the agent created in this turn.
const out = [];
$input.all().forEach((item, i) => {
  const src = $('Build agent input').itemMatching(i).json;
  const base = { wa_id: src.wa_id, phone_number_id: src.phone_number_id };

  let text = String(item.json.output || '').trim() || 'Done.';
  while (text.length > 4000) {
    let cut = text.lastIndexOf('\n', 4000);
    if (cut < 2000) cut = 4000;
    out.push({ json: { ...base, kind: 'text', text: text.slice(0, cut) } });
    text = text.slice(cut).trim();
  }
  out.push({ json: { ...base, kind: 'text', text } });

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
      out.push({ json: { ...base, kind: 'document', url: d.url, filename: d.filename, caption: d.caption || '' } });
    }
  }
});
return out;`;

// --- System prompt -------------------------------------------------------------
const prompt = readFileSync(join(here, 'system-prompt.md'), 'utf8')
  .replace('{{SESSION}}', `{{ JSON.stringify(${SRC}.session) }}`)
  .replace('{{TODAY}}', `{{ ${SRC}.today }}`)
  .replace('{{TIMEZONE}}', `{{ ${SRC}.timezone }}`)
  .replace('{{APP_URL}}', `{{ ${SRC}.app_url }}`);
if (/\{\{(SESSION|TODAY|TIMEZONE|APP_URL)\}\}/.test(prompt)) throw new Error('Unreplaced placeholder in prompt');

// --- Nodes ---------------------------------------------------------------------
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

const taliPost = (bodyExpr) => ({
  method: 'POST',
  url: `={{ ${SRC}.api_url }}`,
  authentication: 'genericCredentialType',
  genericAuthType: 'httpHeaderAuth',
  sendBody: true,
  specifyBody: 'json',
  jsonBody: bodyExpr,
  options: { timeout: 60000 },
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
    method: 'POST',
    url: "=https://graph.facebook.com/v23.0/{{ $json.phone_number_id }}/messages",
    authentication: 'predefinedCredentialType',
    nodeCredentialType: 'whatsAppApi',
    sendBody: true,
    specifyBody: 'json',
    jsonBody:
      '={{ JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: $json.message_id, typing_indicator: { type: "text" } }) }}',
    options: { timeout: 10000 },
  },
  { credentials: CRED.whatsApp, onError: 'continueRegularOutput', notes: 'Marks the message read and shows "typing..." while the agent works. Failures are ignored.' },
);

node(
  'Tali session',
  'n8n-nodes-base.httpRequest',
  4.2,
  [660, 300],
  {
    ...taliPost(
      "={{ JSON.stringify({ action: 'session', wa_id: $('Extract message').item.json.wa_id, params: { message_id: $('Extract message').item.json.message_id, profile_name: $('Extract message').item.json.profile_name } }) }}",
    ),
    url: "={{ $('Extract message').item.json.api_url }}",
  },
  { credentials: CRED.agentSecret },
);

node('Build agent input', 'n8n-nodes-base.code', 2, [880, 300], { jsCode: BUILD_INPUT_JS });

node(
  'Tali Agent',
  '@n8n/n8n-nodes-langchain.agent',
  1.7,
  [1160, 300],
  {
    promptType: 'define',
    text: '={{ $json.text }}',
    options: {
      systemMessage: `=${prompt}`,
      maxIterations: MAX_AGENT_ITERATIONS,
      returnIntermediateSteps: true,
    },
  },
  { onError: 'continueErrorOutput' },
);

node('Claude', '@n8n/n8n-nodes-langchain.lmChatAnthropic', 1.3, [1000, 560], {
  model: { __rl: true, mode: 'id', value: MODEL },
  options: { maxTokensToSample: 4096 },
}, { credentials: CRED.anthropic });

node('Chat memory', '@n8n/n8n-nodes-langchain.memoryPostgresChat', 1.3, [1140, 560], {
  sessionIdType: 'customKey',
  sessionKey: `={{ 'wa:' + ${SRC}.wa_id }}`,
  tableName: 'n8n_chat_histories',
  contextWindowLength: MEMORY_MESSAGES,
}, { credentials: CRED.postgres });

link('WhatsApp Trigger', 'Extract message');
link('Extract message', 'Typing indicator');
link('Typing indicator', 'Tali session');
link('Tali session', 'Build agent input');
link('Build agent input', 'Tali Agent');
link('Claude', 'Tali Agent', 'ai_languageModel');
link('Chat memory', 'Tali Agent', 'ai_memory');

TOOLS.forEach(([action, description, paramsDesc], i) => {
  // Keep quotes and braces-pairs out of the text: it sits inside an n8n expression.
  const desc = paramsDesc && paramsDesc.replace(/"/g, '');
  if (desc && /\{\{|\}\}/.test(desc)) throw new Error(`Description for ${action} contains {{ or }}`);
  const params = desc ? `$fromAI('params', "${desc}", 'json')` : '{}';
  const name = node(
    action,
    'n8n-nodes-base.httpRequestTool',
    4.2,
    [1280 + (i % 8) * 150, 560 + Math.floor(i / 8) * 180],
    {
      descriptionType: 'manual',
      toolDescription: description,
      ...taliPost(`={{ JSON.stringify({ action: '${action}', wa_id: ${SRC}.wa_id, params: ${params} }) }}`),
    },
    { credentials: CRED.agentSecret },
  );
  link(name, 'Tali Agent', 'ai_tool');
});

node('Prepare replies', 'n8n-nodes-base.code', 2, [1500, 200], { jsCode: PREPARE_JS });

node('Text or document?', 'n8n-nodes-base.switch', 3.2, [1720, 200], {
  rules: {
    values: [
      {
        conditions: {
          options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
          conditions: [
            { id: id(), leftValue: '={{ $json.kind }}', rightValue: 'text', operator: { type: 'string', operation: 'equals' } },
          ],
          combinator: 'and',
        },
        renameOutput: true,
        outputKey: 'text',
      },
      {
        conditions: {
          options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
          conditions: [
            { id: id(), leftValue: '={{ $json.kind }}', rightValue: 'document', operator: { type: 'string', operation: 'equals' } },
          ],
          combinator: 'and',
        },
        renameOutput: true,
        outputKey: 'document',
      },
    ],
  },
  options: {},
});

node('Send text', 'n8n-nodes-base.whatsApp', 1, [1960, 100], {
  operation: 'send',
  phoneNumberId: '={{ $json.phone_number_id }}',
  recipientPhoneNumber: '={{ $json.wa_id }}',
  textBody: '={{ $json.text }}',
  additionalFields: {},
}, { credentials: CRED.whatsApp });

node('Send document', 'n8n-nodes-base.whatsApp', 1, [1960, 300], {
  operation: 'send',
  phoneNumberId: '={{ $json.phone_number_id }}',
  recipientPhoneNumber: '={{ $json.wa_id }}',
  messageType: 'document',
  mediaPath: 'useMediaLink',
  mediaLink: '={{ $json.url }}',
  additionalFields: { mediaFilename: '={{ $json.filename }}', mediaCaption: '={{ $json.caption }}' },
}, { credentials: CRED.whatsApp });

node('Send error reply', 'n8n-nodes-base.whatsApp', 1, [1500, 420], {
  operation: 'send',
  phoneNumberId: `={{ ${SRC}.phone_number_id }}`,
  recipientPhoneNumber: `={{ ${SRC}.wa_id }}`,
  textBody: "Sorry, I couldn't finish that just now. Please try again in a moment.",
  additionalFields: {},
}, { credentials: CRED.whatsApp });

link('Tali Agent', 'Prepare replies', 'main', 0);
link('Tali Agent', 'Send error reply', 'main', 1);
link('Prepare replies', 'Text or document?');
link('Text or document?', 'Send text', 'main', 0);
link('Text or document?', 'Send document', 'main', 1);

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
