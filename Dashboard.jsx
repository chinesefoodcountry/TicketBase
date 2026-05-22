import { useState, useEffect, useCallback } from "react";

// ── CONFIG ────────────────────────────────────────────────────
const API_BASE = "https://YOUR-SERVER-URL.com"; // ← Replace with your deployed URL
// ─────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  "Verified":             { color: "#00ff87", bg: "rgba(0,255,135,0.1)", dot: "#00ff87" },
  "Pending Verification": { color: "#ffcc00", bg: "rgba(255,204,0,0.1)", dot: "#ffcc00" },
  "Checked In":           { color: "#60a5fa", bg: "rgba(96,165,250,0.1)", dot: "#60a5fa" },
  "Rejected":             { color: "#ff3b30", bg: "rgba(255,59,48,0.1)",  dot: "#ff3b30" },
};

const fmt = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export default function Dashboard() {
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [updating, setUpdating] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [tRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/tickets`),
        fetch(`${API_BASE}/api/stats`),
      ]);
      const [t, s] = await Promise.all([tRes.json(), sRes.json()]);
      setTickets(t);
      setStats(s);
      setLastRefresh(new Date());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 20000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const updateStatus = async (code, status) => {
    setUpdating(code);
    try {
      await fetch(`${API_BASE}/api/ticket/${code}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await fetchData();
    } finally {
      setUpdating(null);
    }
  };

  // Derived stats
  const totalRevenue = tickets
    .filter((t) => t.status !== "Rejected")
    .reduce((s, t) => s + t.amount, 0);
  const totalSold = tickets
    .filter((t) => t.status !== "Rejected")
    .reduce((s, t) => s + t.quantity, 0);
  const totalCheckedIn = tickets
    .filter((t) => t.status === "Checked In")
    .reduce((s, t) => s + t.quantity, 0);

  // Filtering
  const filtered = tickets.filter((t) => {
    const matchFilter = filter === "All" || t.status === filter;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.ticketCode.toLowerCase().includes(q) ||
      t.utr.toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  if (loading) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingWrap}>
          <div style={styles.spinner} />
          <p style={styles.loadingText}>Loading tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Header */}
      <header style={styles.header}>
        <div>
          <p style={styles.headerLabel}>Ticket Management</p>
          <h1 style={styles.h1}>
            {stats?.eventName || "Your Gig"}
            <span style={{ color: "#00ff87" }}>.</span>
          </h1>
          <p style={styles.headerSub}>
            {stats?.eventDate} &nbsp;·&nbsp; Capacity: {stats?.capacity}
          </p>
        </div>
        <div style={styles.refreshWrap}>
          <button style={styles.refreshBtn} onClick={fetchData}>⟳ Refresh</button>
          {lastRefresh && (
            <p style={styles.refreshTime}>
              Updated {lastRefresh.toLocaleTimeString()}
            </p>
          )}
        </div>
      </header>

      {/* Stats row */}
      <div style={styles.statsRow}>
        {[
          { label: "Revenue", value: fmt(totalRevenue), color: "#00ff87" },
          { label: "Tickets Sold", value: totalSold, color: "#00ff87" },
          { label: "Checked In", value: totalCheckedIn, color: "#60a5fa" },
          { label: "Pending", value: stats?.pending ?? 0, color: "#ffcc00" },
          { label: "Capacity Left", value: (stats?.capacity ?? 0) - totalSold, color: "#aaa" },
        ].map((s) => (
          <div key={s.label} style={styles.statCard}>
            <div style={{ ...styles.statNum, color: s.color }}>{s.value}</div>
            <div style={styles.statLabel}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={styles.filtersRow}>
        <div style={styles.filterBtns}>
          {["All", "Pending Verification", "Verified", "Checked In", "Rejected"].map((f) => (
            <button
              key={f}
              style={{
                ...styles.filterBtn,
                ...(filter === f ? styles.filterBtnActive : {}),
              }}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
        <input
          style={styles.searchInput}
          placeholder="Search name, code, UTR..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              {["Timestamp", "Name", "Platform", "UTR Ref", "Qty", "Amount", "Ticket Code", "Status", "Actions"].map((h) => (
                <th key={h} style={styles.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} style={styles.emptyCell}>No tickets found</td>
              </tr>
            ) : (
              filtered.map((t) => {
                const sc = STATUS_CONFIG[t.status] || STATUS_CONFIG["Pending Verification"];
                const isUpdating = updating === t.ticketCode;
                return (
                  <tr key={t.ticketCode} style={styles.tr}>
                    <td style={styles.td}>
                      <span style={styles.timestamp}>{t.timestamp.split(",")[0]}<br />{t.timestamp.split(",")[1]}</span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.name}>{t.name}</span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.platform}>
                        {t.platform === "Instagram" ? "📸 IG" : "💬 WA"}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <code style={styles.code}>{t.utr}</code>
                    </td>
                    <td style={{ ...styles.td, textAlign: "center" }}>{t.quantity}</td>
                    <td style={styles.td}>{fmt(t.amount)}</td>
                    <td style={styles.td}>
                      <code style={{ ...styles.code, color: "#00ff87", letterSpacing: "0.05em" }}>
                        {t.ticketCode}
                      </code>
                    </td>
                    <td style={styles.td}>
                      <span style={{ ...styles.statusBadge, background: sc.bg, color: sc.color }}>
                        <span style={{ ...styles.statusDot, background: sc.dot }} />
                        {t.status}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={styles.actionBtns}>
                        {t.status === "Pending Verification" && (
                          <>
                            <button
                              style={{ ...styles.actionBtn, ...styles.verifyBtn }}
                              disabled={isUpdating}
                              onClick={() => updateStatus(t.ticketCode, "Verified")}
                            >
                              {isUpdating ? "..." : "✓ Verify"}
                            </button>
                            <button
                              style={{ ...styles.actionBtn, ...styles.rejectBtn }}
                              disabled={isUpdating}
                              onClick={() => updateStatus(t.ticketCode, "Rejected")}
                            >
                              ✕
                            </button>
                          </>
                        )}
                        {t.status === "Verified" && (
                          <button
                            style={{ ...styles.actionBtn, ...styles.rejectBtn }}
                            disabled={isUpdating}
                            onClick={() => updateStatus(t.ticketCode, "Rejected")}
                          >
                            Reject
                          </button>
                        )}
                        {t.status === "Rejected" && (
                          <button
                            style={{ ...styles.actionBtn, ...styles.verifyBtn }}
                            disabled={isUpdating}
                            onClick={() => updateStatus(t.ticketCode, "Verified")}
                          >
                            Restore
                          </button>
                        )}
                        {t.status === "Checked In" && (
                          <span style={styles.checkedInLabel}>At door ✓</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <p style={styles.footer}>
        Auto-refreshes every 20s &nbsp;·&nbsp; {filtered.length} of {tickets.length} tickets shown
      </p>
    </div>
  );
}

// ── STYLES ────────────────────────────────────────────────────
const styles = {
  page: {
    background: "#0a0a0a",
    minHeight: "100vh",
    color: "#f0f0f0",
    fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
    padding: "32px 28px",
  },
  loadingWrap: {
    display: "flex", flexDirection: "column", alignItems: "center",
    justifyContent: "center", height: "100vh", gap: 16,
  },
  spinner: {
    width: 36, height: 36,
    border: "3px solid #2a2a2a",
    borderTop: "3px solid #00ff87",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  loadingText: { color: "#666", fontFamily: "monospace", fontSize: 13 },

  header: {
    display: "flex", justifyContent: "space-between", alignItems: "flex-start",
    marginBottom: 32,
  },
  headerLabel: {
    fontFamily: "monospace", fontSize: 11, letterSpacing: "0.2em",
    color: "#555", textTransform: "uppercase", marginBottom: 6,
  },
  h1: {
    fontSize: "clamp(28px, 4vw, 48px)",
    fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1,
    marginBottom: 6,
  },
  headerSub: { color: "#555", fontFamily: "monospace", fontSize: 12 },
  refreshWrap: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 },
  refreshBtn: {
    background: "transparent", border: "1px solid #2a2a2a",
    color: "#aaa", cursor: "pointer", borderRadius: 6,
    padding: "8px 14px", fontSize: 13, fontFamily: "monospace",
  },
  refreshTime: { color: "#444", fontSize: 11, fontFamily: "monospace" },

  statsRow: {
    display: "flex", gap: 12, marginBottom: 28,
    flexWrap: "wrap",
  },
  statCard: {
    flex: "1 1 140px", background: "#141414",
    border: "1px solid #222", borderRadius: 10, padding: "18px 20px",
  },
  statNum: { fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em", marginBottom: 4 },
  statLabel: { fontSize: 11, color: "#555", textTransform: "uppercase", letterSpacing: "0.12em", fontFamily: "monospace" },

  filtersRow: {
    display: "flex", gap: 12, marginBottom: 20,
    alignItems: "center", flexWrap: "wrap",
  },
  filterBtns: { display: "flex", gap: 8, flexWrap: "wrap" },
  filterBtn: {
    background: "transparent", border: "1px solid #2a2a2a",
    color: "#666", cursor: "pointer", borderRadius: 6,
    padding: "7px 14px", fontSize: 12, fontFamily: "monospace",
    transition: "all 0.15s",
  },
  filterBtnActive: {
    background: "#1a1a1a", borderColor: "#00ff87",
    color: "#00ff87",
  },
  searchInput: {
    marginLeft: "auto", background: "#141414",
    border: "1px solid #2a2a2a", borderRadius: 6,
    color: "#f0f0f0", padding: "8px 14px", fontSize: 13,
    fontFamily: "monospace", outline: "none", minWidth: 220,
  },

  tableWrap: {
    background: "#141414", border: "1px solid #1e1e1e",
    borderRadius: 10, overflow: "auto",
  },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left", padding: "12px 16px",
    fontSize: 10, color: "#444", textTransform: "uppercase",
    letterSpacing: "0.12em", fontFamily: "monospace",
    borderBottom: "1px solid #1e1e1e", whiteSpace: "nowrap",
  },
  tr: { borderBottom: "1px solid #1a1a1a", transition: "background 0.1s" },
  td: { padding: "14px 16px", fontSize: 13, verticalAlign: "middle" },
  emptyCell: {
    padding: "40px", textAlign: "center",
    color: "#444", fontFamily: "monospace", fontSize: 13,
  },

  timestamp: { color: "#555", fontFamily: "monospace", fontSize: 11, lineHeight: 1.6 },
  name: { fontWeight: 600 },
  platform: { fontSize: 12, color: "#888" },
  code: {
    fontFamily: "monospace", fontSize: 12,
    background: "#1a1a1a", borderRadius: 4,
    padding: "3px 6px", color: "#aaa",
  },
  statusBadge: {
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "4px 10px", borderRadius: 20,
    fontSize: 11, fontFamily: "monospace", whiteSpace: "nowrap",
  },
  statusDot: { width: 6, height: 6, borderRadius: "50%", flexShrink: 0 },
  actionBtns: { display: "flex", gap: 6 },
  actionBtn: {
    border: "none", borderRadius: 6, cursor: "pointer",
    fontSize: 12, fontFamily: "monospace", padding: "6px 12px",
    transition: "opacity 0.15s",
  },
  verifyBtn: { background: "rgba(0,255,135,0.15)", color: "#00ff87" },
  rejectBtn: { background: "rgba(255,59,48,0.12)", color: "#ff3b30" },
  checkedInLabel: { color: "#60a5fa", fontSize: 12, fontFamily: "monospace" },

  footer: {
    textAlign: "center", color: "#333",
    fontFamily: "monospace", fontSize: 11,
    marginTop: 24, letterSpacing: "0.05em",
  },
};
