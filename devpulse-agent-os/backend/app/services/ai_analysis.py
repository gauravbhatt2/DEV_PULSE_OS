"""
DevPulse Agent OS — Plain-English Code Risk Analysis Service (ai_analysis.py)

Accepts raw Git diff / patch data from incoming GitHub push/PR webhooks,
calls our configured LLM (Ollama qwen2.5:3b → Groq fallback),
and returns a structured JSON risk assessment.

The result is stored in the `payload` JSONB column of the `github_events` table
under the key `ai_risk_analysis` so the UnifiedTimeline frontend component
can render it inline in the context viewer.

Usage:
    from app.services.ai_analysis import analyze_code_patch

    result = await analyze_code_patch(
        diff_text="...",
        commit_message="fix: resolve auth bug",
        repo_name="org/my-repo",
        event_type="push",
    )
    # Returns RiskAssessment dict or None on failure
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional

from app.services.llm_service import chat_complete

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Output Schema (enforced by our prompt)
# ---------------------------------------------------------------------------

RISK_ASSESSMENT_SCHEMA = {
    "change_summary": "str — plain English description for a non-technical manager",
    "technical_breakdown": "str — specific code lines/logic rewritten",
    "risk_level": "low | medium | high",
    "risk_justification": "str — why this risk level was chosen",
    "impact_scope": ["array of affected folders/modules"],
}


# ---------------------------------------------------------------------------
# Prompt Construction
# ---------------------------------------------------------------------------

def _build_risk_prompt(
    diff_text: str,
    commit_message: str,
    repo_name: str,
    event_type: str,
    changed_files: Optional[List[str]] = None,
) -> str:
    # Truncate diff to keep prompt within token limits (2000 chars of diff)
    truncated_diff = diff_text[:2000] if diff_text else "(no diff available)"
    files_line = ""
    if changed_files:
        files_line = f"Changed Files: {', '.join(changed_files[:10])}\n"

    return f"""You are a senior software engineering risk analyst reviewing a code change for a business stakeholder.

Repository: {repo_name}
Event Type: {event_type}
Commit Message: {commit_message}
{files_line}
Code Diff (first 2000 chars):
{truncated_diff}

Analyze this code change and return ONLY valid JSON with NO markdown, NO backticks, NO explanation text:
{{
  "change_summary": "A clear 1-2 sentence description of what changed written for a non-technical manager. Mention the business impact, not code internals.",
  "technical_breakdown": "A concise technical description of the specific code changes made — mention functions, classes, or logic that was added/modified/removed.",
  "risk_level": "low",
  "risk_justification": "Explain in one sentence why this risk level was chosen based on the nature and scope of the change.",
  "impact_scope": ["list", "of", "top-level", "folder", "or", "module", "names", "affected"]
}}

Rules:
- risk_level MUST be exactly one of: low, medium, high
- impact_scope MUST be a JSON array of strings
- Return ONLY the JSON object. No intro text. No markdown. No code fences.
"""


# ---------------------------------------------------------------------------
# JSON extraction (robust — handles LLM wrapping output in markdown fences)
# ---------------------------------------------------------------------------

def _extract_json_from_llm(text: str) -> Optional[Dict[str, Any]]:
    if not text:
        return None

    # Strip markdown fences
    text = re.sub(r"```(?:json)?\s*", "", text).strip()
    text = text.rstrip("`").strip()

    # Try direct parse
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Find the outermost JSON object by brace matching
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    for i, ch in enumerate(text[start:], start):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(text[start: i + 1])
                except json.JSONDecodeError:
                    return None
    return None


def _validate_and_normalize(parsed: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize and sanitize the parsed JSON to match our expected schema."""
    # Normalize risk_level
    risk = str(parsed.get("risk_level", "medium")).lower().strip()
    if risk not in ("low", "medium", "high"):
        # Try to infer from justification text
        justification = str(parsed.get("risk_justification", "")).lower()
        if any(w in justification for w in ("critical", "severe", "breaking", "security", "high")):
            risk = "high"
        elif any(w in justification for w in ("medium", "moderate", "notable")):
            risk = "medium"
        else:
            risk = "low"
    parsed["risk_level"] = risk

    # Ensure impact_scope is a list of strings
    scope = parsed.get("impact_scope", [])
    if isinstance(scope, str):
        # Sometimes LLM returns a comma-separated string
        parsed["impact_scope"] = [s.strip() for s in scope.split(",") if s.strip()]
    elif not isinstance(scope, list):
        parsed["impact_scope"] = []

    # Ensure required string fields exist
    for field in ("change_summary", "technical_breakdown", "risk_justification"):
        if not isinstance(parsed.get(field), str) or not parsed[field].strip():
            parsed[field] = "(not available)"

    return parsed


# ---------------------------------------------------------------------------
# Keyword-based fallback (when LLM is unavailable)
# ---------------------------------------------------------------------------

def _keyword_risk_fallback(
    commit_message: str,
    diff_text: str,
    changed_files: Optional[List[str]],
    reason: str,
) -> Dict[str, Any]:
    msg_lower = (commit_message or "").lower()
    diff_lower = (diff_text or "").lower()
    files = changed_files or []

    # Determine risk from keyword signals
    is_security = any(w in msg_lower for w in ("auth", "token", "password", "secret", "encrypt", "security"))
    is_breaking = any(w in msg_lower + diff_lower for w in ("breaking", "migration", "drop table", "delete from"))
    is_fix = any(w in msg_lower for w in ("fix", "bug", "hotfix", "patch", "crash", "error"))
    is_feat = any(w in msg_lower for w in ("add", "feature", "implement", "new", "create"))
    is_docs = any(w in msg_lower for w in ("doc", "readme", "comment", "changelog"))
    is_test = any(w in msg_lower for w in ("test", "spec", "coverage"))

    if is_security or is_breaking:
        risk = "high"
        justification = "Security-related or destructive changes carry high risk of production impact."
    elif is_fix or is_feat:
        risk = "medium"
        justification = "Bug fixes and new features require testing to validate correctness."
    else:
        risk = "low"
        justification = "Low-impact change such as documentation, tests, or minor refactoring."

    # Derive impact scope from file paths
    scope = list({f.split("/")[0] for f in files if "/" in f} |
                 {f.rsplit(".", 1)[0] for f in files if "." in f and "/" not in f})
    scope = [s for s in scope if s][:5]

    # Summarise change type
    types = []
    if any(".py" in f for f in files): types.append("Python backend")
    if any(".ts" in f or ".tsx" in f for f in files): types.append("TypeScript frontend")
    if any("test" in f.lower() or "spec" in f.lower() for f in files): types.append("tests")
    if any(".md" in f or "doc" in f.lower() for f in files): types.append("documentation")

    summary = commit_message[:120] if commit_message else "Code change committed."
    technical = f"Modified {len(files)} file(s): {', '.join(files[:4])}. Types: {', '.join(types) or 'mixed'}."

    return {
        "change_summary": summary,
        "technical_breakdown": technical,
        "risk_level": risk,
        "risk_justification": f"{justification} (AI unavailable: {reason})",
        "impact_scope": scope or ["unknown"],
        "_fallback": True,
    }


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def analyze_code_patch(
    diff_text: str,
    commit_message: str,
    repo_name: str,
    event_type: str = "push",
    changed_files: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Analyze a code patch and return a structured risk assessment.

    Args:
        diff_text:       Raw Git diff / patch string
        commit_message:  Commit message or PR title
        repo_name:       Full repo name (e.g. "org/my-repo")
        event_type:      "push" or "pull_request"
        changed_files:   List of changed file paths

    Returns:
        Dict matching the RiskAssessment schema, or a fallback dict on LLM failure.
        Never raises — always returns something.
    """
    if not diff_text and not commit_message:
        return _keyword_risk_fallback("", "", changed_files, "no diff or message provided")

    prompt = _build_risk_prompt(
        diff_text=diff_text,
        commit_message=commit_message,
        repo_name=repo_name,
        event_type=event_type,
        changed_files=changed_files,
    )

    logger.info(
        "Code risk analysis: repo=%s event=%s files=%d diff_chars=%d",
        repo_name, event_type, len(changed_files or []), len(diff_text or ""),
    )

    try:
        raw_response = await chat_complete(prompt, max_tokens=600, temperature=0.2)
    except Exception as exc:
        logger.warning("Code risk LLM call raised exception: %s — using fallback", exc)
        return _keyword_risk_fallback(commit_message, diff_text, changed_files, str(exc))

    if not raw_response:
        logger.warning("Code risk LLM returned empty response — using fallback")
        return _keyword_risk_fallback(commit_message, diff_text, changed_files, "empty LLM response")

    parsed = _extract_json_from_llm(raw_response)
    if not parsed:
        logger.warning(
            "Code risk: could not parse JSON from LLM response (%.150s) — using fallback",
            raw_response,
        )
        return _keyword_risk_fallback(commit_message, diff_text, changed_files, "non-JSON LLM response")

    result = _validate_and_normalize(parsed)
    logger.info(
        "Code risk analysis complete: repo=%s risk=%s",
        repo_name, result["risk_level"],
    )
    return result


async def analyze_and_store_patch(
    db_session: Any,
    github_event_id: int,
    diff_text: str,
    commit_message: str,
    repo_name: str,
    event_type: str = "push",
    changed_files: Optional[List[str]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Run analysis and immediately patch the `payload` JSONB on the matching
    GitHubEvent row so it's available to the timeline endpoint.

    Args:
        db_session:       Active SQLAlchemy Session (sync)
        github_event_id:  PK of the GitHubEvent row to update
        (rest same as analyze_code_patch)

    Returns:
        The risk assessment dict, or None if the event row wasn't found.
    """
    from app.models.events import GitHubEvent

    result = await analyze_code_patch(
        diff_text=diff_text,
        commit_message=commit_message,
        repo_name=repo_name,
        event_type=event_type,
        changed_files=changed_files,
    )

    try:
        event = db_session.get(GitHubEvent, github_event_id)
        if not event:
            logger.warning("analyze_and_store_patch: event %s not found", github_event_id)
            return result

        # Merge risk analysis into the existing JSONB payload
        updated_payload = dict(event.payload or {})
        updated_payload["ai_risk_analysis"] = result
        event.payload = updated_payload

        db_session.commit()
        logger.info(
            "Stored ai_risk_analysis for github_event_id=%s (risk=%s)",
            github_event_id, result.get("risk_level"),
        )
    except Exception as exc:
        logger.error("Failed to store ai_risk_analysis for event %s: %s", github_event_id, exc)
        try:
            db_session.rollback()
        except Exception:
            pass

    return result
