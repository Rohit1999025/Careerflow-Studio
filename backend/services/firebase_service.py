import os
from datetime import datetime, timezone
import firebase_admin
from firebase_admin import credentials, firestore
from dotenv import load_dotenv

load_dotenv()

if not firebase_admin._apps:
    cred_path = os.getenv("FIREBASE_CREDENTIALS_PATH", "./firebase-service-account.json")
    cred = credentials.Certificate(cred_path)
    firebase_admin.initialize_app(cred)

db = firestore.client()

def create_session(session_id: str, resume_dict: dict):
    now = datetime.now(timezone.utc).isoformat()
    session_ref = db.collection("sessions").document(session_id)
    session_ref.set({
        "created_at": now,
        "current_version": 1,
        "latest_resume": resume_dict
    })
    session_ref.collection("versions").document("v1").set({
        "version": 1,
        "resume": resume_dict,
        "summary": "Initial uploaded resume",
        "timestamp": now
    })

def get_session(session_id: str) -> dict | None:
    doc = db.collection("sessions").document(session_id).get()
    return doc.to_dict() if doc.exists else None

def save_message(session_id: str, role: str, content: str, trace: list = None, meta: dict = None):
    db.collection("sessions").document(session_id).collection("messages").add({
        "role": role,
        "content": content,
        "trace": trace or [],
        "meta": meta or {},
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

def get_messages(session_id: str) -> list:
    docs = (
        db.collection("sessions").document(session_id)
        .collection("messages").order_by("timestamp").stream()
    )
    return [d.to_dict() for d in docs]

def save_new_version(session_id: str, resume_dict: dict, change_summary: str) -> int:
    session_ref = db.collection("sessions").document(session_id)
    session = session_ref.get().to_dict()
    next_v = session.get("current_version", 1) + 1
    now = datetime.now(timezone.utc).isoformat()

    session_ref.collection("versions").document(f"v{next_v}").set({
        "version": next_v,
        "resume": resume_dict,
        "summary": change_summary,
        "timestamp": now
    })
    session_ref.update({"current_version": next_v, "latest_resume": resume_dict})
    return next_v

def get_versions(session_id: str) -> list:
    docs = (
        db.collection("sessions").document(session_id)
        .collection("versions").order_by("version").stream()
    )
    return [d.to_dict() for d in docs]

def restore_version(session_id: str, version_num: int) -> dict | None:
    session_ref = db.collection("sessions").document(session_id)
    v_doc = session_ref.collection("versions").document(f"v{version_num}").get()
    if not v_doc.exists:
        return None
    resume_dict = v_doc.to_dict()["resume"]
    session_ref.update({"current_version": version_num, "latest_resume": resume_dict})
    return resume_dict