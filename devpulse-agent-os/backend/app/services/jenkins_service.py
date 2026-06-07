"""
DevPulse Agent OS — Jenkins Service
Handles all interaction with the Jenkins REST API.
"""

import logging
import httpx
from typing import Any, Dict, List, Optional
from app.config.settings import settings

logger = logging.getLogger(__name__)

def is_jenkins_configured() -> bool:
    return bool(settings.jenkins_url and settings.jenkins_username and settings.jenkins_api_token)

def _get_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=settings.jenkins_url,
        auth=(settings.jenkins_username, settings.jenkins_api_token),
        timeout=10.0,
    )

async def get_jenkins_status() -> Dict[str, Any]:
    if not is_jenkins_configured():
        return {"configured": False, "status": "not_configured"}

    try:
        async with _get_client() as client:
            resp = await client.get("/api/json")
            if resp.status_code == 200:
                data = resp.json()
                return {
                    "configured": True,
                    "status": "connected",
                    "jobs_count": len(data.get("jobs", [])),
                }
            else:
                return {
                    "configured": True,
                    "status": "error",
                    "error": f"HTTP {resp.status_code}",
                }
    except Exception as exc:
        logger.warning(f"Jenkins connection failed: {exc}")
        return {
            "configured": True,
            "status": "error",
            "error": str(exc),
        }

async def get_all_jobs() -> List[Dict[str, Any]]:
    if not is_jenkins_configured():
        return []

    try:
        async with _get_client() as client:
            resp = await client.get("/api/json?tree=jobs[name,color,url,lastBuild[number,result,duration,timestamp]]")
            resp.raise_for_status()
            data = resp.json()
            return data.get("jobs", [])
    except Exception as exc:
        logger.error(f"Failed to fetch Jenkins jobs: {exc}")
        return []

async def get_job_builds(job_name: str, limit: int = 10) -> List[Dict[str, Any]]:
    if not is_jenkins_configured():
        return []

    try:
        async with _get_client() as client:
            resp = await client.get(f"/job/{job_name}/api/json?tree=builds[number,result,duration,timestamp,url]")
            resp.raise_for_status()
            data = resp.json()
            return data.get("builds", [])[:limit]
    except Exception as exc:
        logger.error(f"Failed to fetch builds for job {job_name}: {exc}")
        return []

async def get_build_details(job_name: str, build_number: int) -> Optional[Dict[str, Any]]:
    if not is_jenkins_configured():
        return None

    try:
        async with _get_client() as client:
            resp = await client.get(f"/job/{job_name}/{build_number}/api/json")
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error(f"Failed to fetch build details {job_name}#{build_number}: {exc}")
        return None

async def get_build_console_output(job_name: str, build_number: int) -> Optional[str]:
    if not is_jenkins_configured():
        return None

    try:
        async with _get_client() as client:
            resp = await client.get(f"/job/{job_name}/{build_number}/consoleText")
            resp.raise_for_status()
            text = resp.text
            # Truncate to last 10,000 characters if too large
            if len(text) > 10000:
                text = "...[truncated]...\n" + text[-10000:]
            return text
    except Exception as exc:
        logger.error(f"Failed to fetch console output for {job_name}#{build_number}: {exc}")
        return None

async def sync_builds_to_db(db) -> Dict[str, Any]:
    """Pulls recent builds from Jenkins and upserts them to the DB."""
    if not is_jenkins_configured():
        return {"synced_builds": 0, "status": "not_configured"}

    from app.models.events import JenkinsBuild
    from app.services.correlation_service import _JIRA_KEY_RE
    from sqlalchemy import select
    from datetime import datetime, timezone
    
    synced_count = 0
    try:
        jobs = await get_all_jobs()
        for job in jobs:
            job_name = job.get("name")
            if not job_name:
                continue
                
            builds = await get_job_builds(job_name, limit=5)
            for build in builds:
                build_number = build.get("number")
                if not build_number:
                    continue
                    
                # Check if it already exists
                existing = db.execute(
                    select(JenkinsBuild).where(
                        JenkinsBuild.job_name == job_name,
                        JenkinsBuild.build_number == build_number
                    )
                ).scalar_one_or_none()
                
                if not existing:
                    # Fetch details and console for full indexing
                    detail = await get_build_details(job_name, build_number)
                    console = await get_build_console_output(job_name, build_number)
                    
                    ticket_id = None
                    if console:
                        match = _JIRA_KEY_RE.search(console)
                        if match:
                            ticket_id = match.group(1)
                            
                    # Calculate timestamp properly
                    timestamp = None
                    ts_val = build.get("timestamp")
                    if ts_val:
                        timestamp = datetime.fromtimestamp(ts_val / 1000.0, tz=timezone.utc)
                    else:
                        timestamp = datetime.now(timezone.utc)
                        
                    new_build = JenkinsBuild(
                        job_name=job_name,
                        build_number=build_number,
                        status=build.get("result") or "IN_PROGRESS",
                        duration_ms=build.get("duration"),
                        url=build.get("url"),
                        extracted_ticket_id=ticket_id,
                        console_output=console,
                        payload=detail or {},
                        created_at=timestamp
                    )
                    db.add(new_build)
                    synced_count += 1
                    
        if synced_count > 0:
            db.commit()
            
        return {"synced_builds": synced_count, "status": "success"}
    except Exception as exc:
        db.rollback()
        logger.error(f"Sync failed: {exc}")
        return {"synced_builds": synced_count, "status": "error", "error": str(exc)}
