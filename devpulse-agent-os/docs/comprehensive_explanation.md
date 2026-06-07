# DevPulse Agent OS — Enterprise Developer Workflow Intelligence Platform
## Comprehensive Architecture & System Documentation

> **A Single Pane of Glass for Modern Engineering Teams**  
> GitHub & Jenkins Correlation · Local & Cloud Multi-Agent Orchestration · AI-Powered Daily Battle Plans · Slack Context Stream Ingestion · Real-time Analytics & Risk Assessment.

---

## 1. Executive Summary & Product Vision ("Why")

### The Problem: The Engineering Context-Switching Tax
Modern software engineering teams are highly fragmented. Developers spend **15% to 30% of their daily cognitive capacity** switching contexts between code repositories (GitHub), issue trackers (Jira), communication channels (Slack), and build pipelines (Jenkins). 
* **Fragmentation of Context:** When a build fails, a developer must open Jenkins, locate the log, trace the commit back to GitHub, find the pull request, and update the status in Jira.
* **Lack of Prioritization:** Standard ticket lists do not account for real-time developer activity, commit patterns, or blocker dependencies.
* **Invisible Correlation:** Pull requests and commits are frequently disconnected from Jira tickets, leading to tracking gaps, delayed releases, and blind spots in delivery velocity.

### The Solution: DevPulse Agent OS
**DevPulse Agent OS** is a developer productivity platform designed to bridge these gaps. By ingesting webhooks and streaming events from every tool in the DevOps stack, DevPulse aggregates and correlates raw technical events into a unified, actionable timeline. It utilizes AI models (both local Small Language Models and cloud Large Language Models) to perform semantic matching, analyze risk, triage pipeline failures, and construct a priority-sorted **Daily Battle Plan** for developers.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        DEVPLUSE PRODUCT ECOSYSTEM                      │
│                                                                        │
│  ┌────────────────┐     ┌──────────────┐     ┌──────────────────────┐  │
│  │  GitHub Webhook │     │ Jira Webhook │     │    Slack Event API   │  │
│  └────────┬───────┘     └──────┬───────┘     └──────────┬───────────┘  │
│           │                    │                        │              │
│           └──────────────┐     │     ┌──────────────────┘              │
│                          ▼     ▼     ▼                                 │
│                  ┌─────────────────────────────┐                       │
│                  │   DevPulse Ingest Engine    │                       │
│                  └──────────────┬──────────────┘                       │
│                                 ▼                                      │
│                  ┌─────────────────────────────┐                       │
│                  │  AI & Regex Correlation     │                       │
│                  └──────────────┬──────────────┘                       │
│                                 ▼                                      │
│                  ┌─────────────────────────────┐     ┌──────────────┐  │
│                  │   PostgreSQL Data Layer     │◀───▶│ Jenkins Sync │  │
│                  └──────────────┬──────────────┘     └──────────────┘  │
│                                 ▼                                      │
│                  ┌─────────────────────────────┐                       │
│                  │ Next.js Unified Dashboard   │                       │
│                  │     (AI Daily Battle Plan)  │                       │
│                  └─────────────────────────────┘                       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Functional Capabilities ("What")

DevPulse Agent OS delivers five major functional areas:

### A. AI-Powered Daily Battle Plans
Instead of a simple top-down Jira backlog, DevPulse evaluates all active issues in the current sprint alongside commit activities and developer status.
* **Dynamic Prioritization:** Backlog items are classified into three priorities:
  * **P0:** Critical blocker issues, bugs, and failures halting engineering progress.
  * **P1:** Code reviews pending, deployments, and PR approvals required for integration.
  * **P2:** Standard sprint roadmap backlog tasks.
* **Effort & Justification:** Every task has an AI-assigned effort estimate (in hours) and a plain-English reason justifying its current priority.

### B. Automated GitHub-to-Jira Correlation
DevPulse employs two correlation engines to link Git events (pushes, pull requests, branch creation) to Jira issues:
1. **Deterministic Regex Engine:** Extracts alphanumeric Jira keys (e.g., `DEV-101`, `SCRUM-42`) directly from commit messages, PR titles, branch names, and ref paths using `\b([A-Z][A-Z0-9_]+-\d+)\b`.
2. **Semantic AI Matcher:** When a developer pushes code without referencing a ticket key, a background LLM agent compares the commit message, modified file names, and patch diffs against the list of open Jira issues. If a semantic match is found (e.g., commit "added cookie check" matches ticket "DEV-12 Implement JWT Authentication"), it creates a correlation link labeled as an `ai` match.

### C. Chat Stream Correlation (Slack SLM Ingestion)
Using the Slack Event Subscription API, DevPulse captures human messages inside engineering Slack channels.
* **SLM Tokenizer:** Extracts ticket numbers, PR IDs, and commit SHAs.
* **Thread-Linking:** Correlates chat conversations to active GitHub events and Jira tickets. If developers discuss a bug (`DEV-101`) in Slack, that thread is bound to the issue's context card, ensuring developers see the chat history right next to the code.

### D. Automated Jenkins CI/CD Fail Diagnostics
DevPulse connects natively to Jenkins build systems, providing:
* **Automated Syncing:** Polls recent pipelines (`backend-build`, `frontend-deploy`, `integration-tests`) and registers outcomes, durations, and commit SHAs in PostgreSQL.
* **AI Build Failure Analysis:** When a build status transitions to `FAILURE`, the LLM service reviews the final 3,000 characters of the Jenkins console log, identifies the root cause (e.g., database connection timeout, syntax error, missing environment variable), outputs a clear summary, and suggests a code fix.

### E. Commit Risk Assessment
For push and pull request webhooks, DevPulse triggers a background risk review of the code patch:
* Generates a plain-English impact summary for business stakeholders.
* Classifies changes into **low, medium, or high** risk levels.
* Suggests the scope of impact (identifying which folders, directories, or modules are modified).

---

## 3. Technology Stack

| Layer | Component | Choice | Reason |
|:---|:---|:---|:---|
| **Frontend** | Framework | **Next.js 14** (App Router) | Single-page server-side rendering, layout optimization, and fast React interfaces. |
| | Languages | **TypeScript & React** | Enforces static typing on API payloads and interface components. |
| | Styling | **Tailwind CSS** | Enforces visual consistency and enables rapid UI prototyping. |
| **Backend** | Framework | **FastAPI (Python 3.11+)** | High performance, automatic OpenAPI documentation (Swagger/ReDoc), and native support for background worker tasks. |
| | ASGI Server | **Uvicorn** | Fast, production-grade ASGI web server. |
| **Database** | RDBMS | **PostgreSQL 16** | Robust relational model; supports native `JSONB` data types for storing raw, un-parsed webhook payloads. |
| | ORM | **SQLAlchemy 2.0 (Sync)** | Standard Python ORM framework; synchronizes schemas easily and reduces async overhead. |
| | Migrations | **Alembic** | Enforces clean, trackable DB schema evolutions over time. |
| **AI / LLM** | Local Backend | **Ollama** (`qwen2.5:3b`) | High-speed, local inference running on the host Docker network to preserve data privacy. |
| | Cloud Backend | **Groq Cloud API** (`llama3-8b-8192`) | High-throughput, low-latency cloud LLM fallback when local Ollama is offline. |
| **DevOps** | Automation | **Jenkins** | Industry-standard automation server used to run CI/CD builds. |
| | Ingress | **ngrok** | Exposes local endpoints via secure tunnels, allowing external webhooks (GitHub, Slack) to reach development containers. |
| | Container | **Docker & Docker Compose** | Wraps the database, backend, frontend, and Jenkins server into a multi-container network. |

---

## 4. Technical Architecture & Directory Structure

The system layout is structured as a mono-repo splits between a FastAPI Python backend, a Next.js frontend, and dedicated Jenkins build automation configs:

```
devpulse-agent-os/
├── backend/                            # FastAPI Backend Engine
│   ├── app/
│   │   ├── main.py                     # App bootstrap, CORS, and route registrations
│   │   ├── config/
│   │   │   ├── database.py             # Session and engine management
│   │   │   └── settings.py             # Pydantic environment configuration settings
│   │   ├── models/
│   │   │   ├── events.py               # ORM definitions for webhooks, activities, audits
│   │   │   └── user.py                 # User authentication record definition
│   │   ├── routes/
│   │   │   ├── auth.py                 # User authentication (register/login/me)
│   │   │   ├── battle_plan.py          # Priority-sorted daily task generator
│   │   │   ├── core.py                 # Health check, statistics, analytics, and audits
│   │   │   ├── github_intel.py         # Repo lists, live activity, and commit history
│   │   │   ├── jenkins_intel.py        # Jenkins job status, sync, and AI analysis
│   │   │   └── webhooks.py             # Webhook endpoints (GitHub, Jira, Slack, CI/CD)
│   │   └── services/
│   │       ├── ai_analysis.py          # LLM Code risk evaluation
│   │       ├── ai_matcher.py           # LLM semantic matching background processes
│   │       ├── ai_service.py           # Custom LLM prompting abstractions
│   │       ├── correlation_service.py  # Regex parsing and manual pass loops
│   │       ├── github_service.py       # GitHub App token generation and API client
│   │       ├── jenkins_service.py      # Jenkins REST API connector and build parser
│   │       ├── jira_service.py         # Jira Cloud REST API v3 client
│   │       ├── llm_service.py          # Dual LLM engine (Ollama & Groq)
│   │       ├── priority_engine.py      # Keyword & LLM issue prioritizer
│   │       └── slack_service.py        # Slack SDK wrapper and token verifier
│   ├── Dockerfile
│   └── requirements.txt
│
├── frontend/                           # Next.js Frontend App
│   ├── app/
│   │   ├── layout.tsx                  # Base layout shell
│   │   ├── page.tsx                    # Landing / Battle Plan dashboard page
│   │   ├── github/                     # GitHub Intelligence Dashboard page
│   │   ├── jenkins/                    # Jenkins CI/CD Status & Fail Analysis page
│   │   └── slack/                      # Slack thread view page
│   ├── components/                     # Shared UI components
│   │   ├── Header.tsx                  # Top nav with real-time status badges
│   │   ├── BattlePlanCard.tsx          # Backlog cards with action controls
│   │   ├── LinkedActivityPanel.tsx     # Timelines displaying git events linked to tickets
│   │   └── ContextDrawer.tsx           # Overlay drawer aggregating GitHub, Jira, and Slack data
│   ├── services/
│   │   └── api.ts                      # Axios/Fetch wrapper for backend endpoints
│   ├── Dockerfile
│   └── package.json
│
├── jenkins/                            # Local Jenkins automation environment
│   └── Dockerfile                      # Setup with auto-configured Groovy seed scripts
└── docker-compose.yml                  # Orchestrator for pg, backend, frontend, and jenkins
```

---

## 5. Detailed Database Schema

All tables are tracked using Alembic and defined as SQLAlchemy model classes in `backend/app/models/events.py` and `user.py`.

```mermaid
erDiagram
    users {
        uuid id PK
        string email UK
        string hashed_password
        datetime created_at
    }
    github_events {
        integer id PK
        string event_type
        jsonb payload
        string extracted_ticket_id FK
        datetime created_at
    }
    jira_events {
        integer id PK
        string event_type
        string ticket_id PK
        jsonb payload
        datetime created_at
    }
    linked_activity {
        integer id PK
        integer github_event_id FK
        string jira_ticket_id
        text description
        string match_type
        datetime created_at
    }
    activities {
        integer id PK
        string issue_key
        string status
        string action_type
        datetime created_at
    }
    slack_threads {
        integer id PK
        string channel_id
        string thread_ts
        string user_id
        text message_content
        text summary
        datetime created_at
    }
    cicd_pipelines {
        integer id PK
        string repository_id
        string pipeline_run_id UK
        string status
        integer duration_seconds
        string commit_sha
        datetime created_at
    }
    jenkins_builds {
        integer id PK
        string job_name
        integer build_number
        string status
        integer duration_ms
        string url
        string commit_sha
        string extracted_ticket_id
        string triggered_by
        text console_output
        jsonb payload
        datetime created_at
    }
    agent_audit_logs {
        integer id PK
        string agent_name
        text action_taken
        jsonb extracted_metadata
        integer execution_time_ms
        string status
        datetime created_at
    }

    github_events ||--o{ linked_activity : "correlates"
```

### Table Specifications

#### 1. `users`
Tracks registered developers accessing the DevPulse system.
* `id` (`UUID`): Primary key.
* `email` (`String`, Unique, Index): Registered email.
* `hashed_password` (`String`): Salted password hash.

#### 2. `github_events`
Stores raw GitHub webhook events (push, pull_request, workflow_run).
* `payload` (`JSONB`): Raw incoming webhook data. Allows querying inner fields using PostgreSQL operators. Contains nested `ai_risk_analysis` data when analyzed.
* `extracted_ticket_id` (`String`, Nullable, Index): The Jira key parsed by regex.

#### 3. `jira_events`
Holds backlog modifications received from Jira webhooks.
* `ticket_id` (`String`, Index): The Jira ticket key (e.g. `PROJ-10`).

#### 4. `linked_activity`
The bridge mapping GitHub events to Jira issues.
* `github_event_id` (`Integer`, FK): Link to `github_events.id` (with Cascade Delete).
* `jira_ticket_id` (`String`, Index): Target Jira ticket key.
* `match_type` (`String`, Default `'regex'`): Method used to connect the records. Can be `'regex'` (exact key) or `'ai'` (semantic match).

#### 5. `jenkins_builds`
Tracks CI/CD logs and statuses.
* `job_name` (`String`, Index) & `build_number` (`Integer`): Compound unique key.
* `status` (`String`, Index): SUCCESS, FAILURE, UNSTABLE, or ABORTED.
* `console_output` (`Text`): Contains the tail of the build log for AI troubleshooting.

#### 6. `slack_threads`
Maintains records of chat threads ingested from public channels.
* `summary` (`Text`, Nullable): Stores tokenized metadata (`tickets=... | prs=...`).

#### 7. `agent_audit_logs`
An immutable log auditing all automation operations executed by DevPulse background workers.
* `agent_name` (`String`): Module identifier (e.g., `github_ingestion_agent`, `correlation_engine`).
* `status` (`String`): `'success'`, `'error'`, or `'no_match'`.

---

## 6. Service Layer Architecture

The logic in `backend/app/services` acts as the engine of the application:

### 1. The LLM Orchestrator (`llm_service.py` & `llm` integration)
Coordinates LLM queries with an optimized fallback workflow:
1. **Ollama Call (Local):** Sends requests to the Ollama endpoint (`settings.ollama_host`). Designed with a **45-second timeout** to allow local models to spin up from disk on first load.
2. **Groq Call (Cloud Fallback):** If Ollama is unreachable (network error or timeout), the system routes requests to Groq's cloud endpoint using `llama3-8b-8192` with a 15-second timeout.
3. **Keyword Fallback:** If both systems are unreachable, the request degrades to heuristic rules (regex search or keyword priority weights) so the application remains functional without throwing errors.

```
                  ┌───────────────────────────────┐
                  │       chat_complete()         │
                  └──────────────┬────────────────┘
                                 │
                   [Try Ollama (localhost)]
                                 ▼
                     /─────────────────────────\
                    <   Is Ollama responsive?   >
                     \─────────────────────────/
                                 │
                        ┌────────┴────────┐
                    YES │                 │ NO / Timeout
                        ▼                 ▼
              [Process with Ollama]  [Try Groq Cloud API]
                                          ▼
                               /─────────────────────\
                              <   Is Groq configured? >
                               \─────────────────────/
                                           │
                                  ┌────────┴────────┐
                              YES │                 │ NO
                                  ▼                 ▼
                            [Process Groq]  [Keyword Fallback]
```

### 2. Smart AI Correlation Engine (`smart_correlation_service.py`)
Triggered automatically when a GitHub event does not contain an issue key in the commit or branch details:
* Retrieves a list of active sprint tickets from Jira.
* Compiles the GitHub event metadata (commit messages, affected file names, changed directories).
* Prompts the LLM with the active tickets and the GitHub change details:
  > *"Identify which active Jira ticket this activity is most likely related to. Return ONLY the ticket key or 'none'."*
* If the LLM returns a valid ticket key, the engine updates the event's `extracted_ticket_id` and registers a `linked_activity` with `match_type='ai'`.

### 3. Task Prioritizer (`priority_engine.py`)
Determines the priority order for the Daily Battle Plan:
* Parses issue summaries and descriptions (handling Atlassian's Document Object formats).
* If Groq is enabled, the issue is classified by the LLM:
  * **P0:** High-risk issues, bugs, and breaking changes.
  * **P1:** Code integrations, pull requests, and deployment tasks.
  * **P2:** Standard features, refactoring, and general documentation.
* Evaluates and assigns estimated effort in hours.
* **Keyword Fallback:** Scans text for terms like `fix`, `fail`, `bug`, `broken`, `block` for P0, and `review`, `pr`, `merge`, `deploy` for P1.

### 4. Code Risk Evaluator (`ai_analysis.py`)
Performs static code review when new code is pushed:
* Extracts the code patch details (limited to 2,000 characters).
* Prompts the LLM to generate a plain-English manager's summary, a detailed technical breakdown, a risk rating (low, medium, or high), and an affected module checklist.
* Saves the resulting JSON structure into `github_events.payload["ai_risk_analysis"]` in the database.

### 5. Slack Connector (`slack_service.py`)
* Implements verification of Slack signatures by verifying HMAC-SHA256 headers with `SLACK_SIGNING_SECRET`.
* Performs automatic batch querying of Slack workspace member names (using `users.list`) to resolve user IDs (e.g. `U0B5Z...`) to human-readable names (`Gaurav Bhatt`) to ensure user interfaces remain clean and recognizable.
* Normalizes channel histories, parses ticket indicators, and queues correlation tasks.

---

## 7. Webhook & API Route Map

The API routing structure is divided into five logical tags:

### Webhooks (`/webhooks/*`)
* **`POST /webhooks/github`**  
  Accepts GitHub webhooks. Extracts ticket keys, registers the event, and triggers background risk reviews and AI matching tasks.
* **`POST /webhooks/jira`**  
  Captures issue updates, transitions, and creation events from Jira webhook configurations.
* **`POST /webhooks/slack`**  
  Receives Slack event alerts. Handles challenge loops, validates webhook signatures, prevents bot loops, and parses ticket references.
* **`POST /webhooks/cicd`**  
  Saves external build runner statuses and statistics.
* **`POST /webhooks/jenkins`**  
  Accepts status updates from Jenkins builds (triggered by the Jenkins Notification plugin).

### Dashboard & Analytics (`/api/v1/*`)
* **`GET /health`**  
  Returns connectivity status checks for PostgreSQL, Ollama, Jira, GitHub, and Jenkins.
* **`GET /events`**  
  Returns the count of all records stored in database tables.
* **`GET /linked-activity`**  
  Returns correlated GitHub-Jira links.
* **`POST /api/correlate`**  
  Triggers a manual correlation pass (running regex and AI semantic match checks on unlinked events).
* **`GET /api/v1/dashboard/priorities`**  
  Computes metrics for the top dashboard row (unreviewed PRs, blockers, Slack threads).
* **`GET /api/v1/analytics/velocity`**  
  Computes pipeline run statistics, success rates, average build durations, and sprint issue correlation counts.

### Integration Clients (`/api/*`)
* **`GET /api/jira/status`** & **`GET /api/github/status`**  
  Checks API keys, tokens, and verification status.
* **`GET /api/jira/issues`**  
  Queries active Jira issues.
* **`GET /api/battle-plan`**  
  Compiles the daily developer agenda, prioritized by the task engine.
* **`POST /api/issues/{key}/start`** & **`POST /api/issues/{key}/done`**  
  Transitions Jira issues to *In Progress* or *Done* and logs the action in `activities`.

### Jenkins-Specific Routes (`/api/v1/jenkins/*`)
* **`GET /api/v1/jenkins/status`**  
  Checks credentials and reports the active job count.
* **`GET /api/v1/jenkins/jobs`**  
  Lists all tracked Jenkins pipelines.
* **`POST /api/v1/jenkins/sync`**  
  Triggers a database sync, polling the Jenkins REST API and indexing recent builds.
* **`GET /api/v1/jenkins/jobs/{job_name}/builds/{number}`**  
  Details a build, including console logs.
* **`POST /api/v1/jenkins/jobs/{job_name}/builds/{number}/analyze`**  
  Queries the LLM with the build logs to diagnose failures and suggest code fixes.

---

## 8. Development & Docker Orchestration

DevPulse OS is managed using `docker-compose.yml`, which provisions four services on a single virtual bridge network:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: devpulse_postgres
    environment:
      POSTGRES_USER: devpulse
      POSTGRES_PASSWORD: devpulse_secret
      POSTGRES_DB: devpulse_db
    ports:
      - "5434:5432" # Exposed on port 5434 on the host machine to avoid system conflicts
    volumes:
      - postgres_data:/var/lib/postgresql/data

  backend:
    build: ./backend
    container_name: devpulse_backend
    environment:
      - DATABASE_URL=postgresql://devpulse:devpulse_secret@postgres:5432/devpulse_db
      - DEBUG=true
      # Additional settings mapped to .env variables
    ports:
      - "8000:8000"
    depends_on:
      - postgres

  frontend:
    build: ./frontend
    container_name: devpulse_frontend
    ports:
      - "3000:3000"
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:8000

  jenkins:
    build: ./jenkins
    container_name: devpulse_jenkins
    ports:
      - "9090:8080"
      - "50000:50000"
    volumes:
      - jenkins_home:/var/jenkins_home
```

### Setup Execution Flow
1. **Database Schema Creation:** Upon startup, FastAPI uses SQLAlchemy's `Base.metadata.create_all()` inside its lifespan setup to auto-generate the database tables in PostgreSQL.
2. **Jenkins Auto-Configuration:** The Jenkins container uses custom Groovy scripts to install required plugins, create standard pipeline configurations, and populate mock build errors (e.g., `integration-tests` failing) on first run.

---

## 9. Typical Demonstration Walkthrough

To demonstrate the capabilities of the DevPulse Agent OS during presentations or testing sessions, use this standard walkthrough:

### Phase 1: Ingesting Webhooks and Regex Correlation
1. **Simulate a Push Event:** Run a curl command simulating a GitHub commit message that references an issue key (e.g., `DEV-101 Added authentication middleware`):
   ```bash
   curl -X POST http://localhost:8000/webhooks/github \
     -H "X-GitHub-Event: push" \
     -H "Content-Type: application/json" \
     -d '{"commits": [{"message": "DEV-101 Added authentication middleware", "id": "commit123", "author": {"name": "Gaurav Bhatt"}}], "repository": {"full_name": "company/backend"}}'
   ```
2. **Verify Correlation:** Open the DevPulse timeline UI (or call `/linked-activity`) to confirm the commit is linked to Jira ticket `DEV-101` using `match_type: "regex"`.

### Phase 2: AI-Powered Semantic Correlation
1. **Simulate a Push Without a Key:** Submit a commit message that explains what was modified but omits the ticket key (e.g., `"Update cookie session security validation"`):
   ```bash
   curl -X POST http://localhost:8000/webhooks/github \
     -H "X-GitHub-Event: push" \
     -H "Content-Type: application/json" \
     -d '{"commits": [{"message": "Update cookie session security validation", "id": "commit456", "author": {"name": "Gaurav Bhatt"}}], "repository": {"full_name": "company/backend"}}'
   ```
2. **Verify AI Correlation:** Since no key is present in the message, the system schedules a background task. The LLM evaluates the commit message and links it to Jira ticket `DEV-101` (representing auth/security tasks) using `match_type: "ai"`.

### Phase 3: Synchronizing Jenkins and Analyzing Build Failures
1. **Access Jenkins Build Status:** Open the **Jenkins CI/CD** dashboard tab in the Next.js UI (`http://localhost:3000/jenkins`).
2. **Sync the Pipelines:** Click **"Sync from Jenkins"** to query the Jenkins API and save recent builds to the database.
3. **Analyze a Build Failure:** Select the failed `integration-tests` build and click **"✦ Analyze Failure"**. The LLM reads the console logs, identifies the root cause (e.g., database connection timeout), and outlines a plan to resolve the error.

---
*Document compiled and verified for DevPulse Agent OS Platform.*
