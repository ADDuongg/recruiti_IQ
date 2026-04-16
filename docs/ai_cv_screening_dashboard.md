# AI CV Screening Dashboard for HR

## Overview
AI CV Screening Dashboard is a modern recruitment platform that helps HR teams, recruiters, and hiring managers filter, rank, and evaluate candidates faster using AI.

The system supports both **Vietnamese** and **English**, making it suitable for local companies, outsourcing firms, and international hiring teams.

---

## Core Problem
Recruiters often receive many CVs for one job opening.

Common pain points:
- Reading hundreds of CVs manually takes too much time
- Difficult to compare candidates fairly
- Missing strong candidates accidentally
- Hard to detect missing skills quickly
- Repetitive interview preparation work
- Need bilingual hiring support (VI / EN)

This platform solves those problems with AI-powered automation.

---

## Target Users
- HR teams
- Recruiters
- Startup founders
- Tech leads
- Outsourcing companies
- Recruitment agencies

---

## Main Features

## 1. Upload & Parse CVs
Supports:
- PDF
- DOCX
- TXT

Extracts:
- Name
- Email
- Phone
- Skills
- Work experience
- Education
- Projects
- Languages

---

## 2. AI CV Scoring
Automatically score each CV against job requirements.

Example:
- React Developer: 89/100
- Backend Engineer: 76/100

Scoring criteria:
- Skill match
- Years of experience
- Project relevance
- Seniority level
- Communication indicators

---

## 3. Candidate Ranking Dashboard
Sortable table:

| Candidate | Score | Experience | Skills | Status |
|---|---|---|---|---|
| Nguyen A | 91 | 3 years | React, TS | Strong Match |
| Tran B | 84 | 2 years | Vue, JS | Good Match |

Filters:
- Score range
- Experience level
- Skills
- Language
- Status

---

## 4. AI Candidate Summary
Generate quick summaries.

Vietnamese:
- Ứng viên có 3 năm kinh nghiệm React, từng xây dashboard và có TypeScript tốt.

English:
- Candidate has 3 years of React experience, built dashboards, and shows strong TypeScript skills.

---

## 5. Missing Skills Detection
Examples:
- Missing Docker experience
- No cloud deployment knowledge
- No leadership experience
- No portfolio link

---

## 6. Interview Question Generator
Generate tailored interview questions.

Examples:
- Explain React rendering lifecycle.
- How would you optimize API performance in NestJS?
- Tell me about a difficult bug you solved.

---

## 7. Job Description Matching
HR pastes a JD.
System compares all CVs automatically.

Outputs:
- Match percentage
- Required skills missing
- Recommended candidates

---

## 8. Bulk Screening Mode
Upload 50–500 CVs and auto-rank all candidates.

Perfect for recruitment campaigns.

---

## 9. Bilingual AI Support (VI / EN)
### UI Language
- Tiếng Việt
- English

### AI Output Language
User chooses response language independently.

Examples:
- English CV -> Vietnamese summary
- Vietnamese CV -> English summary

### Auto Detection
System detects CV language automatically.

---

## 10. Recruiter Productivity Tools
- Notes per candidate
- Save shortlisted list
- Reject reasons
- Export reports
- Compare candidates side by side

---

## Dashboard Pages

## 1. Overview Dashboard
Cards:
- Total CVs
- Strong Matches
- Average Score
- New Uploads Today
- Top Skill Trends

Charts:
- Candidate score distribution
- Skills frequency
- Experience levels

---

## 2. Candidate List
Searchable + filterable table.

---

## 3. Candidate Detail Page
- Parsed CV data
- AI summary
- Match score
- Interview questions
- Recruiter notes

---

## 4. Job Openings Page
Manage multiple positions:
- Frontend Developer
- Backend Developer
- QA Engineer
- UI/UX Designer

---

## 5. Reports Page
- Hiring funnel
- Candidate quality trends
- Source performance
n- Time saved by AI

---

## AI Architecture

```text
React Frontend
      ↓
NestJS Backend
      ↓
AI Provider Layer
   ├─ OpenAI API
   ├─ Ollama Local Model
   └─ Future Providers
```

### Provider Strategy
Development:
- Ollama local model (free)

Production Demo:
- OpenAI API (higher quality)

---

## Suggested AI Models
### Paid
- GPT models from OpenAI

### Free / Local
- Ollama + multilingual models

---

## Database Collections / Tables
- users
- companies
- jobs
- candidates
- resumes
- ai_reports
- notes
- shortlists
- activity_logs

---

## RBAC Roles
- Super Admin
- HR Manager
- Recruiter
- Hiring Manager
- Viewer

Permissions:
- candidate.view
- candidate.edit
- report.export
- jobs.manage
- users.manage

---

## UI Design Style
- Clean professional dashboard
- Minimal visual noise
- Soft cards
- Clear tables
- Strong typography hierarchy
- Light + Dark mode
- Fast recruiter workflow first

---

## Why This Project Is Strong For Portfolio
Shows skills in:
- React Dashboard UI
- NestJS APIs
- File Upload & Parsing
- AI Integration
- RBAC Authorization
- Data Tables & Filters
- Product Thinking
- Bilingual UX
- Real Business Use Case

---

## MVP Roadmap (10 Days)

### Day 1-2
- Auth
- Upload CV
- Parse text

### Day 3-4
- AI scoring
- Candidate summary

### Day 5-6
- Dashboard UI
- Candidate list table

### Day 7-8
- JD matching
- Interview questions

### Day 9-10
- Bilingual support
- Deploy + polish

---

## Product Name Ideas
- HireLens
- TalentRank AI
- SmartHire Dashboard
- CVPilot
- RecruitIQ

---

## Final Value Proposition
Save recruiters hours of manual CV screening while improving candidate quality through AI-powered ranking and bilingual hiring workflows.

