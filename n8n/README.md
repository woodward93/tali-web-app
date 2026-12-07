# Tali WhatsApp agent (n8n)

Tali users chat with a WhatsApp number to record sales and expenses, manage products and services, track who owes them, send receipts and invoices, and ask how the business is doing. New users can sign up from WhatsApp; existing users connect their account with a code sent to their email. Everything is written to the existing Tali Supabase database, so it shows up in the web app straight away.

## How it fits together

```
WhatsApp user
   │  (Meta WhatsApp Cloud API webhook)
   ▼
n8n: WhatsApp Trigger → Extract message → Typing indicator → Tali session ─┐
                                                                           ▼
     Tali Agent (Claude claude-opus-5-5, Postgres chat memory, 16 HTTP tools)
                                                                           │
     Prepare replies → Send text / Send document (receipt or invoice PDF) ◄┘
   │
   │  every tool: POST { action, wa_id, params }  + header x-tali-agent-secret
   ▼
Supabase edge function: whatsapp-agent-api  (service role, scoped to the linked business)
   ▼
Tali Postgres: businesses, user_profiles, contacts, inventory_items, transactions, receipts_invoices
              + whatsapp_links, whatsapp_link_codes, whatsapp_processed_messages, n8n_chat_histories
```

Design choices worth knowing:

- **All business logic lives in one edge function**, not in n8n nodes. It mirrors the web app (same item snapshot in `transactions.items`, same stock updates, same receipt/invoice rule, same "low stock = 5 or fewer" rule), and DB triggers such as plan usage limits still apply.
- **The model never chooses whose data it touches.** `wa_id` comes from Meta's webhook and is written into each tool call by n8n; the model only fills `params`. The function looks up the business linked to that number.
- **Writes need a "YES"**: the system prompt makes the agent show a summary and wait for confirmation before recording, editing or deleting anything.
- **Receipts and invoices** are rendered as PDFs on the server, stored in a private bucket, and sent as WhatsApp documents through a signed link that expires after a day. The model never handles the link.
- **Meta retries** are ignored: each WhatsApp message id is recorded once.

## Files

| Path | What it is |
|---|---|
| `supabase/migrations/20261207120000_whatsapp_agent.sql` | New tables, email lookup function, private `whatsapp-documents` bucket |
| `supabase/functions/whatsapp-agent-api/` | The tool gateway (Deno). `tests/` has unit tests |
| `n8n/tali-whatsapp-agent.json` | Import this into n8n |
| `n8n/system-prompt.md`, `n8n/build-workflow.mjs` | Source of the workflow. Edit these, then run `node n8n/build-workflow.mjs` to regenerate the JSON |

## What I need from you for the Meta setup

1. **Meta App ID** and **App Secret** (App settings → Basic). n8n's WhatsApp Trigger uses these to register the webhook.
2. **WhatsApp Business Account ID** (WABA ID).
3. **Phone number ID** of the Tali WhatsApp number (WhatsApp → API Setup). The workflow reads it from each webhook, so this is just for checking.
4. **A permanent access token** from a System User in Meta Business Settings with the `whatsapp_business_messaging` and `whatsapp_business_management` permissions, assigned to the app and the WABA. The temporary 24-hour token from API Setup works for a first test only.
5. Confirmation that the number is **registered and out of test mode** (display name approved), or, while testing, the phone numbers you added as test recipients.

Put these straight into n8n credentials and Supabase secrets, not into chat or into the repo.

## Setup

### 1. Database

Apply the migration to the Tali project (Supabase CLI linked to the project, or paste it into the SQL editor):

```bash
supabase db push
```

### 2. Edge function

Generate a long random secret and save it; n8n and the function share it:

```bash
openssl rand -hex 32
```

Set the function's secrets (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically; `RESEND_API_KEY` is the one `send-contact-email` already uses):

```bash
supabase secrets set WHATSAPP_AGENT_SECRET=<the secret> TALI_APP_URL=https://app.tali.ng WHATSAPP_EMAIL_FROM="Tali <no-reply@tali.ng>" TALI_DEFAULT_TIMEZONE=Africa/Lagos
```

Deploy it with JWT verification off (the shared secret is the authentication):

```bash
supabase functions deploy whatsapp-agent-api --no-verify-jwt
```

Check it answers (should return `{"ok":true,"data":{"duplicate":false,"linked":false,...}}`):

```bash
curl -s -X POST "https://<project-ref>.supabase.co/functions/v1/whatsapp-agent-api" -H "x-tali-agent-secret: <the secret>" -H "Content-Type: application/json" -d '{"action":"session","wa_id":"2348000000000"}'
```

Supabase Auth must be allowed to send the sign-up invite email: check Authentication → Email templates → "Invite user", and add `https://app.tali.ng/auth/reset-password` to Authentication → URL configuration → Redirect URLs.

### 3. Chat memory database user (recommended)

n8n needs a direct Postgres connection for conversation memory. Give it a role that can only touch that one table, in the SQL editor:

```sql
create role n8n_memory with login password '<strong password>';
grant usage on schema public to n8n_memory;
grant select, insert, delete on public.n8n_chat_histories to n8n_memory;
grant usage on sequence public.n8n_chat_histories_id_seq to n8n_memory;
create policy "n8n memory role" on public.n8n_chat_histories for all to n8n_memory using (true) with check (true);
```

Connect through the Supabase pooler (Project Settings → Database → Connection string → Session pooler): host `aws-0-<region>.pooler.supabase.com`, port `5432`, user `n8n_memory.<project-ref>`, database `postgres`, SSL on.

### 4. n8n

Needs a recent n8n (1.90 or later) with the AI Agent nodes.

1. **Import** `n8n/tali-whatsapp-agent.json` (Workflows → Import from file).
2. Create these **credentials** and select them on the nodes marked with a warning:
   - *WhatsApp OAuth API* (WhatsApp Trigger): Client ID = Meta App ID, Client Secret = App Secret.
   - *WhatsApp API* (Typing indicator, Send text, Send document, Send error reply): Access Token = the permanent token, Business Account ID = WABA ID.
   - *Header Auth* (Tali session and the 16 tool nodes): Name `x-tali-agent-secret`, Value = the secret from step 2.
   - *Anthropic* (Claude): an Anthropic API key.
   - *Postgres* (Chat memory): the pooler details from step 3.
3. Open **Extract message** and set `API_URL` to `https://<project-ref>.supabase.co/functions/v1/whatsapp-agent-api` (and `APP_URL` if different).
4. **Activate** the workflow. The WhatsApp Trigger registers its webhook with the Meta app for the `messages` field. A Meta app has one webhook URL, so if something else already uses it, the trigger takes it over.

### 5. Test

Message the WhatsApp number and try, in order:

- "Hi" → onboarding (sign up, or connect an existing account with the emailed code).
- "Add rice 50kg, product, sells for 45000, cost 38000, 20 in stock" → confirm → appears in Inventory on the web app.
- "Sold 2 rice to Musa, he paid 50000 by transfer" → summary → YES → part-paid sale, stock 18.
- "Send Musa an invoice" → PDF arrives in the chat.
- "Musa paid the balance" → payment recorded, then "send the receipt".
- "Spent 15000 on fuel" → offers to add Fuel as an expense item, then records it.
- "How did I do this week?" / "Who owes me?" / "What's running low?"
- Send the same message quickly twice, or a voice note, to see the guards.

To run the function's unit tests (dates, helpers, PDF rendering):

```bash
cd supabase/functions/whatsapp-agent-api && deno test --allow-net --allow-env tests/
```

## Things to know

- **Model settings.** The Claude node uses `claude-opus-5-5`. This model rejects sampling settings, so leave *Temperature*, *Top P* and *Top K* unset in the node's options; if n8n still reports an error about temperature, update n8n. You can switch the model in the Claude node at any time.
- **Execution data.** The workflow does not save data for successful runs, because messages contain customers' financial details. Turn it on in workflow settings while debugging.
- **The 24-hour window.** The agent only replies to messages, so it always works inside WhatsApp's customer service window. Proactive messages (daily summaries, payment reminders to customers) would need approved message templates; that is a good next step.
- **Sending receipts to customers.** The owner gets the PDF and forwards it. Sending it straight to the customer from the Tali number is a business-initiated message and needs a template too.
- **Not handled yet:** voice notes and photos of receipts (the agent asks the user to type instead), multiple businesses per user (the oldest business is used, as in the web app), and editing a transaction (the agent can delete and re-record it).
- **Schema assumptions.** The function was written against the columns the web app reads and writes (`businesses.preferred_currency`, `transactions.contact_id`, `amount_paid`, the generated `balance`, `inventory_items.type`, `selling_price`, `cost_price`, `quantity`). The repository's older migrations do not show all of them, so run the test list above against a copy or a quiet account first.
