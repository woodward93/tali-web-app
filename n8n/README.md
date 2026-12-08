# Tali WhatsApp agent (n8n)

Tali users chat with the Tali WhatsApp number to record sales and expenses, take payments, manage products and stock, send receipts and invoices, and see reports. They are recognised by their WhatsApp number matching the phone in their Tali profile, and everything is saved to their own account in the Tali Supabase project (`mrdjlcvybphxeqmnbtpi`), so it shows in the web app straight away.

Every message users can see is listed in [MESSAGES.md](MESSAGES.md).

## How it works

```
WhatsApp ──► n8n: Trigger → Extract message → Typing… → Tali session → Route
                                                                         │
             fixed replies ◄── menu, hi/hello, not registered, voice note ┤
                                                                         ▼
                          Tali Agent (Claude + chat memory + 12 Tali tools)
                                                                         │
             Send to WhatsApp ◄── text + buttons, menu list, receipt PDFs ┘

Every tool → whatsapp-agent-api (edge function, shared secret)
   1. finds the user: WhatsApp number = user_profiles.phone (any format)
   2. signs in as that user (server-side session, cached in whatsapp_sessions)
   3. works as the user, like the web app:
        save-transaction      sales, expenses, payments (also writes payment_history)
        delete-transaction    deletes a transaction and its receipts
        get-analytics-data    reports for 1M / 3M / 6M / YTD / ALL
        get-dashboard-metrics money owed, low stock
        tables with RLS       products, contacts, receipts_invoices, short-period reports
```

- **Identity.** The number comes from Meta's webhook and n8n passes it to every tool; the AI only fills in the details, so it cannot reach another user's data. A number saved on two accounts is refused until one is removed.
- **Existing edge functions do the saving**, so sales behave exactly like the web app: the database trigger reduces stock for products sold, `save-transaction` logs payments in `payment_history`.
- **Nothing is saved without a Yes.** The agent shows a summary with ✅ Yes / ❌ No buttons first.
- **Menu always available.** Greetings and `menu` open a WhatsApp list menu (10 options); every reply has a 📋 Menu button.
- **Receipts and invoices** are rendered as PDFs, stored in the private `whatsapp-documents` bucket and sent as WhatsApp documents through a link that expires after a day.
- **Meta retries** are ignored: each message id is handled once.

## Files

| Path | What it is |
|---|---|
| `supabase/migrations/20261207120000_whatsapp_agent.sql` | `whatsapp_sessions`, `whatsapp_processed_messages`, `n8n_chat_histories`, phone lookup function, private bucket. **Already applied to the Tali project.** |
| `supabase/functions/whatsapp-agent-api/` | The gateway (Deno). `tests/` has unit tests |
| `n8n/tali-whatsapp-agent.json` | Import this into n8n |
| `n8n/system-prompt.md`, `n8n/build-workflow.mjs` | Source of the workflow. Edit, then run `node n8n/build-workflow.mjs` |
| `n8n/MESSAGES.md` | Every message users see |

## Setup

### 1. Deploy the gateway function

Generate the shared secret (keep it for step 3):

```bash
openssl rand -hex 32
```

From the repository root, with the Supabase CLI logged in:

```bash
supabase secrets set --project-ref mrdjlcvybphxeqmnbtpi WHATSAPP_AGENT_SECRET=<the secret> TALI_APP_URL=https://app.tali.ng
```

```bash
supabase functions deploy whatsapp-agent-api --project-ref mrdjlcvybphxeqmnbtpi --no-verify-jwt
```

`--no-verify-jwt` is needed because n8n authenticates with the shared secret, not a user token. Optional secrets: `TALI_DEFAULT_TIMEZONE` (default `Africa/Lagos`) and `TALI_DEFAULT_CALLING_CODE` (default `234`, used for phones saved without a country code when the business has no country).

Check it with a number that is in a profile (returns `"status":"ok"`) and one that is not (`"status":"unregistered"`):

```bash
curl -s -X POST "https://mrdjlcvybphxeqmnbtpi.supabase.co/functions/v1/whatsapp-agent-api" -H "x-tali-agent-secret: <the secret>" -H "Content-Type: application/json" -d '{"action":"session","wa_id":"2348031234567"}'
```

### 2. Chat memory database user

n8n keeps conversation memory in `n8n_chat_histories`. Give it a login that can only touch that table (SQL editor):

```sql
create role n8n_memory with login password '<strong password>';
grant usage on schema public to n8n_memory;
grant select, insert, delete on public.n8n_chat_histories to n8n_memory;
grant usage on sequence public.n8n_chat_histories_id_seq to n8n_memory;
create policy "n8n memory role" on public.n8n_chat_histories for all to n8n_memory using (true) with check (true);
```

Connect through the session pooler (Project Settings → Database → Connect): host `aws-0-<region>.pooler.supabase.com`, port `5432`, user `n8n_memory.mrdjlcvybphxeqmnbtpi`, database `postgres`, SSL on.

### 3. n8n

Use n8n 1.90 or later.

1. Import `n8n/tali-whatsapp-agent.json` (⋯ → Import from File).
2. Create the credentials and select them on the nodes that show a warning:
   - **WhatsApp OAuth API** (WhatsApp Trigger): Meta App ID and App Secret.
   - **WhatsApp API** (Typing indicator, Send to WhatsApp): permanent System User access token and WhatsApp Business Account ID.
   - **Header Auth** (Tali session and the 12 tool nodes): name `x-tali-agent-secret`, value = the secret from step 1.
   - **Anthropic** (Claude): API key.
   - **Postgres** (Chat memory): the `n8n_memory` login from step 2.
3. The API address in **Extract message** is already set to the Tali project.
4. Activate the workflow. The trigger registers the webhook with your Meta app (a Meta app has one webhook URL).

### 4. Test

With your own number saved in your Tali profile:

1. Say **hi** → menu list.
2. Menu → 💰 Record a sale → "2 rice to Musa, he paid 50000 transfer" → summary → ✅ Yes → check Transactions and stock in the web app.
3. Tap **Send invoice** → PDF arrives.
4. Menu → 💵 Record a payment → settle Musa's balance → check `payment_history`.
5. Menu → 📊 Today's summary, 📈 Business report → This month, 👥 Who owes me.
6. Send a voice note; message from a number not in any profile.

Unit tests (dates, helpers, phone matching, PDF):

```bash
cd supabase/functions/whatsapp-agent-api && deno test --allow-net --allow-env tests/
```

## Things to know

- **Phone accuracy matters.** Whoever holds the WhatsApp number saved in a profile can use that account's books, so users should save their own number. One number in the database is currently on two profiles; it will get the "more than one account" message until one is removed.
- **Sessions.** The gateway signs in as the user without sending an email (a one-time magic link token used server-side), then keeps the session in `whatsapp_sessions` and refreshes it. This shows up as a sign-in in Supabase Auth logs. If a user has an unused password-reset or magic link email at that moment, it may stop working; they can request a new one.
- **Stock.** The database trigger reduces stock for products sold, matching items by name, and never below zero. Expenses do not add stock (same as the web app); use "add stock" for purchases. Deleting a sale from WhatsApp puts its stock back.
- **Low stock** is 5 or fewer for item lists and 3 or fewer in reports (the dashboard's rule).
- **Model.** The Claude node uses `claude-opus-5-5`; leave Temperature, Top P and Top K unset.
- **Execution data** is not saved for successful runs because messages contain financial details; turn it on while debugging.
- **Not yet supported:** voice notes, photos of receipts, sending documents straight to customers, and scheduled summaries (the last two need approved WhatsApp templates).
