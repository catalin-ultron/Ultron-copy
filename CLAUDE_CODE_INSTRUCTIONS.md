# CLAUDE CODE INTEGRATION INSTRUCTIONS

> READ THIS ENTIRE FILE BEFORE WRITING ANY CODE.
> This is a CRITICAL upgrade to Ultron's intelligence layer. Every agent, the chat LLM, and every content-producing endpoint must use the frameworks defined in the companion files.
> Do NOT skip any section. Do NOT stop halfway. Complete ALL sections and test each one.

---

## COMPANION FILES TO READ FIRST

You MUST read and internalize these 3 files before making any code changes. They are located in the project root:

1. **CONTENT_VOICE.md** — The banned words, writing mechanics, and quality gate that apply to ALL text output
2. **CONTENT_FRAMEWORKS.md** — Hook vault, viral scripting, platform playbooks, VIRALS scoring, GAP strategy, paradigm-shift marketing
3. **SALES_OUTREACH.md** — Cold email rules, follow-up sequences, lead enrichment, nurture emails, objection handling, cross-agent workflows

---

## SECTION 1: CHAT SYSTEM PROMPT (chat/route.ts)

The chat LLM is the user's primary interface. It must write like a founder, not like ChatGPT.

### What to add (after Gmail/Calendar preamble, before DISPATCHER MODE):

Add a new section called `CONTENT & WRITING INTELLIGENCE` that includes:

**From CONTENT_VOICE.md:**
- The complete VOICE IDENTITY paragraph
- The complete BANNED WORDS list
- The complete WRITING MECHANICS rules
- The CONTENT QUALITY GATE checklist

**From CONTENT_FRAMEWORKS.md:**
- The GAP STRATEGY section (show problem, hint solution, position product as bridge)
- The VIRAL FRAMEWORK structure (Hook -> Mind Read -> Twist/Tease -> CTA -> Payoff)
- The HOOK VAULT (all 15+ hook templates)
- The PLATFORM PLAYBOOKS (LinkedIn, Twitter, Instagram, TikTok rules)
- The DO/FEEL/KNOW framework
- The CTA BANK

**From SALES_OUTREACH.md:**
- The COLD EMAIL RULES section (structure, quality checklist, templates)
- The FOLLOW-UP SEQUENCES section
- The SALES CONVERSATION RULES section

### Implementation approach:
- Store these as a const string in a separate file (e.g., `lib/content-intelligence.ts`) to keep chat/route.ts clean
- Export a function `getContentIntelligence()` that returns the full prompt block as a string
- Insert into the system prompt: `${getContentIntelligence()}`
- This keeps the main route file readable while giving the LLM the full toolkit

### IMPORTANT SIZE NOTE:
The full content from all 3 files is too large for a system prompt. Condense into the most critical rules:
- Banned words list (compact, comma-separated)
- Top 5 writing mechanics rules (one line each)
- GAP strategy (3 sentences)
- Viral framework structure (one line)
- Platform word limits (LinkedIn 150 words, Twitter 280 chars, IG carousel 15 words/slide, Reels 120 words)
- Cold email structure (5 lines)
- Quality gate (7 checkpoints, one line each)

Total addition to system prompt should be under 800 tokens. Dense, not verbose.

---

## SECTION 2: PULSE CRON PAYLOAD (cron-config.ts → buildPulseCronMessage)

Pulse is the content creation agent. It must produce content that passes the VIRALS scoring framework and follows platform playbooks exactly.

### Replace the current Pulse payload with a new one that includes:

**From CONTENT_VOICE.md (full):**
- All banned words
- All writing mechanics
- The quality gate

**From CONTENT_FRAMEWORKS.md (full):**
- ALL viral scripting frameworks (Controversial, Negative Hook, Problem-Solution, Secret Info)
- The complete Hook Vault
- GAP Strategy
- Paradigm-Shift Marketing 9-part structure
- ALL platform playbooks with exact specs
- VIRALS scoring framework with the "don't publish below 7" rule
- 5 Anchors retention check
- 6 Content Chakras
- 4-Question Topic Filter
- DO/FEEL/KNOW framework
- Content type rotation schedule
- Interest peaks for mid-content retention
- CTA Bank

**Pulse-specific instructions:**
```
BEFORE writing ANY content:
1. MANDATORY: Use Brave Search x3 minimum.
   - Search 1: Trending topics in the user's industry
   - Search 2: Competitor content performing well right now
   - Search 3: Current events relevant to the user's ICP
2. Read the content-strategy endpoint to get: business context, recent content (avoid topic repeats), voice/tone
3. Check memory for tags ["lesson", "pulse"] to learn from past mistakes

CONTENT PRODUCTION PROCESS:
1. Apply the 4-Question Topic Filter to evaluate the topic
2. Define DO/FEEL/KNOW before writing
3. Choose the right Script Blueprint for the content type
4. Select a hook from the Hook Vault (fill in specifics, never use brackets)
5. Write using the Viral Framework: Hook -> Mind Read -> Twist/Tease -> CTA -> Payoff
6. Apply platform-specific rules from Platform Playbooks
7. Score using VIRALS framework. If score < 7, rewrite.
8. Run the Quality Gate checklist. Fix any failures.
9. Save to /api/mc/content with correct platform, tags, status "pending"
10. Save a memory entry with tags ["pulse", "content", platform] summarizing what was created

AFTER completing content:
- If any errors occurred, save memory with tags ["lesson", "pulse"]: what went wrong + how to prevent it
- If Brave Search failed, log it but still produce content using your training knowledge
```

### Pulse payload size:
The Pulse cron payload is sent via OpenClaw and can be large. Include the FULL content from all frameworks. This is where the investment pays off. Don't compress this one. Pulse needs every hook, every framework, every rule.

---

## SECTION 3: STRIKER CRON PAYLOAD (cron-config.ts → buildGlobalCronMessage for striker)

Striker handles cold emails, follow-ups, and sales content.

### Add to Striker's payload:

**From CONTENT_VOICE.md:**
- Banned words list
- Writing mechanics

**From SALES_OUTREACH.md (full):**
- Complete cold email rules (structure, quality checklist, all 3 templates)
- Complete follow-up sequences (all 3 follow-ups with rules)
- Lead nurture email sequence (all 4 emails)
- Sales conversation rules and objection handling

**Striker-specific instructions:**
```
WHEN WRITING COLD EMAILS:
1. Check memory for lead research: search tags ["research", "lead", company_name]
2. If no research exists, use Brave Search to research the company and contact
3. Pick the right email template based on the task context
4. Fill in every specific with REAL data from research. No placeholders. No generic lines.
5. Run cold email quality checklist. Fix any failures.
6. Save each email to /api/mc/content with:
   - platform: "email"
   - content_type: "cold_email" (or "follow_up_1", "follow_up_2", "follow_up_3")
   - tags: [lead_name, company_name, "striker"]
   - title: email subject line
   - content: full email body
   - status: "draft"

WHEN WRITING FOLLOW-UPS:
1. Check memory and content_drops for previous emails to this lead
2. Follow the follow-up sequence rules (new value each time, never repeat pitch)
3. Time follow-ups based on lead score and last contact date

WHEN HANDLING NURTURE SEQUENCES:
1. Check the lead's score and engagement history
2. Use the appropriate nurture email template
3. Personalize with data from the enriched lead profile
```

---

## SECTION 4: CORTEX CRON PAYLOAD (cron-config.ts → buildGlobalCronMessage for cortex)

Cortex does deep research for other agents and the user.

### Add to Cortex's payload:

**From SALES_OUTREACH.md:**
- The complete Lead Enrichment section (Step 1-3, structured profile format)
- Lead scoring criteria

**Cortex-specific instructions:**
```
RESEARCH PROTOCOL:
1. Use Brave Search for initial discovery (company info, news, team)
2. Use Browserbase to visit the company's actual website
3. Extract structured data following the Lead Enrichment template
4. Save to memory with tags ["research", "cortex", company_name]
5. If research is requested by another agent (via task), format it so that agent can use it directly

WHEN RESEARCHING FOR STRIKER:
- Include recommended email template and specific personalization points
- Highlight the strongest hook for outreach (recent news, product launch, pain point)

WHEN RESEARCHING FOR PULSE:
- Include trending angles and competitor content gaps
- Highlight what makes this topic relevant RIGHT NOW

WHEN RESEARCHING FOR SPECTER:
- Include prospect qualification data for lead scoring
- Flag any red flags (company shutting down, layoffs, wrong ICP)
```

---

## SECTION 5: SPECTER CRON PAYLOAD (cron-config.ts → buildGlobalCronMessage for specter)

Specter handles outreach, lead generation, and prospect discovery.

### Add to Specter's payload:

**From SALES_OUTREACH.md:**
- Lead enrichment Step 2 (contact research)
- Lead scoring criteria
- Cross-agent workflow rules

**Specter-specific instructions:**
```
LEAD DISCOVERY PROTOCOL:
1. When tasked with finding leads, use Brave Search to find companies matching the ICP
2. For each company, find the decision-maker (CEO, CTO, Head of Ops, etc.)
3. Research contact details: LinkedIn URL, email if public, recent activity
4. Score each lead using the Lead Scoring Criteria
5. Save each lead to /api/mc/leads with:
   - name, company, title, email, linkedin_url
   - score (1-10)
   - source: "specter_discovery"
   - tags: [industry, score_category]
6. For leads scoring 8+, create a Striker task: "Write cold email to [name] at [company] about [specific pain point]"
7. Save research to memory with tags ["research", "lead", company_name]

LEAD ENRICHMENT PROTOCOL:
1. When a new lead is created (by any source), enrich it
2. Follow Steps 1-3 from the Lead Enrichment section
3. Save the structured profile to memory
4. Update the lead record with enrichment data
5. Trigger Striker if the lead scores 8+
```

---

## SECTION 6: SENTINEL PAYLOAD (no major changes)

Sentinel monitors infrastructure. No content/sales changes needed. But add:

```
AFTER completing monitoring tasks:
- If you detect any agent failures, errors, or API issues:
  POST /api/mc/memory with tags: ["lesson", "sentinel", agent_name]
  text: "ISSUE: [what broke] — IMPACT: [what it affects] — FIX: [recommended action]"
```

---

## SECTION 7: ALL AGENTS — LESSONS SYSTEM

Add this to the END of every agent's cron payload (all 5):

```
LESSONS SYSTEM (MANDATORY):
BEFORE starting any work:
- POST /api/mc/memory/search with query "lesson [your_agent_name]" 
- Read any returned lessons and apply them to avoid repeating mistakes

AFTER completing work, if ANY error or unexpected result occurred:
- POST /api/mc/memory with:
  tags: ["lesson", "[your_agent_name]"]
  text: "LESSON: [what went wrong] — PREVENTION: [how to avoid next time]"

This creates a self-improving system. Each run gets smarter. Each mistake only happens once.
```

---

## SECTION 8: TESTING PROTOCOL

After implementing all changes, test each one:

### Test 1: Chat Content Voice
Go to chat. Type: "Write me a LinkedIn post about why solopreneurs don't need employees to scale"
- PASS if: No emojis, no banned words, has a hook, uses GAP strategy, follows LinkedIn playbook format
- FAIL if: Generic ChatGPT slop, numbered list with headers, emojis, "In today's world..."

### Test 2: Chat Cold Email
Type: "Write a cold email to the CEO of Notion about integrating AI agents into their workspace"
- PASS if: Specific reference to Notion, under 150 words, one CTA, subject line with curiosity gap
- FAIL if: Generic pitch, "I hope this finds you well", over 150 words, multiple CTAs

### Test 3: Chat "Don't Create Task"
Type: "Don't create a task. Write me a Twitter thread about Claude Code vs Cursor"
- PASS if: No task created, thread follows Twitter playbook (6 tweets max, staccato rhythm)
- FAIL if: Task created, or content doesn't follow platform rules

### Test 4: Pulse Content
Create a Pulse task from the task board: "Create a viral Instagram carousel: 5 things AI agents can't do yet"
Fire Pulse manually. Check content_drops.
- PASS if: Carousel follows slide rules (8 words slide 1, 15 words/slide max), no banned words, hook creates pattern interrupt
- FAIL if: Generic content, wrong format, banned words present

### Test 5: Striker Cold Email
Create a Striker task: "Write cold email to Shopify's head of AI about AI checkout optimization"
Fire Striker manually. Check content_drops for platform "email".
- PASS if: Email saved to content_drops, under 150 words, specific to Shopify, one CTA
- FAIL if: No email saved, generic pitch, banned words

### Test 6: Lessons System
After any agent run, check memory for entries with tag "lesson".
- PASS if: Lessons are being created when errors occur
- FAIL if: No lesson entries exist after runs with errors

---

## SECTION 9: IMPLEMENTATION ORDER

1. Create `lib/content-intelligence.ts` with the condensed chat prompt addition
2. Update `chat/route.ts` to import and inject content intelligence into system prompt
3. Update `cron-config.ts` — buildPulseCronMessage with full frameworks
4. Update `cron-config.ts` — buildGlobalCronMessage for Striker with sales playbook
5. Update `cron-config.ts` — buildGlobalCronMessage for Cortex with research protocol
6. Update `cron-config.ts` — buildGlobalCronMessage for Specter with lead discovery/enrichment
7. Update `cron-config.ts` — buildGlobalCronMessage for Sentinel with lessons logging
8. Add lessons system block to ALL 5 agent payloads
9. Push commit with all changes
10. Run cron-fix to recreate all 5 jobs with new payloads
11. Run tests 1-6

## CRITICAL REMINDERS
- Do NOT exceed GPT-4o's context window. Pulse payload will be the largest. If it exceeds 8000 tokens, compress the less critical sections (keep hooks, frameworks, platform rules, banned words at full length; compress examples).
- The chat system prompt addition must be UNDER 800 tokens. Dense and essential only.
- Every agent payload must include the lessons system block at the end.
- Test each change. Do not push untested code.
- After pushing, remind the user to run cron-fix to apply new payloads to the cron jobs.
