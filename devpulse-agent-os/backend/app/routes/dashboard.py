"""
DevPulse Agent OS — Unified Dashboard Timeline Route
Routes:
  GET /api/v1/dashboard/timeline  — Chronological feed of GitHub, Jira, and Slack events

Optional query param:
  ticket_id  — Filter events related to a specific Jira ticket key
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, union_all, literal, case, desc, func
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.config.settings import settings
from app.models.events import (
    GitHubEvent,
    JiraEvent,
    LinkedActivity,
    SlackThread,
    JenkinsBuild,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/dashboard", tags=["Dashboard Timeline"])


def _format_iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def _risk_badge_color(risk: str) -> str:
    r = (risk or "").lower()
    if r == "high":
        return "red"
    elif r == "medium":
        return "amber"
    return "green"


# ---------------------------------------------------------------------------
# GET /api/v1/dashboard/timeline
# ---------------------------------------------------------------------------
@router.get(
    "/timeline",
    summary="Unified Chronological Event Timeline",
    description=(
        "Returns a merged, time-sorted array of GitHub pushes/PRs, Jira status changes, "
        "and Slack thread summaries. Optionally filtered by a single Jira ticket key."
    ),
)
def get_unified_timeline(
    ticket_id: Optional[str] = Query(
        default=None,
        description="Filter events by Jira ticket key (e.g. 'SCRUM-4').",
    ),
    limit: int = Query(default=50, ge=1, le=200, description="Max events to return."),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Efficient SQL approach: query each source table separately, then merge and sort
    in Python (avoids complex UNION ALL type coercion with JSONB).
    """
    timeline: List[Dict[str, Any]] = []

    try:
        # ── 1. GitHub Events ────────────────────────────────────────────────────
        gh_query = select(GitHubEvent).order_by(GitHubEvent.created_at.desc()).limit(limit * 2)

        if ticket_id:
            # Either directly extracted OR linked via linked_activity
            linked_gh_ids = (
                select(LinkedActivity.github_event_id)
                .where(LinkedActivity.jira_ticket_id == ticket_id.upper())
                .scalar_subquery()
            )
            gh_query = gh_query.where(
                (GitHubEvent.extracted_ticket_id == ticket_id.upper())
                | GitHubEvent.id.in_(linked_gh_ids)
            )

        gh_events = db.execute(gh_query).scalars().all()

        for ev in gh_events:
            p = ev.payload or {}
            repo = p.get("repository", {}).get("full_name", "unknown/repo")
            ref = p.get("ref", "")
            branch = ref.replace("refs/heads/", "") if ref else ""

            # Extract AI risk analysis from JSONB payload if it was stored
            ai_analysis = p.get("ai_risk_analysis")
            risk_level = None
            risk_summary = None
            if ai_analysis and isinstance(ai_analysis, dict):
                risk_level = ai_analysis.get("risk_level")
                risk_summary = ai_analysis.get("change_summary")

            if ev.event_type == "pull_request":
                pr = p.get("pull_request", {})
                action = p.get("action", "")
                title = pr.get("title", "")
                pr_number = pr.get("number")
                state = pr.get("state", "open")
                merged = pr.get("merged", False)
                pr_url = pr.get("html_url", "")
                author = pr.get("user", {}).get("login", "unknown")

                timeline.append({
                    "id": f"gh_{ev.id}",
                    "source": "github",
                    "event_type": "pull_request",
                    "timestamp": _format_iso(ev.created_at),
                    "ticket_id": ev.extracted_ticket_id,
                    "title": f"PR #{pr_number}: {title}",
                    "description": f"{action.upper()} · {repo}",
                    "metadata": {
                        "repository": repo,
                        "pr_number": pr_number,
                        "pr_url": pr_url,
                        "author": author,
                        "state": "merged" if merged else state,
                        "branch": pr.get("head", {}).get("ref", ""),
                        "match_type": None,
                    },
                    "risk_level": risk_level,
                    "risk_summary": risk_summary,
                    "risk_color": _risk_badge_color(risk_level) if risk_level else None,
                    "ai_analysis": ai_analysis,
                })

            else:  # push
                commits = p.get("commits", [])
                pusher = p.get("pusher", {}).get("name", "unknown")
                top_msg = commits[0].get("message", "").split("\n")[0] if commits else ""
                timeline.append({
                    "id": f"gh_{ev.id}",
                    "source": "github",
                    "event_type": "push",
                    "timestamp": _format_iso(ev.created_at),
                    "ticket_id": ev.extracted_ticket_id,
                    "title": f"Push to {branch or repo}",
                    "description": top_msg or f"{len(commits)} commit(s)",
                    "metadata": {
                        "repository": repo,
                        "branch": branch,
                        "pusher": pusher,
                        "commit_count": len(commits),
                        "commits": [
                            {
                                "sha": c.get("id", "")[:7],
                                "message": c.get("message", "").split("\n")[0][:100],
                                "author": c.get("author", {}).get("name", "unknown"),
                            }
                            for c in commits[:5]
                        ],
                    },
                    "risk_level": risk_level,
                    "risk_summary": risk_summary,
                    "risk_color": _risk_badge_color(risk_level) if risk_level else None,
                    "ai_analysis": ai_analysis,
                })

        # ── 2. Jira Events ──────────────────────────────────────────────────────
        jira_query = select(JiraEvent).order_by(JiraEvent.created_at.desc()).limit(limit * 2)

        if ticket_id:
            jira_query = jira_query.where(JiraEvent.ticket_id == ticket_id.upper())

        jira_events = db.execute(jira_query).scalars().all()

        for ev in jira_events:
            p = ev.payload or {}
            fields = p.get("issue", {}).get("fields", {})
            summary_text = fields.get("summary", ev.ticket_id)
            status_name = fields.get("status", {}).get("name", "")
            priority_name = fields.get("priority", {}).get("name", "")
            assignee = (fields.get("assignee") or {}).get("displayName", "Unassigned")
            changelog = p.get("changelog", {})
            change_items = changelog.get("items", [])

            # Build a human-readable description of what changed
            change_desc_parts = []
            for item in change_items[:3]:
                field_name = item.get("field", "")
                from_str = item.get("fromString", "")
                to_str = item.get("toString", "")
                if field_name and to_str:
                    change_desc_parts.append(f"{field_name}: {from_str} → {to_str}")
            change_desc = " · ".join(change_desc_parts) if change_desc_parts else ev.event_type

            jira_url = None
            if settings.jira_domain and ev.ticket_id:
                jira_url = f"https://{settings.jira_domain}/browse/{ev.ticket_id}"

            timeline.append({
                "id": f"jira_{ev.id}",
                "source": "jira",
                "event_type": ev.event_type,
                "timestamp": _format_iso(ev.created_at),
                "ticket_id": ev.ticket_id,
                "title": f"{ev.ticket_id}: {summary_text}",
                "description": change_desc,
                "metadata": {
                    "status": status_name,
                    "priority": priority_name,
                    "assignee": assignee,
                    "jira_url": jira_url,
                    "change_items": change_items[:5],
                },
                "risk_level": None,
                "risk_summary": None,
                "risk_color": None,
                "ai_analysis": None,
            })

        # ── 3. Slack Threads ────────────────────────────────────────────────────
        slack_query = (
            select(SlackThread)
            .order_by(SlackThread.created_at.desc())
            .limit(limit)
        )

        if ticket_id:
            # Filter Slack threads that mention the ticket_id in their summary or content
            upper_tid = ticket_id.upper()
            slack_query = slack_query.where(
                SlackThread.summary.ilike(f"%{upper_tid}%")
                | SlackThread.message_content.ilike(f"%{upper_tid}%")
            )

        slack_threads = db.execute(slack_query).scalars().all()

        for thread in slack_threads:
            # Parse ticket refs from summary field (format: "tickets=['X'] | prs=...")
            mentioned_tickets = []
            if thread.summary:
                import re
                ticket_matches = re.findall(r"[A-Z][A-Z0-9_]+-\d+", thread.summary)
                mentioned_tickets = list(set(ticket_matches))

            timeline.append({
                "id": f"slack_{thread.id}",
                "source": "slack",
                "event_type": "message",
                "timestamp": _format_iso(thread.created_at),
                "ticket_id": mentioned_tickets[0] if mentioned_tickets else None,
                "title": f"Slack: {thread.channel_id}",
                "description": thread.message_content[:200] if thread.message_content else "",
                "metadata": {
                    "channel_id": thread.channel_id,
                    "user_id": thread.user_id,
                    "thread_ts": thread.thread_ts,
                    "summary": thread.summary,
                    "mentioned_tickets": mentioned_tickets,
                },
                "risk_level": None,
                "risk_summary": None,
                "risk_color": None,
                "ai_analysis": None,
            })

        # ── 4. Jenkins Builds ───────────────────────────────────────────────────
        jenkins_query = select(JenkinsBuild).order_by(JenkinsBuild.created_at.desc()).limit(limit)
        
        if ticket_id:
            jenkins_query = jenkins_query.where(JenkinsBuild.extracted_ticket_id == ticket_id.upper())
            
        jenkins_events = db.execute(jenkins_query).scalars().all()
        
        for ev in jenkins_events:
            ai_analysis = None
            risk_level = None
            risk_summary = None
            
            # Extract AI analysis from payload if available
            if ev.payload and isinstance(ev.payload, dict):
                ai_analysis = ev.payload.get("ai_analysis")
                if ai_analysis and isinstance(ai_analysis, dict):
                    # We map Jenkins AI analysis to the unified format
                    risk_level = ai_analysis.get("risk_level")
                    risk_summary = ai_analysis.get("summary")
                    # Reformat to match UnifiedTimeline's expected RiskAnalysis structure
                    ai_analysis = {
                        "change_summary": ai_analysis.get("summary", ""),
                        "technical_breakdown": ai_analysis.get("root_cause", ""),
                        "risk_level": risk_level,
                        "risk_justification": ai_analysis.get("fix_suggestion", ""),
                        "impact_scope": [ai_analysis.get("affected_area", "")] if ai_analysis.get("affected_area") else [],
                        "_fallback": ai_analysis.get("_fallback", False)
                    }
                    
            timeline.append({
                "id": f"jenkins_{ev.id}",
                "source": "jenkins",
                "event_type": "build",
                "timestamp": _format_iso(ev.created_at),
                "ticket_id": ev.extracted_ticket_id,
                "title": f"Jenkins: {ev.job_name} #{ev.build_number}",
                "description": f"Status: {ev.status} • Duration: {ev.duration_ms}ms",
                "metadata": {
                    "job_name": ev.job_name,
                    "build_number": ev.build_number,
                    "status": ev.status,
                    "duration_ms": ev.duration_ms,
                    "url": ev.url,
                    "triggered_by": ev.triggered_by
                },
                "risk_level": risk_level,
                "risk_summary": risk_summary,
                "risk_color": _risk_badge_color(risk_level) if risk_level else None,
                "ai_analysis": ai_analysis,
            })

    except Exception as exc:
        logger.error("GET /api/v1/dashboard/timeline failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"Failed to build timeline: {exc}")

    # ── 5. Sort all events by timestamp descending ───────────────────────────
    def sort_key(item: Dict) -> datetime:
        ts = item.get("timestamp")
        if not ts:
            return datetime.min.replace(tzinfo=timezone.utc)
        try:
            return datetime.fromisoformat(ts.replace("Z", "+00:00"))
        except Exception:
            return datetime.min.replace(tzinfo=timezone.utc)

    timeline.sort(key=sort_key, reverse=True)
    timeline = timeline[:limit]

    # ── 6. Build source counts ───────────────────────────────────────────────
    source_counts = {"github": 0, "jira": 0, "slack": 0, "jenkins": 0}
    for item in timeline:
        src = item.get("source", "")
        if src in source_counts:
            source_counts[src] += 1

    return {
        "ticket_filter": ticket_id,
        "total_events": len(timeline),
        "source_counts": source_counts,
        "events": timeline,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
