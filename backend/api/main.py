import io
import uuid
import fitz  # pymupdf
from docx import Document
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from schemas import ResumeData
from models.llm import get_llm
from services.firebase_service import (
    create_session,
    get_session,
    save_message,
    get_messages,
    save_new_version,
    get_versions,
    restore_version,
)
from services.vector_service import index_resume
from graph.langgraph_flow import resume_graph

app = FastAPI(title="Careerflow Conversational Resume Optimizer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    session_id: str
    message: str


def extract_text_from_file(filename: str, content: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        doc = fitz.open(stream=content, filetype="pdf")
        return "\n".join(page.get_text() for page in doc).strip()
    elif lower.endswith(".docx"):
        doc = Document(io.BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip()).strip()
    else:
        raise HTTPException(status_code=400, detail="Only .pdf and .docx files are supported.")


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/upload")
async def upload_resume(file: UploadFile = File(...)):
    content = await file.read()
    raw_text = extract_text_from_file(file.filename, content)

    if not raw_text:
        raise HTTPException(status_code=400, detail="Could not extract text from the uploaded file.")

    # Parse raw text into strict ResumeData JSON
    llm = get_llm(0.0).with_structured_output(ResumeData)
    parsed_resume: ResumeData = llm.invoke(
        f"Extract the following resume into structured JSON. Preserve all details accurately:\n\n{raw_text}"
    )
    resume_dict = parsed_resume.model_dump()

    session_id = str(uuid.uuid4())[:8]
    create_session(session_id, resume_dict)
    index_resume(session_id, resume_dict)

    welcome_msg = (
        f"I've parsed your resume for **{resume_dict.get('name') or 'you'}** (Version 1 saved). "
        "Try asking me to optimize it for a company (e.g., *'Optimize my resume for Google'*), "
        "match it against a job description, or enhance a specific section."
    )
    save_message(session_id, "assistant", welcome_msg, trace=["Parsed resume & indexed into Vector DB"])

    return {
        "session_id": session_id,
        "version": 1,
        "resume": resume_dict,
        "message": welcome_msg,
    }


@app.post("/api/chat")
async def chat_with_resume(req: ChatRequest):
    session = get_session(req.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    history = get_messages(req.session_id)
    save_message(req.session_id, "user", req.message)

    initial_state = {
        "session_id": req.session_id,
        "user_message": req.message,
        "chat_history": history,
        "resume": session["latest_resume"],
        "pending_agents": [],
        "target_company": None,
        "job_description": None,
        "target_section": None,
        "company_insights": "",
        "assistant_reply": "",
        "match_score": None,
        "skill_gaps": [],
        "resume_modified": False,
        "agent_trace": [],
    }

    result = resume_graph.invoke(initial_state)

    current_version = session.get("current_version", 1)
    updated_resume = result["resume"]

    if result.get("resume_modified"):
        summary = result["agent_trace"][-1] if result.get("agent_trace") else "Updated resume"
        current_version = save_new_version(req.session_id, updated_resume, summary)
        index_resume(req.session_id, updated_resume)

    meta = {}
    if result.get("match_score") is not None:
        meta["match_score"] = result["match_score"]
    if result.get("skill_gaps"):
        meta["skill_gaps"] = result["skill_gaps"]

    save_message(
        req.session_id,
        "assistant",
        result["assistant_reply"],
        trace=result.get("agent_trace", []),
        meta=meta,
    )

    return {
        "session_id": req.session_id,
        "reply": result["assistant_reply"],
        "resume": updated_resume,
        "version": current_version,
        "trace": result.get("agent_trace", []),
        "meta": meta,
    }


@app.get("/api/session/{session_id}")
def fetch_session(session_id: str):
    session = get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return {
        "session_id": session_id,
        "current_version": session.get("current_version", 1),
        "resume": session.get("latest_resume"),
        "messages": get_messages(session_id),
        "versions": get_versions(session_id),
    }


@app.post("/api/session/{session_id}/restore/{version_num}")
def restore_resume_version(session_id: str, version_num: int):
    restored = restore_version(session_id, version_num)
    if not restored:
        raise HTTPException(status_code=404, detail="Version not found.")
    index_resume(session_id, restored)
    return {
        "session_id": session_id,
        "current_version": version_num,
        "resume": restored,
    }