"""
DevPulse Agent OS — Smart AI Matching Fallback Service (ai_matcher.py)

Triggered when a GitHub event arrives with NO Jira key in the commit message.
Queries active Jira tickets from our jira_events table, packages them into
a prompt, and calls our configured LLM (Ollama → Groq fallback) to find the
best semantic match.

If a match is found, writes a new LinkedActivity row with match_type='AI_SEMANTIC'.

Usage (called from webhooks.py background task):
    await run_ai_match_for_github_event(event_id=42)
"""

import logging
import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import select, desc

from app.config.database import SessionLocal
from app.models.events import GitHubEvent, JiraEvent, LinkedActivity
from app.services.llm_service import chat_complete

logger = logging.getLogger(__name__)

_JIRA_KEY_RE = re.compile(r"\b([A-Z][A-Z0-9_]+-\d+)\b")


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _extract_event_description(event: GitHubEvent) -> str:
    """
    Build a concise, human-readable description of the GitHub event
    to serve as context for the LLM prompt.
    """
    payload = event.payload or {}
    parts: List[str] = []

    if event.event_type == "push":
        branch = payload.get("ref", "").replace("refs/heads/", "")
        if branch:
            parts.append(f"Branch: {branch}")
        commits = payload.get("commits", [])
        for c in commits[:4]:
            msg = (c.get("message") or "").split("\n")[0].strip()
            if msg:
                parts.append(f"Commit: {msg}")
            added = c.get("added", [])
            modified = c.get("modified", [])
            files = (added + modified)[:3]
            if files:
                parts.append(f"Files: {', '.join(files)}")

    elif event.event_type == "pull_request":
        pr = payload.get("pull_request", {})
        title = (pr.get("title") or "").strip()
        body = (pr.get("body") or "").strip()[:300]
        branch = pr.get("head", {}).get("ref", "")
        if title:
            parts.append(f"PR Title: {title}")
        if branch:
            parts.append(f"Branch: {branch}")
        if body:
            parts.append(f"Description: {body}")

    return " | ".join(parts) if parts else f"{event.event_type} event (no description)"


def _build_jira_ticket_list_from_db(db: Session, limit: int = 30) -> List[Dict[str, Any]]:
    """
    Query active Jira tickets from our local jira_events table.
    Returns a de-duplicated list of recent ticket keys + summaries.
    """
    rows = (
        db.execute(
            select(JiraEvent)
            .order_by(desc(JiraEvent.created_at))
            .limit(limit * 2)  # over-fetch to de-dup
        )
        .scalars()
        .all()
    )

    seen_keys: set = set()
    tickets: List[Dict[str, Any]] = []

    for row in rows:
        key = row.ticket_id
        if not key or key == "UNKNOWN" or key in seen_keys:
            continue
        seen_keys.add(key)

        payload = row.payload or {}
        fields = payload.get("issue", {}).get("fields", {}) or {}
        summary = fields.get("summary", "")
        description = (fields.get("description") or "")[:200]
        status = fields.get("status", {}).get("name", "") if isinstance(fields.get("status"), dict) else ""

        tickets.append({
            "key": key,
            "summary": summary,
            "description": description,
            "status": status,
        })

        if len(tickets) >= limit:
            break

    return tickets


def _format_tickets_for_prompt(tickets: List[Dict[str, Any]]) -> str:
    lines: List[str] = []
    for t in tickets:
        line = f"- {t['key']}: {t['summary']}"
        if t.get("status"):
            line += f" [Status: {t['status']}]"
        if t.get("description"):
            line += f" — {t['description'][:100]}"
        lines.append(line)
    return "\n".join(lines) if lines else "No active tickets available."


async def _ask_llm_for_best_ticket_match(
    event_description: str,
    tickets_context: str,
) -> Optional[str]:
    """
    Ask the LLM which open Jira ticket best matches the GitHub event.
    Returns raw ticket key string (e.g. 'SCRUM-4') or None.
    """
    prompt = (
        "You are a developer intelligence system that links GitHub commits to Jira tickets.\n"
        "A GitHub event arrived WITHOUT a Jira ticket key in its commit message or PR title.\n"
        "Your job is to find which open Jira ticket this GitHub activity is most related to.\n\n"
        f"Open Jira Tickets:\n{tickets_context}\n\n"
        f"GitHub Activity Details:\n{event_description}\n\n"
        "Rules:\n"
        "- Reply with ONLY the raw ticket key string (example: SCRUM-4) if you are confident of a match.\n"
        "- Reply with ONLY the word 'NONE' if no ticket is a logical match or you are unsure.\n"
        "- No explanation. No punctuation. No other words.\n\n"
        "Answer:"
    )

    response = await chat_complete(prompt, max_tokens=15, temperature=0.0)
    if not response:
        return None

    logger.debug("AI matcher LLM response: %r", response)

    # Try extracting a Jira key from the response
    match = _JIRA_KEY_RE.search(response.upper())
    if match:
        return match.group(1)

    if "none" in response.lower():
        return None

    # Last resort: strip non-Jira chars and re-try
    bare = re.sub(r"[^A-Z0-9-]", "", response.upper())
    if _JIRA_KEY_RE.fullmatch(bare):
        return bare

    return None


# ---------------------------------------------------------------------------
# Public API: match a single GitHub event
# ---------------------------------------------------------------------------

async def run_ai_match_for_github_event(event_id: int) -> Optional[str]:
    """
    Entry point: open a fresh DB session, run AI matching for a single
    GitHub event that had no Jira key, and write LinkedActivity on success.

    Returns the matched ticket key, or None.
    """
    db: Session = SessionLocal()
    try:
        # Load the event
        event = db.get(GitHubEvent, event_id)
        if not event:
            logger.warning("AI matcher: GitHub event %s not found", event_id)
            return None

        # Skip if already linked
        existing = (
            db.query(LinkedActivity)
            .filter(LinkedActivity.github_event_id == event_id)
            .first()
        )
        if existing:
            logger.debug("AI matcher: event %s already linked (%s), skipping", event_id, existing.jira_ticket_id)
            return existing.jira_ticket_id

        # Build context
        event_description = _extract_event_description(event)
        if not event_description:
            logger.debug("AI matcher: event %s has no extractable description, skipping", event_id)
            return None

        # Fetch active tickets from our DB
        tickets = _build_jira_ticket_list_from_db(db)
        if not tickets:
            logger.info("AI matcher: no Jira tickets in DB, cannot match event %s", event_id)
            return None

        tickets_context = _format_tickets_for_prompt(tickets)

        # Ask LLM
        matched_key = await _ask_llm_for_best_ticket_match(event_description, tickets_context)

        if not matched_key:
            logger.info("AI matcher: no confident match for event %s", event_id)
            return None

        # Verify the key actually exists in our ticket list
        known_keys = {t["key"] for t in tickets}
        if matched_key not in known_keys:
            logger.warning(
                "AI matcher: LLM returned unknown key %r for event %s — discarding",
                matched_key, event_id
            )
            return None

        # Write LinkedActivity with match_type='AI_SEMANTIC'
        linked = LinkedActivity(
            github_event_id=event_id,
            jira_ticket_id=matched_key,
            description=f"AI semantic match: {event_description[:200]}",
            match_type="AI_SEMANTIC",
        )
        db.add(linked)

        # Update the GitHubEvent with the resolved ticket ID
        event.extracted_ticket_id = matched_key

        db.commit()
        db.refresh(linked)

        logger.info(
            "AI matcher: event %s semantically linked to %s (LinkedActivity id=%s)",
            event_id,
            matched_key,
            linked.id,
        )
        return matched_key

    except Exception as exc:
        logger.error("AI matcher failed for event %s: %s", event_id, exc)
        try:
            db.rollback()
        except Exception:
            pass
        return None
    finally:
        db.close()
