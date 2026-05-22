/**
 * GOOGLE SHEETS INTEGRATION — sheets.js
 * ─────────────────────────────────────────────────────────────
 * Logs ticket sales to a Google Sheet and reads them back
 * for the dashboard and verifier.
 *
 * SETUP:
 *   npm install googleapis dotenv
 *
 * GOOGLE SHEET SETUP:
 *   1. Go to console.cloud.google.com
 *   2. Create a project → enable "Google Sheets API"
 *   3. Create a Service Account → download JSON key
 *   4. Create a Google Sheet with this header row (Row 1):
 *      Timestamp | Name | Platform | Sender ID | UTR | Quantity | Ticket Code | Amount | Status
 *   5. Share the sheet with your service account email (Editor)
 *   6. Copy the Sheet ID from the URL (the long string between /d/ and /edit)
 *
 * ENV VARIABLES TO ADD:
 *   GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}  ← entire JSON as string
 *   GOOGLE_SHEET_ID=your_sheet_id_here
 *   TICKET_PRICE=499
 * ─────────────────────────────────────────────────────────────
 */

import { google } from "googleapis";
import dotenv from "dotenv";
dotenv.config();

// ── AUTH ──────────────────────────────────────────────────────
function getAuth() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const TAB_NAME = "Tickets"; // Sheet tab name — rename if needed

// ── COLUMN MAP ────────────────────────────────────────────────
// A: Timestamp
// B: Name
// C: Platform
// D: Sender ID
// E: UTR / Payment Ref
// F: Quantity
// G: Ticket Code
// H: Amount (INR)
// I: Status  (Pending Verification / Verified / Rejected)

// ── LOG A NEW TICKET ──────────────────────────────────────────
export async function logTicketToSheet({ name, senderId, utr, quantity, ticketCode, platform, status }) {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const amount = parseInt(process.env.TICKET_PRICE) * quantity;
  const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!A:I`,
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [[timestamp, name, platform, senderId, utr, quantity, ticketCode, amount, status]],
    },
  });

  console.log(`✅ Logged ticket: ${ticketCode} for ${name}`);
}

// ── GET ALL TICKETS ───────────────────────────────────────────
export async function getAllTickets() {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!A2:I`, // Skip header row
  });

  const rows = res.data.values || [];
  return rows.map((row) => ({
    timestamp: row[0] || "",
    name: row[1] || "",
    platform: row[2] || "",
    senderId: row[3] || "",
    utr: row[4] || "",
    quantity: parseInt(row[5]) || 1,
    ticketCode: row[6] || "",
    amount: parseInt(row[7]) || 0,
    status: row[8] || "Pending Verification",
  }));
}

// ── GET TICKET BY CODE (for door verification) ────────────────
export async function getTicketByCode(code) {
  const tickets = await getAllTickets();
  return tickets.find((t) => t.ticketCode.toUpperCase() === code.toUpperCase()) || null;
}

// ── UPDATE TICKET STATUS ──────────────────────────────────────
export async function updateTicketStatus(ticketCode, newStatus) {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // Find the row with this ticket code
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!G:G`,
  });

  const codes = res.data.values || [];
  const rowIndex = codes.findIndex(
    (row) => row[0]?.toUpperCase() === ticketCode.toUpperCase()
  );

  if (rowIndex === -1) throw new Error("Ticket not found");

  const sheetRow = rowIndex + 1; // 1-indexed, row 1 is header so index 0 = row 1

  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!I${sheetRow}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[newStatus]] },
  });

  console.log(`✅ Updated ${ticketCode} → ${newStatus}`);
}

// ── GET SOLD COUNT ────────────────────────────────────────────
export async function getSoldCount() {
  const tickets = await getAllTickets();
  // Only count verified or pending (not rejected)
  return tickets
    .filter((t) => t.status !== "Rejected")
    .reduce((sum, t) => sum + t.quantity, 0);
}
