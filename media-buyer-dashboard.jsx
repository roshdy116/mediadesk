import { useState, useRef } from "react";

/* ══════════════════════════════════════
   CONSTANTS
══════════════════════════════════════ */
const PLATFORMS = ["Meta", "Google", "TikTok", "Amazon"];
const PLATFORM_COLORS = { Meta: "#1877F2", Google: "#34A853", TikTok: "#FF0050", Amazon: "#FF9900" };
const OBJECTIVES = ["Conversions", "Messages", "Traffic", "Awareness", "App Installs"];
const OBJ_COLORS = { Conversions: "#22c55e", Messages: "#8b5cf6", Traffic: "#06b6d4", Awareness: "#f59e0b", "App Installs": "#ec4899" };

/* ══════════════════════════════════════
   HELPERS
══════════════════════════════════════ */
const n = (v) => parseFloat(String(v || "").replace(/[$,%\s]/g, "")) || 0;
const todayStr = () => new Date().toISOString().split("T")[0];
const formatDate = (d) => new Date(d).toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "short" });

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const delim = lines[0].split("\t").length > lines[0].split(",").length ? "\t" : ",";
  const headers = lines[0].split(delim).map(h => h.replace(/"/g, "").trim());
  const rows = lines.slice(1).map(line => {
    const cells = line.split(delim).map(c => c.replace(/"/g, "").trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cells[i] || ""; });
    return obj;
  }).filter(r => Object.values(r).some(v => v));
  return { headers, rows };
}

function detectPlatform(headers) {
  const h = headers.join(" ").toLowerCase();
  if (h.includes("customer search term") || h.includes("acos")) return "Amazon";
  if (h.includes("quality score") || h.includes("search keyword")) return "Google";
  if (h.includes("reach") && (h.includes("result") || h.includes("impression"))) return "Meta";
  if (h.includes("video views") || h.includes("tiktok")) return "TikTok";
  return null;
}

function buildSummary(headers, rows) {
  const numCols = headers.filter(h => {
    const vals = rows.map(r => parseFloat(String(r[h]).replace(/[$,%]/g, ""))).filter(v => !isNaN(v));
    return vals.length > rows.length * 0.3;
  });
  const totals = {};
  numCols.forEach(col => {
    totals[col] = rows.reduce((s, r) => s + (parseFloat(String(r[col]).replace(/[$,%]/g, "")) || 0), 0).toFixed(2);
  });
  return { headers, totals, topRows: rows.slice(0, 20), totalRows: rows.length };
}

/* ══════════════════════════════════════
   UI COMPONENTS
══════════════════════════════════════ */
function Chip({ color, children, small, onClick }) {
  return (
    <span onClick={onClick} style={{
      background: color + "22", color, border: `1px solid ${color}44`,
      padding: small ? "1px 8px" : "3px 12px", borderRadius: 20,
      fontSize: small ? 10 : 12, fontWeight: 700, whiteSpace: "nowrap",
      cursor: onClick ? "pointer" : "default"
    }}>{children}</span>
  );
}

function ScoreMeter({ score, status }) {
  const color = status === "good" ? "#22c55e" : status === "warning" ? "#f59e0b" : "#ef4444";
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ position: "relative", width: 80, height: 80, margin: "0 auto" }}>
        <svg viewBox="0 0 80 80" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="40" cy="40" r="32" fill="none" stroke="#1e2a3a" strokeWidth="8" />
          <circle cx="40" cy="40" r="32" fill="none" stroke={color} strokeWidth="8"
            strokeDasharray={`${(score / 100) * 201} 201`} strokeLinecap="round" />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
          <div style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 18, color }}>{score}</div>
          <div style={{ fontSize: 8, color: "#64748b" }}>/ 100</div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════
   AI ANALYSIS
══════════════════════════════════════ */
async function runAI({ summary, platform, objective, targets, date }) {
  const analysisRules = {
    Meta: {
      Conversions: "حلل ROAS مقارنة بالـ target، CPA، CTR، Frequency (لو فوق 3 = fatigue)، CVR، أحسن وأسوأ ad set",
      Messages: "حلل Cost per Message مقارنة بالـ target، Message Rate، أنهي ad بيجيب أرخص رسالة، الـ CTR",
      Traffic: "حلل CPC، CTR، Landing Page Views، أنهي حملة بتجيب أرخص click",
      Awareness: "حلل CPM، Reach، Frequency (لو فوق 4 = saturation)، أنهي حملة بتوصل لناس أكتر"
    },
    Google: {
      Conversions: "حلل Conversion Rate، CPA، ROAS، Quality Score، أنهي keyword بيجيب أحسن نتيجة",
      Traffic: "حلل CTR، CPC، أنهي keyword بيجيب أرخص click بجودة"
    },
    Amazon: {
      Conversions: "حلل ACoS مقارنة بالـ target، TACoS، أنهي search term winner، أنهي تحتاج negative"
    },
    TikTok: {
      Conversions: "حلل CPM، CTR، CPA، أنهي video بيحقق أحسن view rate",
      Awareness: "حلل CPM، Video View Rate، Reach"
    }
  };

  const rules = analysisRules[platform]?.[objective] || "حلل الـ KPIs الرئيسية ومقارنتها بالـ targets";

  const prompt = `أنت خبير Media Buyer Ecommerce. حلّل تقرير الإعلانات التالي باللغة العربية بشكل احترافي.

📅 التاريخ: ${date}
📱 البلاتفورم: ${platform}
🎯 الـ Objective: ${objective}
⚡ قواعد التحليل: ${rules}

🎯 أهداف الكلايت:
${Object.entries(targets).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

📊 بيانات التقرير:
- عدد الصفوف: ${summary.totalRows}
- الأعمدة: ${summary.headers.slice(0, 20).join(", ")}
- المجاميع: ${JSON.stringify(summary.totals)}
- عينة البيانات: ${JSON.stringify(summary.topRows.slice(0, 12))}

⚠️ مهم: لازم تحلل بناءً على قواعد التحليل المحددة أعلاه وتقارن بالـ targets.

رد بـ JSON فقط بدون أي نص قبله أو بعده:
{
  "overall_status": "good|warning|critical",
  "score": 0-100,
  "summary": "ملخص دقيق في جملتين بناءً على الداتا الفعلية",
  "key_metrics": [
    {"label": "اسم المتريك", "value": "القيمة الفعلية", "target": "الـ target لو موجود", "status": "good|warning|bad", "note": "تعليق قصير"}
  ],
  "top_performers": [
    {"name": "اسم الحملة/الـ Ad", "reason": "سبب النجاح بالأرقام", "metric": "الرقم المميز"}
  ],
  "low_performers": [
    {"name": "اسم الحملة/الـ Ad", "problem": "المشكلة بالأرقام", "suggestion": "الحل المحدد"}
  ],
  "actions": [
    {"priority": "urgent|high|medium", "action": "الإجراء المحدد", "why": "السبب بالأرقام", "how": "خطوات التنفيذ بالتفصيل", "impact": "التأثير المتوقع"}
  ],
  "insights": ["insight مهم 1 بأرقام", "insight 2", "insight 3"],
  "budget_recommendation": "توصية بخصوص الميزانية",
  "next_24h": ["أول حاجة تعملها", "تاني حاجة", "تالت حاجة"]
}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });
  const data = await res.json();
  const text = data.content?.map(c => c.text || "").join("") || "";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

/* ══════════════════════════════════════
   REPORT VIEW COMPONENT
══════════════════════════════════════ */
function ReportView({ report }) {
  const [showRaw, setShowRaw] = useState(false);
  const statusColors = { good: "#22c55e", warning: "#f59e0b", critical: "#ef4444", bad: "#ef4444" };
  const priorityColors = { urgent: "#ef4444", high: "#f59e0b", medium: "#3b82f6" };
  const priorityLabel = { urgent: "🔴 عاجل", high: "🟡 مهم", medium: "🔵 متوسط" };
  const S = styles;

  return (
    <div style={{ display: "grid", gap: 14 }}>

      {/* Header */}
      <div style={{ background: report.overall_status === "good" ? "#0f2a1a" : report.overall_status === "warning" ? "#2a1f0f" : "#2a0f0f", border: `1px solid ${statusColors[report.overall_status]}44`, borderRadius: 12, padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 28 }}>{report.overall_status === "good" ? "✅" : report.overall_status === "warning" ? "⚠️" : "🚨"}</span>
              <div>
                <div style={{ color: statusColors[report.overall_status], fontWeight: 800, fontSize: 16 }}>
                  {report.overall_status === "good" ? "الحملات شغالة كويس" : report.overall_status === "warning" ? "في حاجات محتاجة انتباه" : "محتاج تدخل فوري"}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 5, flexWrap: "wrap" }}>
                  <Chip color={PLATFORM_COLORS[report.platform] || "#64748b"} small>{report.platform}</Chip>
                  <Chip color={OBJ_COLORS[report.objective] || "#64748b"} small>{report.objective}</Chip>
                  <span style={{ color: "#475569", fontSize: 11, alignSelf: "center" }}>{report.date}</span>
                </div>
              </div>
            </div>
            <div style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6 }}>{report.summary}</div>
          </div>
          <ScoreMeter score={report.score} status={report.overall_status} />
        </div>
      </div>

      {/* Next 24h */}
      {report.next_24h?.length > 0 && (
        <div style={{ background: "#0d1117", border: "1px solid #3b82f633", borderRadius: 10, padding: 14 }}>
          <div style={{ color: "#3b82f6", fontWeight: 700, fontSize: 13, marginBottom: 10 }}>⏰ أول 3 حاجات تعملها دلوقتي</div>
          <div style={{ display: "grid", gap: 6 }}>
            {report.next_24h.map((a, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span style={{ background: "#3b82f6", color: "#fff", borderRadius: "50%", width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                <span style={{ color: "#e2e8f0", fontSize: 13 }}>{a}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Metrics */}
      {report.key_metrics?.length > 0 && (
        <div style={S.card}>
          <div style={S.cardTitle}>📊 المتريكس الرئيسية</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(140px,1fr))", gap: 10 }}>
            {report.key_metrics.map((m, i) => {
              const c = m.status === "good" ? "#22c55e" : m.status === "bad" ? "#ef4444" : "#f59e0b";
              return (
                <div key={i} style={{ background: "#080c14", border: `1px solid ${c}22`, borderRadius: 8, padding: "12px 10px", textAlign: "center" }}>
                  <div style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 17, color: c }}>{m.value}</div>
                  {m.target && <div style={{ color: "#475569", fontSize: 9, marginTop: 1 }}>target: {m.target}</div>}
                  <div style={{ color: "#94a3b8", fontSize: 10, marginTop: 3 }}>{m.label}</div>
                  {m.note && <div style={{ color: c, fontSize: 9, marginTop: 3 }}>{m.note}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions */}
      {report.actions?.length > 0 && (
        <div style={S.card}>
          <div style={S.cardTitle}>⚡ الإجراءات المطلوبة</div>
          <div style={{ display: "grid", gap: 10 }}>
            {[...report.actions].sort((a, b) => ({ urgent: 0, high: 1, medium: 2 }[a.priority] - { urgent: 0, high: 1, medium: 2 }[b.priority])).map((act, i) => (
              <div key={i} style={{ background: "#080c14", border: `1px solid ${priorityColors[act.priority]}33`, borderRadius: 9, padding: "14px 16px" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                  <span style={{ background: priorityColors[act.priority] + "22", color: priorityColors[act.priority], padding: "2px 10px", borderRadius: 20, fontSize: 10, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>{priorityLabel[act.priority]}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: "#fff", fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{act.action}</div>
                    <div style={{ color: "#94a3b8", fontSize: 12, marginBottom: 6 }}>📌 {act.why}</div>
                    <div style={{ background: "#0d1117", borderRadius: 6, padding: "7px 10px", color: "#60a5fa", fontSize: 11, marginBottom: act.impact ? 5 : 0 }}>🛠 {act.how}</div>
                    {act.impact && <div style={{ color: "#22c55e", fontSize: 11 }}>📈 {act.impact}</div>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top & Low */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {report.top_performers?.length > 0 && (
          <div style={S.card}>
            <div style={S.cardTitle}>🏆 الأفضل أداءً</div>
            {report.top_performers.map((p, i) => (
              <div key={i} style={{ background: "#0f2a1a", borderRadius: 8, padding: "10px 12px", marginBottom: 8 }}>
                <div style={{ color: "#22c55e", fontWeight: 700, fontSize: 12 }}>{p.name}</div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2 }}>{p.reason}</div>
                {p.metric && <div style={{ color: "#22c55e", fontFamily: "monospace", fontSize: 11, marginTop: 3 }}>{p.metric}</div>}
              </div>
            ))}
          </div>
        )}
        {report.low_performers?.length > 0 && (
          <div style={S.card}>
            <div style={S.cardTitle}>⚠️ تحتاج تحسين</div>
            {report.low_performers.map((p, i) => (
              <div key={i} style={{ background: "#2a0f0f", borderRadius: 8, padding: "10px 12px", marginBottom: 8 }}>
                <div style={{ color: "#ef4444", fontWeight: 700, fontSize: 12 }}>{p.name}</div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2 }}>{p.problem}</div>
                {p.suggestion && <div style={{ color: "#f59e0b", fontSize: 11, marginTop: 3 }}>💡 {p.suggestion}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Insights + Budget */}
      {(report.insights?.length > 0 || report.budget_recommendation) && (
        <div style={S.card}>
          <div style={S.cardTitle}>💡 Insights</div>
          {report.insights?.map((ins, i) => (
            <div key={i} style={{ display: "flex", gap: 8, marginBottom: 7 }}>
              <span style={{ color: "#f59e0b", flexShrink: 0 }}>◆</span>
              <span style={{ color: "#94a3b8", fontSize: 12 }}>{ins}</span>
            </div>
          ))}
          {report.budget_recommendation && (
            <div style={{ marginTop: 10, background: "#080c14", borderRadius: 7, padding: "10px 12px", border: "1px solid #f59e0b22" }}>
              <span style={{ color: "#f59e0b", fontWeight: 700, fontSize: 12 }}>💰 توصية الميزانية: </span>
              <span style={{ color: "#94a3b8", fontSize: 12 }}>{report.budget_recommendation}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════
   DAILY LOG COMPONENT
══════════════════════════════════════ */
function DailyLog({ logs }) {
  const [selectedLog, setSelectedLog] = useState(null);
  const [filterPlatform, setFilterPlatform] = useState("All");
  const [filterObj, setFilterObj] = useState("All");
  const S = styles;

  const filtered = logs
    .filter(l => filterPlatform === "All" || l.platform === filterPlatform)
    .filter(l => filterObj === "All" || l.objective === filterObj);

  const platforms = [...new Set(logs.map(l => l.platform))];
  const objectives = [...new Set(logs.map(l => l.objective))];

  if (selectedLog) return (
    <div>
      <button onClick={() => setSelectedLog(null)} style={{ background: "#1e2a3a", color: "#94a3b8", border: "none", borderRadius: 7, padding: "7px 14px", cursor: "pointer", fontFamily: "inherit", fontSize: 12, marginBottom: 14 }}>← رجوع للسجل</button>
      <ReportView report={selectedLog.analysis} />
    </div>
  );

  return (
    <div>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
        {[
          { l: "إجمالي التقارير", v: logs.length, c: "#3b82f6" },
          { l: "هذا الأسبوع", v: logs.filter(l => new Date(l.date) >= new Date(Date.now() - 7 * 864e5)).length, c: "#8b5cf6" },
          { l: "تنبيهات", v: logs.filter(l => l.analysis?.overall_status === "critical").length, c: "#ef4444" },
          { l: "Avg Score", v: logs.length ? Math.round(logs.reduce((s, l) => s + (l.analysis?.score || 0), 0) / logs.length) : "—", c: "#22c55e" },
        ].map((s, i) => (
          <div key={i} style={{ background: "#080c14", border: `1px solid ${s.c}33`, borderRadius: 8, padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 20, color: s.c }}>{s.v}</div>
            <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{s.l}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <select value={filterPlatform} onChange={e => setFilterPlatform(e.target.value)} style={{ ...S.input, width: "auto", padding: "6px 10px", fontSize: 12 }}>
          <option value="All">كل البلاتفورمز</option>
          {platforms.map(p => <option key={p}>{p}</option>)}
        </select>
        <select value={filterObj} onChange={e => setFilterObj(e.target.value)} style={{ ...S.input, width: "auto", padding: "6px 10px", fontSize: 12 }}>
          <option value="All">كل الـ Objectives</option>
          {objectives.map(o => <option key={o}>{o}</option>)}
        </select>
        {(filterPlatform !== "All" || filterObj !== "All") && (
          <button onClick={() => { setFilterPlatform("All"); setFilterObj("All"); }} style={{ background: "#1e2a3a", color: "#ef4444", border: "none", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 11, fontFamily: "inherit" }}>✕ مسح</button>
        )}
      </div>

      {filtered.length === 0
        ? <div style={{ ...S.card, textAlign: "center", padding: 50 }}>
          <div style={{ fontSize: 36 }}>📁</div>
          <div style={{ color: "#64748b", marginTop: 10 }}>لا يوجد تقارير بعد — ارفع أول تقرير!</div>
        </div>
        : <div style={{ display: "grid", gap: 10 }}>
          {filtered.map((log, i) => {
            const status = log.analysis?.overall_status;
            const statusIcon = status === "good" ? "✅" : status === "warning" ? "⚠️" : "🚨";
            const statusColor = status === "good" ? "#22c55e" : status === "warning" ? "#f59e0b" : "#ef4444";
            return (
              <div key={i} onClick={() => setSelectedLog(log)}
                style={{ ...S.card, cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <div style={{ width: 44, height: 44, borderRadius: 10, background: (PLATFORM_COLORS[log.platform] || "#64748b") + "22", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>
                    {log.platform === "Meta" ? "📘" : log.platform === "Google" ? "🔍" : log.platform === "Amazon" ? "📦" : "📱"}
                  </div>
                  <div>
                    <div style={{ color: "#fff", fontWeight: 700, fontSize: 14 }}>{log.platform} · {log.objective}</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap", alignItems: "center" }}>
                      <span style={{ color: "#64748b", fontSize: 11 }}>{formatDate(log.date)}</span>
                      <span style={{ color: "#475569" }}>·</span>
                      <span style={{ color: "#64748b", fontSize: 11 }}>{log.totalRows} صف</span>
                      {log.analysis?.score && <span style={{ color: statusColor, fontSize: 11, fontFamily: "monospace" }}>Score: {log.analysis.score}</span>}
                    </div>
                    {log.analysis?.summary && <div style={{ color: "#64748b", fontSize: 11, marginTop: 3, maxWidth: 400 }}>{log.analysis.summary.slice(0, 80)}...</div>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span style={{ fontSize: 22 }}>{statusIcon}</span>
                  <span style={{ color: "#475569", fontSize: 18 }}>›</span>
                </div>
              </div>
            );
          })}
        </div>
      }
    </div>
  );
}

/* ══════════════════════════════════════
   MAIN APP
══════════════════════════════════════ */
export default function App() {
  const fileRef = useRef();
  const [view, setView] = useState("upload"); // upload | log | how
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState([]);

  // Upload form state
  const [uploadForm, setUploadForm] = useState({
    platform: "Meta",
    objective: "Conversions",
    date: todayStr(),
    targets: { roas: "2.5", cpa: "50", cpr: "15", acos: "25", budget: "500" }
  });

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.name.match(/\.(csv|tsv|txt)$/i)) { setError("برفع ملف CSV أو TSV"); return; }
    setError(""); setLoading(true); setResult(null);

    const text = await file.text();
    const { headers, rows } = parseCSV(text);
    if (!rows.length) { setError("الملف فاضي أو غير صالح"); setLoading(false); return; }

    // Auto detect platform
    const detected = detectPlatform(headers);
    if (detected) setUploadForm(p => ({ ...p, platform: detected }));

    const summary = buildSummary(headers, rows);

    try {
      const analysis = await runAI({
        summary,
        platform: detected || uploadForm.platform,
        objective: uploadForm.objective,
        targets: uploadForm.targets,
        date: uploadForm.date
      });

      const log = {
        date: uploadForm.date,
        platform: detected || uploadForm.platform,
        objective: uploadForm.objective,
        targets: uploadForm.targets,
        totalRows: rows.length,
        fileName: file.name,
        analysis: { ...analysis, date: uploadForm.date, platform: detected || uploadForm.platform, objective: uploadForm.objective },
        savedAt: new Date().toISOString()
      };

      setResult(log);
      setLogs(p => [log, ...p]);
    } catch (e) {
      setError("مشكلة في التحليل — جرب تاني");
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const S = styles;

  return (
    <div style={S.root}>
      {/* ── HEADER ── */}
      <div style={S.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 26, color: "#f59e0b" }}>◈</span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: "#fff" }}>MediaDesk AI Analyzer</div>
            <div style={{ fontSize: 10, color: "#475569" }}>ارفع تقرير يومي — أنا أحلله وأقولك تعمل إيه</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { id: "upload", label: "📂 تحليل جديد" },
            { id: "log", label: `📁 السجل اليومي (${logs.length})` },
            { id: "how", label: "🔍 بحلل إزاي؟" },
          ].map(t => (
            <button key={t.id} onClick={() => setView(t.id)}
              style={{ ...S.tab, ...(view === t.id ? S.tabActive : {}), padding: "7px 14px" }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: 20, maxWidth: 1100, margin: "0 auto" }}>

        {/* ══ UPLOAD VIEW ══ */}
        {view === "upload" && (
          <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 18, alignItems: "start" }}>

            {/* Settings Panel */}
            <div style={{ display: "grid", gap: 12 }}>
              <div style={S.card}>
                <div style={S.cardTitle}>⚙️ إعدادات التقرير</div>

                {/* Date */}
                <div style={{ marginBottom: 12 }}>
                  <label style={S.label}>📅 تاريخ التقرير</label>
                  <input type="date" value={uploadForm.date} onChange={e => setUploadForm(p => ({ ...p, date: e.target.value }))} style={S.input} />
                </div>

                {/* Platform */}
                <div style={{ marginBottom: 12 }}>
                  <label style={S.label}>📱 البلاتفورم</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    {PLATFORMS.map(p => (
                      <button key={p} onClick={() => setUploadForm(prev => ({ ...prev, platform: p }))}
                        style={{ padding: "7px 6px", borderRadius: 7, border: `1px solid ${uploadForm.platform === p ? PLATFORM_COLORS[p] : "#1e2a3a"}`, background: uploadForm.platform === p ? PLATFORM_COLORS[p] + "22" : "#080c14", color: uploadForm.platform === p ? PLATFORM_COLORS[p] : "#64748b", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 700 }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Objective */}
                <div style={{ marginBottom: 14 }}>
                  <label style={S.label}>🎯 الـ Objective</label>
                  <div style={{ display: "grid", gap: 5 }}>
                    {OBJECTIVES.map(o => (
                      <button key={o} onClick={() => setUploadForm(p => ({ ...p, objective: o }))}
                        style={{ padding: "7px 10px", borderRadius: 7, border: `1px solid ${uploadForm.objective === o ? (OBJ_COLORS[o] || "#f59e0b") : "#1e2a3a"}`, background: uploadForm.objective === o ? (OBJ_COLORS[o] || "#f59e0b") + "22" : "#080c14", color: uploadForm.objective === o ? (OBJ_COLORS[o] || "#f59e0b") : "#64748b", cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 600, textAlign: "right" }}>
                        {o}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Targets */}
                <div style={S.cardTitle}>🎯 أهدافك</div>
                {[
                  { k: "budget", l: "Budget اليومي ($)" },
                  ...(uploadForm.objective === "Conversions" ? [{ k: "roas", l: "ROAS Target" }, { k: "cpa", l: "CPA Target ($)" }] : []),
                  ...(uploadForm.objective === "Messages" ? [{ k: "cpr", l: "Cost/Message ($)" }, { k: "cpa", l: "Cost/Order ($)" }] : []),
                  ...(uploadForm.platform === "Amazon" ? [{ k: "acos", l: "ACoS Target (%)" }] : []),
                ].map(f => (
                  <div key={f.k} style={{ marginBottom: 8 }}>
                    <label style={S.label}>{f.l}</label>
                    <input type="number" value={uploadForm.targets[f.k] || ""} onChange={e => setUploadForm(p => ({ ...p, targets: { ...p.targets, [f.k]: e.target.value } }))} style={S.input} />
                  </div>
                ))}
              </div>
            </div>

            {/* Upload Area + Result */}
            <div>
              {!result && !loading && (
                <>
                  {/* Drop Zone */}
                  <div
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={e => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
                    onClick={() => fileRef.current?.click()}
                    style={{ border: `2px dashed ${dragOver ? "#f59e0b" : "#1e2a3a"}`, borderRadius: 14, padding: "60px 20px", textAlign: "center", cursor: "pointer", background: dragOver ? "#f59e0b08" : "#0d1117", transition: "all .2s", marginBottom: 16 }}>
                    <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
                    <div style={{ fontSize: 52, marginBottom: 12 }}>📂</div>
                    <div style={{ color: "#fff", fontWeight: 800, fontSize: 18, marginBottom: 6 }}>ارفع تقرير {uploadForm.platform}</div>
                    <div style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>اسحب الملف هنا أو اضغط للاختيار · CSV / TSV</div>
                    <div style={{ background: "#080c14", borderRadius: 8, padding: "10px 16px", display: "inline-block", textAlign: "right" }}>
                      <div style={{ color: "#475569", fontSize: 11, marginBottom: 4 }}>📍 من فين تنزّل الملف؟</div>
                      <div style={{ color: "#64748b", fontSize: 11 }}>
                        {uploadForm.platform === "Meta" && "Ads Manager → Reports → Export → CSV"}
                        {uploadForm.platform === "Google" && "Google Ads → Reports → Download → CSV"}
                        {uploadForm.platform === "Amazon" && "Advertising Console → Reports → Search Term → Download"}
                        {uploadForm.platform === "TikTok" && "TikTok Ads Manager → Reporting → Export → CSV"}
                      </div>
                    </div>
                  </div>

                  {/* How it's analyzed preview */}
                  <div style={{ background: "#0d1117", border: "1px solid #1e2a3a", borderRadius: 10, padding: 14 }}>
                    <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>🔍 هيحلل إيه بالظبط؟</div>
                    <div style={{ display: "grid", gap: 5 }}>
                      {getAnalysisCriteria(uploadForm.platform, uploadForm.objective).map((c, i) => (
                        <div key={i} style={{ display: "flex", gap: 8 }}>
                          <span style={{ color: "#f59e0b", flexShrink: 0 }}>▸</span>
                          <span style={{ color: "#64748b", fontSize: 11 }}>{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {error && <div style={{ background: "#2a0f0f", color: "#ef4444", borderRadius: 8, padding: "10px 14px", marginBottom: 12, fontSize: 12 }}>⚠ {error}</div>}

              {loading && (
                <div style={{ ...S.card, textAlign: "center", padding: 70 }}>
                  <div style={{ fontSize: 44, marginBottom: 14 }}>🤖</div>
                  <div style={{ color: "#f59e0b", fontWeight: 800, fontSize: 16, marginBottom: 6 }}>بحلل التقرير...</div>
                  <div style={{ color: "#64748b", fontSize: 12, marginBottom: 4 }}>بشوف الداتا وبقارنها بـ targets</div>
                  <div style={{ color: "#475569", fontSize: 11 }}>بجهزلك توصيات دلوقتي</div>
                  <style>{`@keyframes pulse{0%,100%{opacity:.3;transform:scale(.7)}50%{opacity:1;transform:scale(1)}}`}</style>
                  <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 20 }}>
                    {[0, 1, 2].map(i => <div key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b", animation: `pulse 1s ${i * 0.25}s infinite` }} />)}
                  </div>
                </div>
              )}

              {result && !loading && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span style={{ color: "#22c55e", fontWeight: 700 }}>✅ تم التحليل والحفظ</span>
                      <span style={{ color: "#475569", fontSize: 11 }}>{result.fileName}</span>
                    </div>
                    <button onClick={() => setResult(null)} style={{ background: "#1e2a3a", color: "#f59e0b", border: "1px solid #f59e0b33", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontFamily: "inherit", fontSize: 12 }}>📂 تحليل جديد</button>
                  </div>
                  <ReportView report={result.analysis} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ LOG VIEW ══ */}
        {view === "log" && (
          <div>
            <div style={S.pageHeader}>
              <h1 style={S.pageTitle}>📁 السجل اليومي</h1>
              <button onClick={() => setView("upload")} style={S.primaryBtn}>+ تحليل جديد</button>
            </div>
            <DailyLog logs={logs} />
          </div>
        )}

        {/* ══ HOW VIEW ══ */}
        {view === "how" && (
          <div>
            <h1 style={{ ...S.pageTitle, marginBottom: 20 }}>🔍 بحلل إزاي؟</h1>
            <div style={{ display: "grid", gap: 14 }}>
              {PLATFORMS.map(platform => (
                <div key={platform} style={S.card}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14 }}>
                    <span style={{ fontSize: 22 }}>{platform === "Meta" ? "📘" : platform === "Google" ? "🔍" : platform === "Amazon" ? "📦" : "📱"}</span>
                    <Chip color={PLATFORM_COLORS[platform]}>{platform}</Chip>
                  </div>
                  <div style={{ display: "grid", gap: 10 }}>
                    {OBJECTIVES.map(obj => {
                      const criteria = getAnalysisCriteria(platform, obj);
                      if (!criteria.length) return null;
                      return (
                        <div key={obj} style={{ background: "#080c14", borderRadius: 8, padding: "10px 12px" }}>
                          <div style={{ marginBottom: 8 }}><Chip color={OBJ_COLORS[obj] || "#64748b"} small>{obj}</Chip></div>
                          {criteria.map((c, i) => (
                            <div key={i} style={{ display: "flex", gap: 7, marginBottom: 4 }}>
                              <span style={{ color: "#f59e0b", flexShrink: 0, fontSize: 11 }}>▸</span>
                              <span style={{ color: "#64748b", fontSize: 11 }}>{c}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Analysis Criteria ── */
function getAnalysisCriteria(platform, objective) {
  const map = {
    Meta: {
      Conversions: [
        "ROAS مقارنة بالـ target — عالي أو واطي؟",
        "CPA — تكلفة كل شراء مقارنة بالـ target",
        "CTR — الناس بتتفاعل مع الإعلان؟ (+1% كويس)",
        "CVR — اللي بيدخل الموقع بيشتري؟",
        "Frequency — لو فوق 3 = الإعلان محتاج تجديد (Ad Fatigue)",
        "أحسن وأسوأ Ad Set بالأرقام",
        "توصية رفع أو خفض الميزانية",
      ],
      Messages: [
        "Cost per Message مقارنة بالـ target",
        "Message Rate — كام % من الـ clicks بتبعت رسالة؟",
        "أنهي Ad بيجيب أرخص رسالة بجودة",
        "CTR وCPM للمقارنة بين الـ Ads",
        "توصية scaling للـ winner Ads",
      ],
      Traffic: [
        "CPC مقارنة بالـ target",
        "CTR — جودة الـ creative والـ audience",
        "Landing Page View Rate — فين الناس بتوقف؟",
        "CPM — تكلفة الوصول للألف شخص",
      ],
      Awareness: [
        "CPM — تكلفة الوصول للألف شخص",
        "Reach — كام شخص وصلتله؟",
        "Frequency — لو فوق 4 = saturation محتاج audience جديد",
        "Impression Share بين الـ Ads",
      ],
    },
    Google: {
      Conversions: [
        "Conversion Rate — كام % من الـ clicks بيتحولوا لـ purchase؟",
        "CPA مقارنة بالـ target",
        "ROAS على مستوى الـ campaign والـ ad group",
        "Quality Score — لو واطي بيرفع التكلفة",
        "أحسن وأسوأ keyword بالـ conversion value",
        "Search Impression Share — إيه % من السوق بتاخده؟",
      ],
      Traffic: [
        "CTR على مستوى الـ keywords",
        "CPC وتأثيره على الـ budget",
        "أنهي keyword بيجيب أكتر traffic بأقل تكلفة",
        "Bounce Rate الـ keywords اللي جودة trafficها عالية",
      ],
    },
    Amazon: {
      Conversions: [
        "ACoS مقارنة بالـ target — Advertising Cost of Sales",
        "TACoS — نسبة الإنفاق على الإعلان من إجمالي المبيعات",
        "Winners — الـ search terms اللي ACoS تحت الـ target و2+ orders",
        "Negatives — الـ search terms اللي ACoS فوق الـ target بكتير وبتصرف فلوس",
        "Conversion Rate من Click لـ Order",
        "CPC وتأثيره على الـ ACoS",
      ],
    },
    TikTok: {
      Conversions: [
        "CPM وCTR لمقارنة الـ creatives",
        "CPA مقارنة بالـ target",
        "Video View Rate — الناس بتتفرج لآخر الفيديو؟",
        "أنهي فيديو بيحقق أحسن conversion",
      ],
      Awareness: [
        "CPM — تكلفة الوصول",
        "Video View Rate و6s View Rate",
        "Reach وUnique Reach",
      ],
    },
  };
  return map[platform]?.[objective] || [
    "مقارنة الـ KPIs الرئيسية بالـ targets",
    "تحديد أحسن وأسوأ حملة",
    "توصيات تحسين الأداء",
  ];
}

/* ── Styles ── */
const styles = {
  root: { minHeight: "100vh", background: "#080c14", fontFamily: "system-ui,-apple-system,Arial,sans-serif", direction: "rtl", color: "#e2e8f0" },
  header: { background: "#0d1117", borderBottom: "1px solid #1e2a3a", padding: "14px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, position: "sticky", top: 0, zIndex: 50 },
  card: { background: "#0d1117", border: "1px solid #1e2a3a", borderRadius: 10, padding: 16, marginBottom: 0 },
  cardTitle: { color: "#64748b", fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginBottom: 12 },
  label: { display: "block", color: "#64748b", fontSize: 11, marginBottom: 5 },
  input: { width: "100%", background: "#080c14", border: "1px solid #1e2a3a", borderRadius: 6, padding: "8px 10px", color: "#fff", fontSize: 12, fontFamily: "inherit", outline: "none", direction: "ltr", boxSizing: "border-box" },
  tab: { background: "none", border: "1px solid #1e2a3a", color: "#64748b", borderRadius: 7, cursor: "pointer", fontFamily: "inherit", fontSize: 12 },
  tabActive: { background: "#1e2a3a", color: "#f59e0b", borderColor: "#f59e0b44" },
  pageHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 },
  pageTitle: { margin: 0, fontSize: 20, fontWeight: 800, color: "#fff" },
  primaryBtn: { background: "#f59e0b", color: "#080c14", border: "none", borderRadius: 7, padding: "9px 16px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit", fontSize: 13 },
};
