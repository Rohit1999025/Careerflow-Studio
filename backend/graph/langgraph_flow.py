import os
import json
import operator
from typing import Annotated, TypedDict, List, Optional
from langgraph.graph import StateGraph, START, END
from tavily import TavilyClient
from models.llm import get_llm
from schemas import ResumeData, RouterDecision, AgentUpdateOutput
from services.vector_service import store_research, query_context

tavily = TavilyClient(api_key=os.getenv("TAVILY_API_KEY"))

class GraphState(TypedDict):
    session_id: str
    user_message: str
    chat_history: List[dict]
    resume: dict
    pending_agents: List[str]
    target_company: Optional[str]
    job_description: Optional[str]
    target_section: Optional[str]
    company_insights: str
    assistant_reply: str
    match_score: Optional[int]
    skill_gaps: List[str]
    resume_modified: bool
    agent_trace: Annotated[List[str], operator.add]

def _format_history(state: GraphState) -> str:
    return "\n".join([f"{m['role']}: {m['content']}" for m in state["chat_history"][-6:]])

def _append_reply(existing: str, new_reply: str) -> str:
    return f"{existing}\n\n{new_reply}".strip() if existing else new_reply

# --- NODE 1: CONVERSATION ROUTER ---
def router_node(state: GraphState) -> dict:
    llm = get_llm(0.0).with_structured_output(RouterDecision)
    prompt = f"""You are an AI Resume Optimization Router.
Analyze the user's request and decide which specialized agents to run in order:
- company_research: User mentions a specific company (e.g., Google, Stripe) to tailor their resume for.
- jd_matcher: User provides a job description or asks to match/score against a role's requirements.
- section_enhancer: User asks to improve, quantify, or rewrite a specific section (skills, experience, summary).
- clarify: Request is too vague to act on.

Recent History:
{_format_history(state)}

User Message: {state['user_message']}"""
    decision = llm.invoke(prompt)
    return {
        "pending_agents": decision.agents_to_run,
        "target_company": decision.target_company,
        "job_description": decision.job_description,
        "target_section": decision.target_section,
        "agent_trace": [f"Router -> {decision.agents_to_run} ({decision.reasoning})"]
    }

# --- NODE 2: COMPANY RESEARCH & OPTIMIZATION AGENT ---
def company_research_node(state: GraphState) -> dict:
    company = state.get("target_company") or "target company"
    search_res = tavily.search(
        query=f"{company} engineering culture core values hiring criteria resume tips",
        max_results=3
    )
    insights = "\n".join([r["content"] for r in search_res.get("results", [])])
    store_research(state["session_id"], company, insights)

    llm = get_llm(0.2).with_structured_output(AgentUpdateOutput)
    prompt = f"""You are the Company Research & Optimization Agent.
Company: {company}
Research Insights:
{insights}

Recent Conversation:
{_format_history(state)}

Current Resume JSON:
{json.dumps(state['resume'])}

User Request: {state['user_message']}
Tailor the resume's summary and experience bullets to align with {company}'s culture, values, and hiring patterns without fabricating experience."""
    out = llm.invoke(prompt)
    remaining = state["pending_agents"][1:]
    return {
        "resume": out.updated_resume.model_dump(),
        "company_insights": insights,
        "assistant_reply": _append_reply(state.get("assistant_reply", ""), out.assistant_reply),
        "resume_modified": True,
        "pending_agents": remaining,
        "agent_trace": [f"Company Research Agent: Researched {company} via Tavily & aligned resume."]
    }

# --- NODE 3: JOB DESCRIPTION MATCHING AGENT ---
def jd_matcher_node(state: GraphState) -> dict:
    rag_context = query_context(state["session_id"], state["user_message"])
    llm = get_llm(0.2).with_structured_output(AgentUpdateOutput)
    prompt = f"""You are the Job Description Matching Agent.
User Message / Job Description:
{state.get('job_description') or state['user_message']}

Recent Conversation:
{_format_history(state)}

Retrieved Context (Resume/Research):
{rag_context}

Current Resume JSON:
{json.dumps(state['resume'])}

1. Calculate an honest match_score (0-100).
2. Identify key skill_gaps.
3. Restructure and tailor the resume to highlight the most relevant experience and keywords."""
    out = llm.invoke(prompt)
    remaining = state["pending_agents"][1:]
    return {
        "resume": out.updated_resume.model_dump(),
        "assistant_reply": _append_reply(state.get("assistant_reply", ""), out.assistant_reply),
        "match_score": out.match_score,
        "skill_gaps": out.skill_gaps,
        "resume_modified": True,
        "pending_agents": remaining,
        "agent_trace": [f"JD Matcher Agent: Match Score {out.match_score}/100, found {len(out.skill_gaps)} skill gaps."]
    }

# --- NODE 4: SECTION ENHANCEMENT AGENT ---
def section_enhancer_node(state: GraphState) -> dict:
    llm = get_llm(0.2).with_structured_output(AgentUpdateOutput)
    prompt = f"""You are the Section Enhancement Agent.
Target Section: {state.get('target_section') or 'Relevant sections'}
User Request: {state['user_message']}

Recent Conversation:
{_format_history(state)}

Current Resume JSON:
{json.dumps(state['resume'])}

Enhance the requested section using strong action verbs, quantification (XYZ formula), and impact statements while keeping document-wide consistency."""
    out = llm.invoke(prompt)
    remaining = state["pending_agents"][1:]
    return {
        "resume": out.updated_resume.model_dump(),
        "assistant_reply": _append_reply(state.get("assistant_reply", ""), out.assistant_reply),
        "resume_modified": True,
        "pending_agents": remaining,
        "agent_trace": [f"Section Enhancer Agent: Upgraded '{state.get('target_section') or 'resume'}' with impact metrics."]
    }

# --- NODE 5: CLARIFICATION NODE ---
def clarify_node(state: GraphState) -> dict:
    llm = get_llm(0.3)
    msg = llm.invoke(f"Ask a brief, helpful clarifying question to the user about their resume request: {state['user_message']}").content
    return {
        "assistant_reply": msg,
        "pending_agents": [],
        "agent_trace": ["Clarification Agent: Requested more details from user."]
    }

# --- CONDITIONAL DISPATCHER ---
def dispatch_next(state: GraphState) -> str:
    if not state.get("pending_agents"):
        return END
    return state["pending_agents"][0]

# --- BUILD & COMPILE GRAPH ---
builder = StateGraph(GraphState)
builder.add_node("router", router_node)
builder.add_node("company_research", company_research_node)
builder.add_node("jd_matcher", jd_matcher_node)
builder.add_node("section_enhancer", section_enhancer_node)
builder.add_node("clarify", clarify_node)

builder.add_edge(START, "router")
for node_name in ["router", "company_research", "jd_matcher", "section_enhancer"]:
    builder.add_conditional_edges(
        node_name,
        dispatch_next,
        {
            "company_research": "company_research",
            "jd_matcher": "jd_matcher",
            "section_enhancer": "section_enhancer",
            "clarify": "clarify",
            END: END,
        }
    )
builder.add_edge("clarify", END)

resume_graph = builder.compile()