from typing import List, Optional, Literal
from pydantic import BaseModel, Field

class ExperienceItem(BaseModel):
    company: str
    role: str
    duration: str
    bullets: List[str]

class EducationItem(BaseModel):
    institution: str
    degree: str
    year: str

class ResumeData(BaseModel):
    name: str = ""
    email: str = ""
    phone: str = ""
    summary: str = ""
    skills: List[str] = Field(default_factory=list)
    experience: List[ExperienceItem] = Field(default_factory=list)
    education: List[EducationItem] = Field(default_factory=list)

class RouterDecision(BaseModel):
    agents_to_run: List[Literal["company_research", "jd_matcher", "section_enhancer", "clarify"]] = Field(
        description="Ordered list of agents to run. Use multiple for complex requests (e.g., ['company_research', 'jd_matcher']). Use ['clarify'] if the user's request is ambiguous."
    )
    target_company: Optional[str] = Field(default=None, description="Company name if mentioned")
    job_description: Optional[str] = Field(default=None, description="JD text if pasted by user")
    target_section: Optional[str] = Field(default=None, description="Specific section to enhance (e.g., skills, experience, summary)")
    reasoning: str = Field(description="Brief explanation of why these agents were chosen")

class AgentUpdateOutput(BaseModel):
    updated_resume: ResumeData
    assistant_reply: str = Field(description="Clear explanation of what was changed and why")
    match_score: Optional[int] = Field(default=None, description="0-100 score if JD matching was performed")
    skill_gaps: List[str] = Field(default_factory=list, description="Missing skills if JD matching was performed")