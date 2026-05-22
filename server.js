/**
 * SERVER — server.js
 * ─────────────────────────────────────────────────────────────
 * Express server that:
 *  - Handles Meta webhooks (WhatsApp + Instagram)
 *  - Exposes REST API for the dashboard and verifier
 *
 * SETUP:
 *   npm install express cors dotenv @anthropic-ai/sdk googleapis axios
 *   node server.js
 *
 * DEPLOY:
 *   Railway / Render — push to GitHub, connect repo, set env vars
 * ─────────────────────────────────────────────────────────────
 */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import {
  webhookVerify,
  webhookHandler,
} from "./bot.js";
import {
  getAllTickets,
  getTicketByCode,
  updateTicketStatus,
  getSoldCount,
} from "./sheets.js";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// ── WEBHOOK (Meta) ─────────────────────────────────────────────
app.get("/webhook", webhookVerify);
app.post("/webhook", webhookHandler);

// ── API: Get all tickets ───────────────────────────────────────
app.get("/api/tickets", async (req, res) => {
  try {
    const tickets = await getAllTickets();
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Get single ticket by code ─────────────────────────────
app.get("/api/ticket/:code", async (req, res) => {
  try {
    const ticket = await getTicketByCode(req.params.code);
    if (!ticket) return res.json({ found: false });
    res.json({ found: true, ticket });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Update ticket status ──────────────────────────────────
app.post("/api/ticket/:code/status", async (req, res) => {
  try {
    const { status } = req.body; // "Verified" | "Rejected" | "Checked In"
    await updateTicketStatus(req.params.code, status);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Check in at door ──────────────────────────────────────
app.post("/api/ticket/:code/checkin", async (req, res) => {
  try {
    await updateTicketStatus(req.params.code, "Checked In");
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Stats for verifier page ──────────────────────────────
app.get("/api/stats", async (req, res) => {
  try {
    const tickets = await getAllTickets();
    const checkedIn = tickets.filter((t) => t.status === "Checked In").reduce((s, t) => s + t.quantity, 0);
    const verified = tickets.filter((t) => t.status === "Verified").reduce((s, t) => s + t.quantity, 0);
    const pending = tickets.filter((t) => t.status === "Pending Verification").reduce((s, t) => s + t.quantity, 0);
    res.json({
      checkedIn,
      verified,
      pending,
      eventName: process.env.EVENT_NAME,
      eventDate: process.env.EVENT_DATE,
      capacity: parseInt(process.env.TOTAL_CAPACITY),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🎸 Server running on port ${PORT}`));
