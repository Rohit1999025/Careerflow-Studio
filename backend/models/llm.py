import os
from pathlib import Path
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI

# Explicitly load backend/.env regardless of working directory
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)

def get_llm(temperature: float = 0.2):
    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        return ChatOpenAI(
            model="openai/gpt-oss-120b",
            api_key=groq_key,
            base_url="https://api.groq.com/openai/v1",
            temperature=temperature,
        )

    deepseek_key = os.getenv("DEEPSEEK_API_KEY")
    if deepseek_key:
        return ChatOpenAI(
            model="deepseek-chat",
            api_key=deepseek_key,
            base_url="https://api.deepseek.com",
            temperature=temperature,
        )

    raise ValueError(
        "No LLM API key found. Set GROQ_API_KEY or DEEPSEEK_API_KEY in backend/.env"
    )