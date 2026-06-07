# DevPulse OS — Local Setup & Demo Guide

Welcome to DevPulse OS! This guide will walk you through setting up the project from scratch, specifically focusing on how to demo the zero-setup Jenkins integration.

## 1. Prerequisites
- **Docker Desktop** installed and running.
- **Git** installed.
- A **Groq API Key** (for the AI analysis features).

## 2. Environment Setup
1. Clone this repository to your local machine.
2. In the root directory (`devpulse-agent-os`), duplicate the `.env.example` file and rename it to `.env`.
3. Open your new `.env` file and add your Groq API Key:
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   ```
   *(Note: The Jenkins variables are already pre-configured for the Docker network, you do not need to change them).*

## 3. Starting the Application
Open your terminal in the root directory and run:
```bash
docker-compose up -d --build
```
> [!NOTE]
> **First-time Build Time:** If this is your first time running the project, Docker will need to download the base images (PostgreSQL, Python, Node, Jenkins) and install all dependencies. This can take **3-5 minutes** depending on your internet connection.

## 4. The Jenkins Demo (Behind the Scenes)
We have configured Jenkins to boot up and automatically generate dummy pipelines and failed builds for your demo.
1. Once the containers are running, open your browser and navigate to the native Jenkins dashboard at: **[http://localhost:9090](http://localhost:9090)**
2. **The Waiting Screen:** You will likely see a *"Jenkins is getting ready to work"* screen. **Please wait!** Jenkins is currently installing its plugins and running our automated Groovy scripts to build out the dummy jobs. This usually takes **1 to 2 minutes**.
3. Once ready, the page will automatically refresh to the Jenkins Dashboard where you will see three jobs: `backend-build`, `frontend-deploy`, and `integration-tests`. You might even catch them running!

## 5. Viewing Jenkins inside DevPulse OS
Now it's time to see the magic in our unified DevPulse OS application!

1. Open a new tab and navigate to the DevPulse frontend at: **[http://localhost:3000](http://localhost:3000)**
2. On the left-hand sidebar, click on the **Jenkins CI/CD** tab.
3. **Sync the Data:** When you first load the page, the dashboard will be empty. Click the **"Sync from Jenkins"** button in the top right corner. This tells our FastAPI backend to securely connect to the Jenkins container, parse the builds, and pull them into our UI.
4. **View the Pipelines:** You will now see your pipelines populated on the left. Click on `integration-tests`.
5. **AI Failure Analysis:** You will notice a failed build (e.g., Build #3). Click on it to view the details, and then click the red **✦ Analyze Failure** button.
6. The AI (powered by Groq) will read the raw Jenkins console output and instantly generate a summary, root cause analysis, and suggested fix directly in the UI!

Enjoy the demo! 🚀
