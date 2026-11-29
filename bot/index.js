// Rot Bargain Bin — Discord order-queue bot
// Replies to new ticket channels, queues orders by code, and pings the seller.
// Settings come from environment variables (set them in Render, never in this file):
//   DISCORD_TOKEN   your bot token (secret)
//   SELLER_ID       your Discord user ID (right-click your name > Copy User ID)
//   DELIVERY_HOURS  e.g. "4–9pm Atlantic time, every day"
//   TICKET_PREFIX   start of ticket channel names (Ticket Tool uses "ticket-")
//   VOUCH_CHANNEL_ID  channel where ratings are posted (right-click the channel > Copy Channel ID)

const http = require('http');
const fs = require('fs');
const { Client, GatewayIntentBits, Partials, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;
const SELLER = process.env.SELLER_ID;
const HOURS = process.env.DELIVERY_HOURS || '4–9pm Atlantic time, every day';
const PREFIX = (process.env.TICKET_PREFIX || 'ticket-').toLowerCase();
const FILE = process.env.QUEUE_FILE || 'queue.json';
const VOUCH = process.env.VOUCH_CHANNEL_ID;
const CODE = /RBB-[A-Z0-9]{4,8}/i;

if (!TOKEN || !SELLER) {
  console.error('Set DISCORD_TOKEN and SELLER_ID before starting the bot.');
  process.exit(1);
}

let state = { online: false, queue: [], delivered: [] };
try { state = { ...state, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { /* first run */ }
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(state, null, 2)); } catch (e) { console.error(e); } };

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel],
});

const isTicket = ch => ch && ch.type === ChannelType.GuildText && ch.name.toLowerCase().startsWith(PREFIX);
const position = code => state.queue.findIndex(o => o.code === code) + 1;

const welcome = () => state.online
  ? `Hi! The seller is **online** and will be with you shortly.\nPaste your order details from the website (they start with **Order RBB-**).`
  : `Hi! The seller is **offline** right now. Delivery hours: **${HOURS}**.\n` +
    `Paste your order details from the website (they start with **Order RBB-**) and you'll be added to the queue. ` +
    `Your brainrot will be delivered when the seller is back. Please don't pay twice.`;

async function dmSeller(text) {
  try { const u = await client.users.fetch(SELLER); await u.send(text); }
  catch (e) { console.error('Could not DM seller:', e.message); }
}

client.once('ready', () => console.log(`Logged in as ${client.user.tag}`));

// New ticket opened: greet after the ticket bot posts its own message.
client.on('channelCreate', ch => {
  if (!isTicket(ch)) return;
  setTimeout(() => ch.send(welcome()).catch(e => console.error(e.message)), 3000);
});

client.on('messageCreate', async msg => {
  if (msg.author.bot) return;
  const text = msg.content.trim();

  // Seller commands (work in any channel or in a DM to the bot)
  if (msg.author.id === SELLER && text.startsWith('!')) {
    const [cmd, arg] = text.split(/\s+/);
    if (cmd === '!online') {
      state.online = true; save();
      return msg.reply(state.queue.length
        ? `You're online. ${state.queue.length} order(s) waiting:\n` + list()
        : `You're online. No orders waiting.`);
    }
    if (cmd === '!offline') {
      state.online = false; save();
      return msg.reply(`You're offline. New buyers will be told your delivery hours (${HOURS}).`);
    }
    if (cmd === '!queue') return msg.reply(state.queue.length ? list() : 'No orders waiting.');
    if (cmd === '!done' && arg) {
      const code = arg.toUpperCase();
      const o = state.queue.find(x => x.code === code);
      if (!o) return msg.reply(`No order ${code} in the queue.`);
      state.queue = state.queue.filter(x => x.code !== code);
      state.delivered.push({ ...o, deliveredAt: new Date().toISOString(), confirmed: false, rating: null });
      save();
      const ch = await client.channels.fetch(o.channelId).catch(() => null);
      if (ch) ch.send({
        content: `${o.buyerId ? `<@${o.buyerId}> ` : ''}Order **${code}** has been handed over! Check your base, then click **Confirm** once you have it.`,
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`confirm:${code}`).setLabel('Confirm, I got it').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`problem:${code}`).setLabel("I didn't get it").setStyle(ButtonStyle.Danger),
        )],
      }).catch(e => console.error(e.message));
      return msg.reply(`Marked ${code} delivered and asked the buyer to confirm. ${state.queue.length} left.`);
    }
    if (cmd === '!ratings') {
      const r = state.delivered.filter(x => x.rating);
      if (!r.length) return msg.reply('No ratings yet.');
      const avg = (r.reduce((t, x) => t + x.rating, 0) / r.length).toFixed(1);
      return msg.reply(`${r.length} rating(s), average ${avg} out of 5.`);
    }
    if (cmd === '!help') return msg.reply('Commands: !online, !offline, !queue, !done RBB-XXXX, !ratings');
    return;
  }

  // Buyer pastes order details in a ticket
  if (!isTicket(msg.channel)) return;
  const m = text.match(CODE);
  if (!m) return;
  const code = m[0].toUpperCase();
  if (!state.queue.some(o => o.code === code)) {
    state.queue.push({
      code,
      channelId: msg.channel.id,
      buyer: msg.author.tag,
      buyerId: msg.author.id,
      at: new Date().toISOString(),
      details: text.slice(0, 600),
    });
    save();
    dmSeller(`New order **${code}** from ${msg.author.tag} in #${msg.channel.name}\n\`\`\`${text.slice(0, 600)}\`\`\``);
  }
  const pos = position(code);
  msg.reply((state.online
    ? `Got it, order **${code}** is #${pos} in line. The seller is online and will check your payment and message you here.`
    : `Got it, order **${code}** is #${pos} in line. The seller is offline. Delivery hours: **${HOURS}**. You'll get a message here when it's your turn.`)
    + `\n\n⚠️ When the seller hands over your brainrot, a **Confirm** button will show up here. **Do NOT click Confirm until the brainrot is in your base.** After you confirm, you can rate the seller.`);
});

// Buttons: confirm delivery, then rate 1-5 stars
const stars = n => '⭐'.repeat(n);
client.on('interactionCreate', async i => {
  if (!i.isButton()) return;
  const [kind, code, val] = i.customId.split(':');
  const o = state.delivered.find(x => x.code === code);
  if (!o) return i.reply({ content: 'That order was not found.', ephemeral: true });
  if (o.buyerId && i.user.id !== o.buyerId) return i.reply({ content: 'Only the buyer can use these buttons.', ephemeral: true });

  if (kind === 'problem') {
    await i.update({ content: `No problem, the seller has been told that order **${code}** didn't arrive and will sort it out here.`, components: [] });
    return dmSeller(`⚠️ Buyer says order **${code}** did NOT arrive. Check <#${o.channelId}>.`);
  }
  if (kind === 'confirm') {
    o.confirmed = true; save();
    const row = new ActionRowBuilder().addComponents(
      [1, 2, 3, 4, 5].map(n => new ButtonBuilder().setCustomId(`rate:${code}:${n}`).setLabel(stars(n)).setStyle(ButtonStyle.Secondary)));
    return i.update({ content: `Thanks for confirming order **${code}**! How was it? Pick a rating:`, components: [row] });
  }
  if (kind === 'rate') {
    if (o.rating) return i.reply({ content: 'You already rated this order. Thanks!', ephemeral: true });
    const n = Math.min(5, Math.max(1, parseInt(val, 10) || 0));
    o.rating = n; save();
    await i.update({ content: `You rated order **${code}** ${stars(n)}. Thanks for shopping at Rot Bargain Bin!`, components: [] });
    if (VOUCH) {
      const vc = await client.channels.fetch(VOUCH).catch(() => null);
      if (vc) vc.send(`${stars(n)} from <@${i.user.id}>, order ${code}, delivered and confirmed by the buyer.`).catch(() => {});
    }
    return dmSeller(`New rating: ${stars(n)} for order ${code}.`);
  }
});

function list() {
  return state.queue.map((o, i) => `${i + 1}. ${o.code} — ${o.buyer} — <#${o.channelId}>`).join('\n');
}

// Tiny web server so Render can check the bot is alive.
http.createServer((_, res) => { res.end('ok'); }).listen(process.env.PORT || 3000);

client.login(TOKEN);
