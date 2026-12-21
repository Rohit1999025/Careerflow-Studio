import chromadb

client = chromadb.PersistentClient(path="./chroma_db")

def index_resume(session_id: str, resume_dict: dict):
    col = client.get_or_create_collection(name=f"session_{session_id}")
    docs, ids = [], []
    if resume_dict.get("summary"):
        docs.append(f"Summary: {resume_dict['summary']}")
        ids.append("summary")
    if resume_dict.get("skills"):
        docs.append(f"Skills: {', '.join(resume_dict['skills'])}")
        ids.append("skills")
    for i, exp in enumerate(resume_dict.get("experience", [])):
        docs.append(f"Experience at {exp['company']} ({exp['role']}): " + " ".join(exp.get("bullets", [])))
        ids.append(f"exp_{i}")
    if docs:
        col.upsert(documents=docs, ids=ids)

def store_research(session_id: str, key: str, text: str):
    col = client.get_or_create_collection(name=f"session_{session_id}")
    col.upsert(documents=[text], ids=[f"research_{key.lower().replace(' ', '_')}"])

def query_context(session_id: str, query: str, n_results: int = 3) -> str:
    col = client.get_or_create_collection(name=f"session_{session_id}")
    if col.count() == 0:
        return ""
    res = col.query(query_texts=[query], n_results=min(n_results, col.count()))
    return "\n".join(res["documents"][0]) if res["documents"] else ""