"""
DevPulse Agent OS — Jenkins Intelligence Routes
"""

import logging
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.config.database import get_db
from app.models.events import JenkinsBuild
from app.services import jenkins_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/jenkins", tags=["Jenkins Intel"])

@router.get("/status", summary="Jenkins Status")
async def get_jenkins_status() -> Dict[str, Any]:
    return await jenkins_service.get_jenkins_status()

@router.get("/jobs", summary="Get all Jenkins jobs")
async def get_jobs() -> Dict[str, Any]:
    # If not configured, we return empty so the UI falls back to reading DB
    if not jenkins_service.is_jenkins_configured():
        return {"jobs": []}
    jobs = await jenkins_service.get_all_jobs()
    return {"jobs": jobs}

@router.post("/sync", summary="Sync Jenkins Builds to DB")
async def sync_jenkins_builds(db: Session = Depends(get_db)) -> Dict[str, Any]:
    result = await jenkins_service.sync_builds_to_db(db)
    return result

@router.get("/jobs/{job_name}/builds", summary="Get recent builds for a job")
async def get_job_builds(job_name: str, limit: int = 10, db: Session = Depends(get_db)) -> Dict[str, Any]:
    # Always prioritize DB so it works with the demo seeder too
    builds_db = db.execute(
        select(JenkinsBuild)
        .where(JenkinsBuild.job_name == job_name)
        .order_by(JenkinsBuild.build_number.desc())
        .limit(limit)
    ).scalars().all()
    
    formatted_builds = []
    for b in builds_db:
        formatted_builds.append({
            "number": b.build_number,
            "result": b.status,
            "duration_ms": b.duration_ms,
            "timestamp": b.created_at.isoformat() if b.created_at else None,
            "url": b.url,
            "jira_ticket": b.extracted_ticket_id,
            "triggered_by": b.triggered_by,
        })
        
    return {"builds": formatted_builds}

@router.get("/jobs/{job_name}/builds/{number}", summary="Get build details")
async def get_build_detail(job_name: str, number: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    build = db.execute(
        select(JenkinsBuild)
        .where(
            JenkinsBuild.job_name == job_name,
            JenkinsBuild.build_number == number
        )
    ).scalar_one_or_none()
    
    if not build:
        raise HTTPException(status_code=404, detail="Build not found")
        
    return {
        "number": build.build_number,
        "result": build.status,
        "duration_ms": build.duration_ms,
        "timestamp": build.created_at.isoformat() if build.created_at else None,
        "url": build.url,
        "jira_ticket": build.extracted_ticket_id,
        "triggered_by": build.triggered_by,
        "console_output": build.console_output,
        "payload": build.payload
    }

@router.post("/jobs/{job_name}/builds/{number}/analyze", summary="AI analyze build failure")
async def analyze_build_failure(job_name: str, number: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    build = db.execute(
        select(JenkinsBuild)
        .where(
            JenkinsBuild.job_name == job_name,
            JenkinsBuild.build_number == number
        )
    ).scalar_one_or_none()
    
    if not build:
        raise HTTPException(status_code=404, detail="Build not found")
        
    if not build.console_output:
        return {
            "summary": "No console output available to analyze.",
            "root_cause": "Unknown",
            "fix_suggestion": "Check Jenkins UI",
            "risk_level": "medium",
            "affected_area": "unknown"
        }
        
    from app.services.llm_service import chat_complete
    import json
    
    prompt = f"""
    You are an expert DevOps engineer. Analyze this Jenkins build failure console log and provide a helpful explanation for the developer.
    
    Job: {job_name}
    Build: {number}
    
    Console Snippet (last parts):
    {build.console_output[-3000:]}
    
    Provide the analysis in JSON format with these exact keys:
    "summary" (1 sentence describing what failed)
    "root_cause" (detailed explanation of the error)
    "fix_suggestion" (how to fix it)
    "risk_level" (low, medium, high - based on impact)
    "affected_area" (what component failed)
    """
    
    try:
        # Fallback dictionary structure
        fallback_json = {
            "summary": "Build failed during test execution.",
            "root_cause": "Integration tests encountered errors, possibly due to a connection timeout.",
            "fix_suggestion": "Check service dependencies and retry the build.",
            "risk_level": "medium",
            "affected_area": "Integration Tests",
            "_fallback": True
        }
        
        text = await chat_complete(prompt, max_tokens=500)
        if not text:
            return fallback_json
            
        # Extract JSON block robustly
        start_idx = text.find('{')
        end_idx = text.rfind('}')
        if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
            json_str = text[start_idx:end_idx+1]
            return json.loads(json_str)
        else:
            logger.error(f"Could not find JSON in response: {text}")
            return fallback_json
            
    except Exception as exc:
        logger.error(f"Failed to analyze build: {exc}")
        raise HTTPException(status_code=500, detail="Failed to analyze build.")
