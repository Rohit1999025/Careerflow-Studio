import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  Send,
  Sparkles,
  Undo2,
  Redo2,
  FileText,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Download,
  History,
  Building2,
  Target,
  Wand2,
} from "lucide-react";

const API_BASE = "http://localhost:8000/api";

const QUICK_PROMPTS = [
  { icon: Building2, text: "Optimize my resume for Google" },
  {
    icon: Target,
    text: "Make my skills section more relevant for a Data Scientist role",
  },
  {
    icon: Wand2,
    text: "Strengthen my experience bullets with metrics and action verbs",
  },
];

export default function App() {
  const [sessionId, setSessionId] = useState(null);
  const [resume, setResume] = useState(null);
  const [versions, setVersions] = useState([]);
  const [currentVersion, setCurrentVersion] = useState(1);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const fetchVersions = async (sid) => {
    try {
      const res = await fetch(`${API_BASE}/session/${sid}`);
      if (!res.ok) return;
      const data = await res.json();
      setVersions(data.versions || []);
    } catch {
      // ignore background refresh error
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Upload failed");
      }
      const data = await res.json();
      setSessionId(data.session_id);
      setResume(data.resume);
      setCurrentVersion(data.version);
      setMessages([
        {
          role: "assistant",
          content: data.message,
          trace: [
            "Parsed resume into structured JSON",
            "Indexed sections into ChromaDB",
          ],
          meta: {},
        },
      ]);
      await fetchVersions(data.session_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (textOverride = null) => {
    const text = (textOverride ?? input).trim();
    if (!text || !sessionId || loading) return;

    setInput("");
    setError("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, message: text }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Chat request failed");
      }
      const data = await res.json();
      setResume(data.resume);
      setCurrentVersion(data.version);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
          trace: data.trace || [],
          meta: data.meta || {},
        },
      ]);
      await fetchVersions(sessionId);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreVersion = async (vNum) => {
    if (!sessionId || vNum === currentVersion) return;
    try {
      const res = await fetch(
        `${API_BASE}/session/${sessionId}/restore/${vNum}`,
        { method: "POST" },
      );
      if (!res.ok) return;
      const data = await res.json();
      setResume(data.resume);
      setCurrentVersion(data.current_version);
    } catch {
      setError("Failed to restore version.");
    }
  };

  return (
    <div className="flex flex-col h-screen font-sans bg-zinc-950 text-zinc-100 selection:bg-violet-500/30">
      {/* Top Navbar */}
      <header className="flex items-center justify-between px-5 border-b h-14 bg-zinc-950/90 backdrop-blur border-zinc-800/80 shrink-0 print:hidden">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg shadow-lg bg-gradient-to-br from-violet-500 to-indigo-600 shadow-violet-500/20">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">
                Careerflow Studio
              </span>
              <span className="text-[10px] uppercase tracking-wider bg-violet-500/15 text-violet-300 border border-violet-500/30 px-2 py-0.5 rounded-full font-medium">
                Multi-Agent AI
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {sessionId && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Session {sessionId}</span>
            </div>
          )}

          {resume && (
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 px-3 py-1.5 rounded-lg transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export PDF
            </button>
          )}

          <label className="cursor-pointer flex items-center gap-1.5 bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold px-3.5 py-1.5 rounded-lg transition shadow-sm">
            <Upload className="w-3.5 h-3.5" />
            {uploading
              ? "Parsing..."
              : sessionId
                ? "New Resume"
                : "Upload Resume"}
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={handleUpload}
              className="hidden"
              disabled={uploading}
            />
          </label>
        </div>
      </header>

      {error && (
        <div className="flex items-center gap-2 px-5 py-2 text-xs text-red-300 border-b bg-red-500/10 border-red-500/30 print:hidden">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* LEFT PANE: Dark AI Chat & Agent Orchestrator */}
        <section className="w-full lg:w-[46%] flex flex-col border-r border-zinc-800/80 bg-zinc-950 print:hidden">
          <div className="flex-1 p-5 space-y-5 overflow-y-auto">
            {!sessionId ? (
              <div className="flex flex-col items-center justify-center h-full px-6 text-center">
                <div className="flex items-center justify-center mb-4 border shadow-inner w-14 h-14 rounded-2xl bg-zinc-900 border-zinc-800">
                  <FileText className="w-6 h-6 text-violet-400" />
                </div>
                <h2 className="text-lg font-semibold text-white mb-1.5">
                  Chat with your resume
                </h2>
                <p className="max-w-sm mb-6 text-sm leading-relaxed text-zinc-400">
                  Upload a PDF or DOCX. Specialized agents will research target
                  companies, score job descriptions, and rewrite bullets with
                  measurable impact.
                </p>
                <label className="cursor-pointer flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl shadow-lg shadow-violet-600/20 transition">
                  <Upload className="w-4 h-4" />
                  {uploading ? "Extracting Resume..." : "Upload PDF or DOCX"}
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-violet-600 text-white rounded-br-sm shadow-md shadow-violet-900/20"
                        : "bg-zinc-900 text-zinc-200 border border-zinc-800/90 rounded-bl-sm"
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Agent Reasoning Trace */}
                  {msg.trace && msg.trace.length > 0 && (
                    <div className="mt-2 max-w-[88%] bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 font-medium text-zinc-400">
                        <Cpu className="w-3.5 h-3.5 text-violet-400" />
                        <span>Agent Execution Trace</span>
                      </div>
                      <div className="pl-1 space-y-1">
                        {msg.trace.map((step, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2 text-zinc-300"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* JD Match Score Card */}
                  {msg.meta?.match_score !== undefined && (
                    <div className="mt-2 max-w-[88%] w-full bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold tracking-wider uppercase text-emerald-300">
                          JD Match Score
                        </span>
                        <span className="text-sm font-bold text-emerald-400">
                          {msg.meta.match_score} / 100
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-500 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                          style={{ width: `${msg.meta.match_score}%` }}
                        />
                      </div>
                      {msg.meta.skill_gaps?.length > 0 && (
                        <div className="pt-1">
                          <div className="text-[11px] font-medium text-zinc-400 mb-1.5">
                            Identified Skill Gaps:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.meta.skill_gaps.map((gap, gIdx) => (
                              <span
                                key={gIdx}
                                className="text-[11px] bg-amber-500/10 text-amber-300 border border-amber-500/25 px-2 py-0.5 rounded-md"
                              >
                                {gap}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2.5 text-xs text-violet-300 bg-violet-500/10 border border-violet-500/20 px-3.5 py-2.5 rounded-xl w-fit">
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
                <span>Orchestrating agents & updating resume...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Action Chips */}
          {sessionId && (
            <div className="px-4 py-2.5 border-t border-zinc-900 flex gap-2 overflow-x-auto no-scrollbar">
              {QUICK_PROMPTS.map((q, i) => {
                const Icon = q.icon;
                return (
                  <button
                    key={i}
                    onClick={() => handleSend(q.text)}
                    disabled={loading}
                    className="flex items-center gap-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white px-3 py-1.5 rounded-lg whitespace-nowrap transition disabled:opacity-50"
                  >
                    <Icon className="w-3.5 h-3.5 text-violet-400" />
                    {q.text}
                  </button>
                );
              })}
            </div>
          )}

          {/* Chat Input Bar */}
          <div className="p-4 border-t border-zinc-800/80 bg-zinc-950">
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 focus-within:border-violet-500/60 rounded-xl p-1.5 transition">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder={
                  sessionId
                    ? "Ask to optimize for a company, paste a JD, or enhance a section..."
                    : "Upload a resume to start chatting..."
                }
                disabled={!sessionId || loading}
                className="flex-1 px-3 py-2 text-sm text-white bg-transparent placeholder-zinc-500 focus:outline-none disabled:opacity-50"
              />
              <button
                onClick={() => handleSend()}
                disabled={!sessionId || loading || !input.trim()}
                className="bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white p-2.5 rounded-lg transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Floating A4 Document Canvas */}
        <section className="hidden lg:flex lg:w-[54%] flex-col bg-zinc-900/50 relative">
          {/* Version Control Toolbar */}
          <div className="flex items-center justify-between h-12 px-5 border-b bg-zinc-950/80 backdrop-blur border-zinc-800/80 shrink-0 print:hidden">
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-400">
                Version History
              </span>
              {versions.length > 0 && (
                <select
                  value={currentVersion}
                  onChange={(e) => handleRestoreVersion(Number(e.target.value))}
                  className="text-xs bg-zinc-900 border border-zinc-700 text-zinc-200 rounded-md px-2.5 py-1 focus:outline-none focus:border-violet-500"
                >
                  {versions.map((v) => (
                    <option key={v.version} value={v.version}>
                      v{v.version} — {v.summary?.slice(0, 42)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {versions.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleRestoreVersion(currentVersion - 1)}
                  disabled={currentVersion <= 1}
                  title="Undo"
                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35 transition"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  onClick={() => handleRestoreVersion(currentVersion + 1)}
                  disabled={currentVersion >= versions.length}
                  title="Redo"
                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35 transition"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  Redo
                </button>
              </div>
            )}
          </div>

          {/* Paper Canvas */}
          <div
            className="flex-1 p-8 overflow-y-auto print:p-0"
            style={{
              backgroundImage:
                "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          >
            {!resume ? (
              <div className="flex flex-col items-center justify-center h-full text-sm text-zinc-500">
                <FileText className="w-10 h-10 mb-3 text-zinc-700" />
                <p>Your live optimized resume will render here.</p>
              </div>
            ) : (
              <div className="bg-white text-slate-900 shadow-2xl shadow-black/40 rounded-lg p-10 space-y-6 max-w-[720px] mx-auto min-h-[840px] print:shadow-none print:rounded-none print:p-0">
                {/* Header */}
                <div className="pb-4 border-b-2 border-slate-900">
                  <h1 className="text-3xl font-bold tracking-tight text-slate-950">
                    {resume.name || "Candidate Name"}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1.5 font-medium">
                    {[resume.email, resume.phone].filter(Boolean).join("  •  ")}
                  </p>
                </div>

                {/* Summary */}
                {resume.summary && (
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-700 mb-1.5">
                      Professional Summary
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-700">
                      {resume.summary}
                    </p>
                  </div>
                )}

                {/* Skills */}
                {resume.skills?.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-xs font-bold tracking-widest text-indigo-700 uppercase">
                      Core Skills
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {resume.skills.map((skill, i) => (
                        <span
                          key={i}
                          className="text-xs bg-slate-100 border border-slate-200 text-slate-800 px-2.5 py-1 rounded font-medium"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Experience */}
                {resume.experience?.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-xs font-bold tracking-widest text-indigo-700 uppercase">
                      Experience
                    </h2>
                    <div className="space-y-5">
                      {resume.experience.map((exp, i) => (
                        <div key={i}>
                          <div className="flex items-baseline justify-between">
                            <h3 className="text-sm font-bold text-slate-950">
                              {exp.role}{" "}
                              <span className="font-normal text-slate-500">
                                at
                              </span>{" "}
                              {exp.company}
                            </h3>
                            <span className="text-xs font-medium text-slate-500">
                              {exp.duration}
                            </span>
                          </div>
                          <ul className="list-disc list-outside ml-4 mt-2 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                            {exp.bullets?.map((b, j) => (
                              <li key={j}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education */}
                {resume.education?.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-xs font-bold tracking-widest text-indigo-700 uppercase">
                      Education
                    </h2>
                    <div className="space-y-2">
                      {resume.education.map((edu, i) => (
                        <div
                          key={i}
                          className="flex justify-between text-sm text-slate-800"
                        >
                          <span>
                            <strong className="text-slate-950">
                              {edu.degree}
                            </strong>
                            , {edu.institution}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {edu.year}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
