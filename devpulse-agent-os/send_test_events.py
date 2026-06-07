import urllib.request
import json

def send_event(event_type, payload):
    url = "http://localhost:8000/webhooks/github"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={
            "Content-Type": "application/json",
            "X-GitHub-Event": event_type
        },
        method="POST"
    )
    try:
        with urllib.request.urlopen(req) as response:
            print(f"Response Status: {response.status}")
            print(response.read().decode('utf-8'))
    except Exception as e:
        print(f"Error sending event: {e}")
        if hasattr(e, 'read'):
            print(e.read().decode('utf-8'))

# 1. Regex Match Event (References DEV-101)
print("--- Sending Regex Match Event (DEV-101) ---")
regex_payload = {
    "ref": "refs/heads/main",
    "commits": [
        {
            "id": "abc123def456",
            "message": "DEV-101 Fix authentication middleware bug",
            "author": {"name": "Gaurav Bhatt", "email": "gaurav@company.com"},
            "added": [],
            "modified": ["backend/auth.py", "backend/middleware.py"],
            "removed": []
        }
    ],
    "repository": {"full_name": "company/backend-api"}
}
send_event("push", regex_payload)

# 2. AI Semantic Match Event (No ticket key, mentions cookies/session)
print("\n--- Sending AI Match Event (No Ticket Key) ---")
ai_payload = {
    "ref": "refs/heads/feature/session-fix",
    "commits": [
        {
            "id": "xyz789abc",
            "message": "Updated cookie session security validation logic",
            "author": {"name": "Dev User"},
            "modified": ["auth/session.py"]
        }
    ],
    "repository": {"full_name": "company/backend-api"}
}
send_event("push", ai_payload)
