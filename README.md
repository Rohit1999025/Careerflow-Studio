# Assignment — Conversational Resume Optimization System

An agentic, conversational AI system where users upload a PDF or DOCX resume and iteratively optimize it through natural language. Built with **LangGraph**, **FastAPI**, **Firebase Firestore**, **ChromaDB**, **Tavily**, and **React**.

---

## Features

- **PDF & DOCX Resume Parsing:** Extracts raw text via `PyMuPDF` / `python-docx` and converts it into a strict, structured Pydantic JSON schema (`ResumeData`).
- **Multi-Agent LangGraph Orchestration:** Intelligently routes single-turn and multi-step requests across 3 specialized agents (plus a clarification handler).
- **Transparent Agent Reasoning:** Displays an **Agent Execution Trace** for every turn, along with **JD Match Scores (0–100)** and **Skill Gaps** badges.
- **Version Control & Undo/Redo:** Every resume mutation is saved as an immutable snapshot (`v1`, `v2`, ...) in Firebase Firestore, allowing instant rollback, redo, and version switching.
- **Live Resume Canvas & PDF Export:** Split-screen studio interface with real-time resume rendering and one-click PDF export.

---

## Agent Architecture

The orchestration layer (`backend/graph/langgraph_flow.py`) uses a **LangGraph `StateGraph`** with a supervisor router and a `pending_agents` execution queue. This allows a single user prompt (e.g., _"Optimize my resume for Stripe and match it to this JD"_) to seamlessly chain multiple agents in sequence while accumulating an append-only `agent_trace`.

```text
                       ┌──────────────────────┐
                       │     User Message     │
                       └──────────┬───────────┘
                                  ▼
                       ┌──────────────────────┐
                       │  Conversation Router │  (Classifies intent, extracts
                       │    (router_node)     │   company/JD/section, builds queue)
                       └──────────┬───────────┘
                                  │
            ┌─────────────────────┼─────────────────────┬──────────────────┐
            ▼                     ▼                     ▼                  ▼
┌─────────────────────┐ ┌───────────────────┐ ┌──────────────────┐ ┌──────────────┐
│  Company Research   │ │    JD Matcher     │ │ Section Enhancer │ │   Clarify    │
│ (Tavily + ChromaDB) │ │ (RAG + Score/Gaps)│ │  (XYZ Metrics)   │ │    Node      │
└──────────┬──────────┘ └─────────┬─────────┘ └────────┬─────────┘ └──────┬───────┘
           │                      │                    │                  │
           └──────────────────────┴────────────────────┘                  │
                                  │                                       │
                     (Loop if pending_agents not empty)                   │
                                  ▼                                       ▼
                     ┌─────────────────────────┐                 ┌────────────────┐
                     │ Save Version (Firestore)│                 │  Return Reply  │
                     │ & Re-index (ChromaDB)   │                 └────────────────┘
                     └─────────────────────────┘
```
