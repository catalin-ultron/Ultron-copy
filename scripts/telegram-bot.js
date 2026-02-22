#!/usr/bin/env node
/**
 * Ultron Telegram Bot — Pairing + Task Forwarding
 *
 * Replaces the old pairing-only script. After a user pairs with /connect,
 * every subsequent message is forwarded to the Ultron backend as an agent task.
 *
 * Environment variables (required):
 *   TELEGRAM_BOT_TOKEN   — Bot token from @BotFather
 *   ULTRON_API_URL       — e.g. https://app.51ultron.com
 *   WEBHOOK_SECRET       — Shared secret for x-webhook-secret header
 */

const TelegramBot = require("node-telegram-bot-api");

// ── Config ──────────────────────────────────────────────────────────────────

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API_URL = (process.env.ULTRON_API_URL || "https://app.51ultron.com").replace(/\/$/, "");
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

if (!BOT_TOKEN) {
  console.error("TELEGRAM_BOT_TOKEN is required");
  process.exit(1);
}
if (!WEBHOOK_SECRET) {
  console.error("WEBHOOK_SECRET is required");
  process.exit(1);
}

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// Track users who are in the middle of typing a connect code
const awaitingCode = new Set();

console.log("Ultron Telegram Bot started (polling)...");

// ── Helpers ─────────────────────────────────────────────────────────────────

async function apiCall(path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-secret": WEBHOOK_SECRET,
    },
    body: JSON.stringify(body),
  });
  return res.json();
}

// ── /start ──────────────────────────────────────────────────────────────────

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(
    chatId,
    "Welcome to *Ultron* — your AI business operating system.\n\n" +
      "To get started, connect your workspace:\n" +
      "`/connect YOUR-WORKSPACE-CODE`\n\n" +
      "You can find your workspace code in the Ultron dashboard under *Settings*.",
    { parse_mode: "Markdown" },
  );
});

// ── /connect <code> ─────────────────────────────────────────────────────────

bot.onText(/\/connect\s+(.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const code = match[1].trim().toUpperCase();
  awaitingCode.delete(chatId);

  if (!code.startsWith("UTR-") || code.length < 7) {
    bot.sendMessage(
      chatId,
      "That doesn't look like a valid workspace code.\n" +
        "It should look like `UTR-XXXXXX`. Check your dashboard Settings page.",
      { parse_mode: "Markdown" },
    );
    return;
  }

  try {
    const result = await apiCall("/api/webhook/connect", {
      workspace_code: code,
      channel: "telegram",
      channel_user_id: String(msg.from.id),
      channel_username: msg.from.username || null,
    });

    if (result.success) {
      bot.sendMessage(
        chatId,
        "Connected! Your Telegram is now linked to your Ultron workspace.\n\n" +
          "From now on, just send me a message and I'll route it to the right agent on your team.",
        { parse_mode: "Markdown" },
      );
    } else {
      bot.sendMessage(
        chatId,
        `Connection failed: ${result.message || "Invalid workspace code"}. Double-check your code and try again.`,
      );
    }
  } catch (err) {
    console.error("Connect error:", err.message);
    bot.sendMessage(chatId, "Something went wrong connecting. Please try again in a moment.");
  }
});

// Bare /connect without a code
bot.onText(/^\/connect$/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(
    chatId,
    "Please include your workspace code:\n`/connect UTR-XXXXXX`\n\n" +
      "Find it in your Ultron dashboard under *Settings*.",
    { parse_mode: "Markdown" },
  );
});

// ── /disconnect ─────────────────────────────────────────────────────────────

bot.onText(/\/disconnect/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(
    chatId,
    "To disconnect, go to your Ultron dashboard *Settings* → *Channels* and remove this Telegram connection.",
    { parse_mode: "Markdown" },
  );
});

// ── /help ───────────────────────────────────────────────────────────────────

bot.onText(/\/help/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(
    chatId,
    "*Ultron Bot Commands*\n\n" +
      "`/start` — Welcome message\n" +
      "`/connect UTR-XXXXXX` — Connect your workspace\n" +
      "`/disconnect` — Disconnect info\n" +
      "`/help` — This message\n\n" +
      "*How it works:*\n" +
      "Once connected, send any message and Ultron will route it to the right agent " +
      "(Cortex for research, Specter for outreach, Striker for sales, Pulse for content, Sentinel for code/infra).\n\n" +
      "You can also mention an agent by name to assign directly:\n" +
      '_"Specter, find me 50 leads in the SaaS space"_',
    { parse_mode: "Markdown" },
  );
});

// ── Message handler (core interaction loop) ─────────────────────────────────

bot.on("message", async (msg) => {
  // Skip commands (already handled above)
  if (msg.text && msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;
  const text = msg.text;

  // Ignore non-text messages (stickers, photos, etc.)
  if (!text) {
    bot.sendMessage(chatId, "I can only process text messages for now.");
    return;
  }

  const userId = String(msg.from.id);

  try {
    const result = await apiCall("/api/webhook/telegram-message", {
      channel_user_id: userId,
      message: text,
    });

    if (!result.success) {
      if (result.error === "not_paired") {
        bot.sendMessage(
          chatId,
          "Your Telegram isn't connected to an Ultron workspace yet.\n\n" +
            "Use `/connect UTR-XXXXXX` to link your account.",
          { parse_mode: "Markdown" },
        );
        return;
      }

      if (result.error === "no_agents") {
        bot.sendMessage(
          chatId,
          "You don't have any agents deployed yet. " +
            "Head to the *Agents* page in your Ultron dashboard to deploy your team.",
          { parse_mode: "Markdown" },
        );
        return;
      }

      bot.sendMessage(chatId, `Something went wrong: ${result.error || "Unknown error"}`);
      return;
    }

    // Success — confirm the task
    const { task } = result;
    bot.sendMessage(
      chatId,
      `*Task created* — assigned to *${task.agent_name}* (${task.agent_type})\n\n` +
        `> ${task.title}\n\n` +
        `Priority: ${task.priority} · Status: ${task.status}\n` +
        `${task.agent_name} will pick this up on its next run.`,
      { parse_mode: "Markdown" },
    );
  } catch (err) {
    console.error("Message forwarding error:", err.message);
    bot.sendMessage(chatId, "Something went wrong processing your message. Please try again.");
  }
});

// ── Graceful shutdown ───────────────────────────────────────────────────────

process.on("SIGINT", () => {
  console.log("Shutting down Telegram bot...");
  bot.stopPolling();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("Shutting down Telegram bot...");
  bot.stopPolling();
  process.exit(0);
});
