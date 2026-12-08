# What users see on WhatsApp

Every message the Tali WhatsApp agent sends, by situation. Fixed messages are sent by the **Route** node in n8n without calling the AI (fast and free). Agent messages are written by Claude following the patterns in `system-prompt.md`; the examples show the expected shape.

Every agent reply carries a **📋 Menu** button, so the menu is always one tap away. Typing `hi`, `hello`, `hey`, `good morning`, `menu`, `start`, `help` or `0` also opens it.

## Before the user is recognised (fixed)

The sender's WhatsApp number is matched to the phone saved in their Tali profile (`user_profiles.phone`). Local (`0803…`), short (`803…`), international (`+234…`) and spaced formats all match.

**Number not on any profile** (with an *Open Tali* button to the web app)
> 👋 Welcome to *Tali*!
>
> I couldn’t find a Tali account with this WhatsApp number (+2348031234567).
>
> To use Tali on WhatsApp:
> 1️⃣ Sign up or log in to the Tali web app
> 2️⃣ Go to *Settings → Profile* and save this number as your phone number
> 3️⃣ Come back here and say *hi*

**Number saved on two or more accounts** (*Open Tali* button)
> ⚠️ This WhatsApp number is saved on more than one Tali account, so I can’t tell which one is yours.
>
> Please remove it from the account you don’t use (*Settings → Profile*), then say *hi* again.

**Account without a business profile** (*Open Tali* button)
> 👋 Hi Ada! Your Tali account is almost ready.
>
> Please complete your *business profile* (business name, country and currency) in the Tali web app, then say *hi* here.

## Menu (fixed)

Sent for greetings, `menu`, the 📋 Menu button, or an empty message. It is a WhatsApp list: the user taps **Open menu** and picks one option.

> **Tali menu**
> Hi Ada 👋
>
> What would you like to do for *Ada Stores*?
>
> Tap *Open menu* to pick an option, or just type what happened, e.g.
> _Sold 2 bags of rice to Musa for 90,000 cash_
>
> _Type menu any time to see this again_

| Section | Option | What happens next |
|---|---|---|
| Record | 💰 Record a sale | Agent asks what was sold, how many, to whom, how they paid |
| Record | 🧾 Record an expense | Agent asks what it was for, the amount and how it was paid |
| Record | 💵 Record a payment | Agent lists sales with money owed and asks which one was paid |
| Products | 📦 Products & stock | Agent lists items with prices and stock, flags low stock |
| Products | ➕ Add/edit product | Agent asks for the item details |
| Documents | 📄 Receipt / invoice | Agent lists recent sales and asks which one |
| Documents | 📒 Recent transactions | Agent lists the last 10 |
| Reports | 📊 Today's summary | Agent sends today's numbers |
| Reports | 📈 Business report | Agent asks which period (buttons: This week / This month) |
| Reports | 👥 Who owes me | Agent lists balances owed, total first |

## Agent conversations (examples)

**Record a sale** (summary always comes before saving, with ✅ Yes / ❌ No / 📋 Menu buttons)
> 🧾 *New sale*
> • 2 × Rice 50kg @ NGN 45,000 = NGN 90,000
> Customer: Musa
> Paid: NGN 50,000 by bank transfer
> *Balance: NGN 40,000*
> Shall I save it?

After **Yes** (buttons: Send invoice / No thanks / 📋 Menu):
> ✅ *Sale saved* (ref 6F1C2A3B)
> Total NGN 90,000 · Musa owes NGN 40,000
> ⚠️ Rice 50kg: 3 left
> Want me to send Musa an invoice?

After **No**: the agent asks what to change and shows the summary again.

**Record an expense**: same flow with 🧾 *New expense*. If the expense item does not exist yet (e.g. Fuel), the agent offers to add it first.

**Record a payment**
> 💵 *Payment from Musa*
> NGN 40,000 for sale 6F1C2A3B (07 Dec)
> Balance after: NGN 0
> Shall I save it?

> ✅ *Payment recorded*. Musa has paid in full. Send a receipt?

**Products & stock**
> 📦 *Your products* (12)
> • Rice 50kg: NGN 45,000 (12 in stock)
> • Beans 25kg: NGN 30,000 (⚠️ 2 left)
> • Delivery: NGN 2,500 (service)

**Add or edit a product**
> 📦 *New product*
> Rice 50kg · sells for NGN 45,000 · cost NGN 38,000 · 20 in stock
> Shall I save it?

> ✅ *Rice 50kg saved*

**Receipt or invoice**: text first, then the PDF as a WhatsApp document.
> 📄 Here is the receipt for Musa. You can forward it to him on +2348012345678.

*(document: Ada_Stores_RCT-1A2B3C4D.pdf, caption "Receipt RCT-1A2B3C4D for Musa: NGN 90,000 paid.")*

**Today's summary / Business report**
> 📊 *This month*
> Sales: NGN 450,000 (32 sales)
> Expenses: NGN 120,000
> *Profit: NGN 330,000*
> Up 18% on last month.
> • Best seller: Rice 50kg (NGN 180,000)
> • Top customer: Musa (NGN 95,000)
> • Customers owe you NGN 64,000
> 💡 Beans are down to 2 bags; restock before the weekend.

**Who owes me**
> 👥 *Customers owe you NGN 64,000*
> • Musa: NGN 40,000 (since 07 Dec)
> • Chika: NGN 24,000 (since 02 Dec)
> Record a payment?

**Delete a transaction** (only when asked)
> This will delete the sale 6F1C2A3B to Musa (NGN 90,000) and its receipt, and put 2 × Rice 50kg back in stock. Delete it?

> 🗑️ *Deleted*.

## Problems (fixed, or agent following a fixed rule)

| Situation | Message |
|---|---|
| Voice note | 🎙️ I can’t listen to voice notes yet. Please type it instead, e.g. _Sold 3 crates of eggs to Ada, paid cash_. |
| Photo / file without caption | 📎 I can’t read files or photos yet. Please type the details instead. |
| Location, contact card, other types | I can only read text messages for now. Type what you need, or tap Menu. |
| Tali server unreachable | 😕 Sorry, I could not reach Tali just now. Please try again in a minute. |
| AI step failed | 😕 Sorry, I couldn’t finish that just now. Nothing new was saved unless I told you so. Please try again, or tap Menu. |
| Not enough stock | Agent: Only 3 Rice 50kg in stock, but 5 requested. Restock first, or sell fewer? |
| Item not found | Agent: I can’t find "Garri" in your products. Add it? (asks type, price, stock) |
| Plan limit reached | Agent: You’ve reached your plan’s limit this month. Upgrade in the Tali web app to keep recording. |
| Something only the web app can do | Agent points to the web app (bank statements, online shop, subscription, profile). |

Duplicate deliveries of the same WhatsApp message are ignored silently.
