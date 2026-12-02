import os
import json
from typing import List, Dict, Any
from app.config import settings


def _gemini_available() -> bool:
    return bool(settings.GEMINI_API_KEY)


def generate_investigation_summary(
    case_id: int,
    verified_findings: List[str],
    references: List[Dict[str, Any]],
) -> dict:
    """Generate an AI-assisted investigation summary using Google Gemini.

    IMPORTANT (forensic principle): AI conclusions are clearly separated from
    verified forensic findings. This summary is an investigative aid only and is
    NOT admissible as verified forensic evidence.
    """
    if not _gemini_available():
        return {
            "case_id": case_id,
            "summary": (
                "AI investigation summary unavailable: GEMINI_API_KEY is not configured "
                "on the server. Configure it in backend/.env to enable AI-assisted summaries."
            ),
            "ai_generated": False,
            "verified_findings": verified_findings,
            "references": references,
        }

    try:
        import google.generativeai as genai
        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(settings.GEMINI_MODEL)

        prompt = f"""
You are a digital forensics assistant. Generate a concise, professional investigation summary
for Case ID {case_id}.

VERIFIED FORENSIC FINDINGS (do not contradict these; treat as ground truth):
{chr(10).join("- " + f for f in verified_findings) if verified_findings else "- None recorded yet"}

EVIDENCE REFERENCES:
{json.dumps(references, indent=2) if references else "None"}

Instructions:
- Write a clear narrative summary of the investigation.
- Clearly distinguish AI-assisted inferences from verified forensic findings.
- Do not fabricate timestamps, hashes, or evidence.
- Reference evidence by ID where available.
- Keep it objective and suitable for an investigator's case notes.
"""

        response = model.generate_content(prompt)
        summary = response.text or "No summary generated."

        return {
            "case_id": case_id,
            "summary": summary,
            "ai_generated": True,
            "verified_findings": verified_findings,
            "references": references,
        }
    except Exception as e:
        return {
            "case_id": case_id,
            "summary": f"AI summary generation failed: {str(e)}",
            "ai_generated": False,
            "verified_findings": verified_findings,
            "references": references,
        }
