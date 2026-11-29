# Rot Bargain Bin order bot

Greets every new ticket, puts orders in a queue by their RBB- code, DMs you each new order,
and tells buyers your delivery hours when you're offline.

## 1. Create the bot (Discord Developer Portal)
1. Go to https://discord.com/developers/applications → **New Application** → name it "Rot Bargain Bin".
2. **Bot** tab → **Reset Token** → copy the token. Keep it secret; it goes into Render in step 3, nowhere else.
3. Same tab, under **Privileged Gateway Intents**, turn on **Message Content Intent** and save.
4. **OAuth2 → URL Generator**: tick `bot`, then permissions **View Channels**, **Send Messages**,
   **Read Message History**. Also give it permission to post in your `#vouches` channel. Open the generated link and add the bot to your shop server.
5. In your server, give the bot's role access to the category where Ticket Tool creates tickets.
6. Get your user ID: Discord Settings → Advanced → turn on **Developer Mode**, then right-click your
   name → **Copy User ID**.

## 2. Put the code on GitHub
Make a new repo (e.g. `rot-bargain-bin-bot`) and upload `index.js`, `package.json` and this README.

## 3. Run it on Render
1. Render → **New → Web Service** → pick the repo.
2. Build command: `npm install` · Start command: `npm start`
3. Environment variables:
   - `DISCORD_TOKEN` = the token from step 1
   - `SELLER_ID` = your user ID
   - `DELIVERY_HOURS` = `4–9pm Atlantic time, every day` (or your own)
   - `VOUCH_CHANNEL_ID` (optional) = ID of a #vouches channel where buyer ratings get posted
   - `VOUCH_CHANNEL_ID` = ID of a `#vouches` channel for ratings (right-click the channel → Copy Channel ID)
4. Pick a paid instance. Free web services go to sleep when idle, and a sleeping bot can't answer tickets.

## Your commands (type in any channel the bot can see, or DM the bot)
- `!online` — buyers are told you're around; shows who's waiting
- `!offline` — buyers are told your delivery hours
- `!queue` — list waiting orders
- `!done RBB-XXXX` — mark an order delivered. The buyer gets **Confirm** / **I didn't get it** buttons, then picks a 1–5 star rating, which is posted in `#vouches`
- `!ratings` — how many ratings you have and your average
- `!help`

Note: the queue is saved to a file on the server. If Render restarts the service, the list
can reset, but the tickets themselves stay in Discord.
