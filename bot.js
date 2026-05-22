/**
 * GIG TICKET BOT — bot.js
 * ─────────────────────────────────────────────────────────────
 * AI-powered DM responder for Instagram & WhatsApp
 * Uses Claude API to handle conversations naturally.
 * Integrates with Google Sheets via sheets.js
 *
 * SETUP:
 *   npm install @anthropic-ai/sdk axios crypto dotenv
 *   Create a .env file with the keys listed below.
 *
 * HOW TO DEPLOY:
 *   - WhatsApp: Use Meta Cloud API webhook → point to POST /webhook
 *   - Instagram: Use Meta Graph API webhook → same endpoint
 *   - Host on Railway / Render / any Node server
 * ─────────────────────────────────────────────────────────────
 */

import Anthropic from "@anthropic-ai/sdk";
import crypto from "crypto";
import axios from "axios";
import dotenv from "dotenv";
import { logTicketToSheet, getTicketByCode } from "./sheets.js";

dotenv.config();

// ── ENV VARIABLES (put these in your .env file) ──────────────
// ANTHROPIC_API_KEY=your_anthropic_key
// UPI_ID=yourname@upi                  ← your actual UPI ID
// EVENT_NAME=Your Gig Name
// EVENT_DATE=Saturday, 14 June 2025
// EVENT_VENUE=Venue Name, City
// TICKET_PRICE=499                     ← price in INR
// TOTAL_CAPACITY=100                   ← max tickets
// META_VERIFY_TOKEN=any_random_string  ← for webhook verification
// META_PAGE_ACCESS_TOKEN=from_meta_dev_console
// ─────────────────────────────────────────────────────────────

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// In-memory conversation store (swap for Redis in production)
const conversations = new Map();

// ── TICKET CODE GENERATOR ─────────────────────────────────────
export function generateTicketCode(name) {
  const prefix = process.env.EVENT_NAME?.slice(0, 3).toUpperCase() || "GIG";
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  const namePart = name.replace(/\s+/g, "").slice(0, 3).toUpperCase();
  return `${prefix}-${namePart}-${random}`;
}

// ── SYSTEM PROMPT FOR THE AI ──────────────────────────────────
function buildSystemPrompt(soldCount) {
  return `You are a friendly, concise ticket assistant for "${process.env.EVENT_NAME}".

EVENT DETAILS:
- Event: ${process.env.EVENT_NAME}
- Date: ${process.env.EVENT_DATE}
- Venue: ${process.env.EVENT_VENUE}
- Price: ₹${process.env.TICKET_PRICE} per person
- Tickets left: ${parseInt(process.env.TOTAL_CAPACITY) - soldCount}

YOUR JOB:
Guide the buyer through these steps in order:
1. Greet them warmly, share event details if they ask
2. Ask for their FULL NAME
3. Ask how many tickets they want
4. Give UPI payment instructions: UPI ID is ${process.env.UPI_ID} — ask them to pay ₹${process.env.TICKET_PRICE} × (number of tickets) and send you the UTR/transaction reference number
5. Once they give you a UTR number (typically 12 digits, or any payment reference), confirm you'll verify it and output EXACTLY this JSON on its own line so the system can parse it:
   {"action":"CONFIRM_PAYMENT","name":"<their name>","utr":"<utr number>","quantity":<number>}
6. After confirmation, tell them their unique ticket code will be sent shortly.

RULES:
- Be warm but brief. Max 3 sentences per reply.
- Never make up a ticket code yourself — the system generates it.
- If someone asks to verify their ticket, tell them to show their ticket code at the door.
- If tickets are sold out (0 left), apologize and say the event is at capacity.
- Stay on topic. Only discuss this event.`;
}

// ── CORE: PROCESS A MESSAGE ───────────────────────────────────
export async function processMessage(senderId, incomingText, soldCount = 0) {
  // Load or init conversation history
  if (!conversations.has(senderId)) {
    conversations.set(senderId, []);
  }
  const history = conversations.get(senderId);

  // Add user message
  history.push({ role: "user", content: incomingText });

  // Call Claude
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 400,
    system: buildSystemPrompt(soldCount),
    messages: history,
  });

  const replyText = response.content[0].text;

  // Add assistant reply to history
  history.push({ role: "assistant", content: replyText });

  // Keep history to last 20 messages to avoid bloat
  if (history.length > 20) history.splice(0, 2);
  conversations.set(senderId, history);

  // ── CHECK FOR PAYMENT CONFIRMATION ACTION ──────────────────
  const actionMatch = replyText.match(/\{"action":"CONFIRM_PAYMENT"[^\}]+\}/);
  if (actionMatch) {
    try {
      const action = JSON.parse(actionMatch[0]);
      const ticketCode = generateTicketCode(action.name);

      // Log to Google Sheet
      await logTicketToSheet({
        name: action.name,
        senderId,
        utr: action.utr,
        quantity: action.quantity,
        ticketCode,
        platform: senderId.startsWith("IG_") ? "Instagram" : "WhatsApp",
        status: "Pending Verification", // you manually flip to "Verified" after checking UPI
      });

      // Clean reply without the JSON blob
      const cleanReply = replyText.replace(actionMatch[0], "").trim();

      return {
        reply: `${cleanReply}\n\n🎟️ Your ticket code is: *${ticketCode}*\nSave this — you'll need it at the door. See you there! 🎶`,
        ticketCode,
        action,
      };
    } catch (e) {
      console.error("Failed to parse action:", e);
    }
  }

  return { reply: replyText };
}

// ── META WEBHOOK HANDLER (Express-ready) ─────────────────────
// Plug this into your Express app:
//   import { webhookVerify, webhookHandler } from './bot.js'
//   app.get('/webhook', webhookVerify)
//   app.post('/webhook', webhookHandler)

export function webhookVerify(req, res) {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === process.env.META_VERIFY_TOKEN) {
    console.log("Webhook verified ✓");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
}

export async function webhookHandler(req, res) {
  const body = req.body;
  res.sendStatus(200); // Acknowledge immediately

  try {
    // ── WHATSAPP ──────────────────────────────────────────────
    if (body.object === "whatsapp_business_account") {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const messages = change.value?.messages;
          if (!messages) continue;
          for (const msg of messages) {
            if (msg.type !== "text") continue;
            const senderId = `WA_${msg.from}`;
            const text = msg.text.body;
            const { reply } = await processMessage(senderId, text);
            await sendWhatsAppMessage(msg.from, reply);
          }
        }
      }
    }

    // ── INSTAGRAM ─────────────────────────────────────────────
    if (body.object === "instagram") {
      for (const entry of body.entry || []) {
        for (const event of entry.messaging || []) {
          if (!event.message?.text) continue;
          const senderId = `IG_${event.sender.id}`;
          const text = event.message.text;
          const { reply } = await processMessage(senderId, text);
          await sendInstagramMessage(event.sender.id, reply);
        }
      }
    }
  } catch (err) {
    console.error("Webhook error:", err);
  }
}

// ── META SEND HELPERS ─────────────────────────────────────────
async function sendWhatsAppMessage(to, text) {
  await axios.post(
    `https://graph.facebook.com/v19.0/${process.env.WA_PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    },
    {
      headers: { Authorization: `Bearer ${process.env.META_PAGE_ACCESS_TOKEN}` },
    }
  );
}

async function sendInstagramMessage(recipientId, text) {
  await axios.post(
    `https://graph.facebook.com/v19.0/me/messages`,
    {
      recipient: { id: recipientId },
      message: { text },
    },
    {
      headers: { Authorization: `Bearer ${process.env.META_PAGE_ACCESS_TOKEN}` },
    }
  );
}
