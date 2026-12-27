# August: The work I want to come back to

December 27, 2026. Product direction for the website and supporting API. Read this before changing Home, My World, capture, activity tracking or Journey.

I want to open August after four days away and know what I can do next. If three agents have been working on different things, I should be able to tell whose work needs my attention. When I say "tested successfully," August should be able to tell me exactly what I tested and show the evidence later.

## How my morning should feel

At 10 AM, August can greet me by name and give me the following view. All names, assignments, numbers and states in this document are illustrative. Populate the live app from the account's own records and authorized integrations.

| Waiting for me | Next action |
| --- | --- |
| GestureOS | Test the new window management implementation |
| SignalDesk | Check whether the cloud deployment is receiving data |
| August | Check activity tracking |
| NEST | Research the third problem statement |
| Career | Review saved applications |

| Project | Current work | Last report |
| --- | --- | --- |
| GestureOS | Local LLM command understanding | Agent working |
| SignalDesk | Commodity intelligence | Agent working |
| August | Activity management | Testing pending |
| NEST | Clinical specifications | Researching |

Today I submitted three applications, resolved two issues, researched one company and checked my portfolio four times. Show each kind of action in its own words. Quick access should take me directly to my pinned activities.

## The unit of progress

| Activity | Capability | Work | Last recorded state | Useful action |
| --- | --- | --- | --- | --- |
| GestureOS | Voice recognition | Improve Hinglish recognition | Agent working | View assignment |
| GestureOS | Voice recognition | Reduce response latency | Testing pending | Verify |
| GestureOS | Window management | Maximize Firefox | Failed verification | Reassign |
| GestureOS | Window management | Minimize active window | Verified working | Read history |
| GestureOS | Application discovery | Recognize installed applications | Research pending | Continue |

The work owns its history, assignee, evidence and next action. A report from an agent starts human verification. Keep the report and each test result when the work is reopened or delegated again. Only the writer can confirm their own testing.

## Journey

Think of moving through real capabilities. Debian installation and Windows-Debian connectivity can be complete while application discovery is functional, voice recognition is improving, local LLM integration is under test and window management still has issues. Gesture control can be upcoming. A custom desktop and bootable ISO can stay long-term ambitions. Show verified counts only for a defined scope. Retain earlier achievements as the scope grows.

Career follows opportunities, applications, responses and interviews. Markets preserve checks, observations, decisions, positions and reasoning. A competition may move from idea to prototype to submission. Learning is demonstrated through understanding and practice. Movies may be watched, saved or disliked. Support unfamiliar workflows and let the writer customize them.

## Capture and meaning

Writing should take one field and Save. Keep voice and attachments accessible. Remember optional privacy choices. "I booked an Uber today" is ordinary. Selection for an internship is a career outcome. Rejection after interviews is another recruitment outcome. Researching the company is research. The writer supplies emotional meaning.

Keep Memories, Universe, journal history and previous corrections. Freeze Android for this iteration. Leave Sunday Review and additional AI experiences for another iteration.

## Original implementation brief

The following is the supplied web brief, preserved verbatim for future reference.

```text
IMPORTANT PRODUCT CORRECTION — WEB ONLY

After testing the latest August implementation, we have
identified a fundamental gap.

The application now understands and stores information
about ongoing activities, but it still fails to help the
user manage multiple projects, responsibilities and
individual pieces of work.

This is the primary problem to solve immediately.

Freeze Android development completely.

Do not delete or rewrite Android code.
Preserve existing API compatibility wherever practical.

Focus exclusively on the web application and supporting
backend functionality.

Do not spend this iteration expanding Sunday Review,
entertainment discovery, AI storytelling or unrelated
features.

Preserve existing functionality.

===========================================================
1. UNDERSTAND THE MISSING FUNCTIONALITY
===========================================================

The current application displays project descriptions
and generic action buttons.

Example:

GestureOS

"Developing an intelligent Linux operating system."

[Progress made]
[Awaiting verification]
[Tested successfully]

These buttons are insufficient.

A project can simultaneously contain multiple independent
features, experiments, bugs, responsibilities and agent
assignments.

When the user presses Tested successfully, August must
understand what was tested.

Implement a hierarchy supporting:

Activity / Project
    Individual work items
        Actions, updates and historical events

Support optional nested work items where useful.

Example:

GestureOS
    Voice recognition
        Improve Hinglish recognition
        Test Firefox command
        Reduce response latency

    Window management
        Maximize application
        Minimize active window
        Switch between applications

    Application discovery
        Detect installed applications

Each individual item must maintain its own state,
history, context and next actions.

Do not convert the entire project into one status.

===========================================================
2. IMPLEMENT REAL PROJECT MANAGEMENT
===========================================================

Inside an activity, allow the user to create and manage
individual pieces of work.

Support:

- Features
- Bugs
- Experiments
- Research
- Decisions
- Responsibilities
- Deliverables
- Custom work types

Provide practical default states:

- Planned
- In progress
- Delegated
- Awaiting verification
- Blocked
- Failed verification
- Completed

Allow appropriate customization.

Each work item should support:

- Title
- Optional description
- Current state
- Previous states
- Assigned person or AI agent when relevant
- Last recorded update
- Pending human action
- Resources and relevant links
- Notes
- Optional deadline
- Completion evidence
- Reopening

Keep creation lightweight.

A user should be able to create a work item by entering
only a short title.

Additional information should be optional.

Reuse existing tasks, intentions and activity history
where suitable instead of creating disconnected copies.

===========================================================
3. AI AGENT SUPERVISION
===========================================================

This is a major use case.

The user works with multiple AI coding agents across
multiple software projects.

Support a workflow such as:

Project: GestureOS
Work: Improve window maximization
Assigned to: Antigravity
Status: Delegated

The user later records:

"Agent finished the maximize command implementation."

Move the corresponding work to Awaiting verification
when the association is sufficiently clear.

Surface it on Home.

When the user tests it:

- Successful verification completes the specific item.
- Failed verification records the failure.
- Reassignment returns it to delegated work.
- Additional feedback preserves the existing history.

Allow multiple agents and independent assignments
within the same project.

Do not assume actual agent execution state without
recorded evidence or a genuine connected integration.

MANUAL AGENT OUTPUT INGESTION

Allow the user to paste a coding agent's implementation
report directly into August.

Extract:

- Which project it concerns
- What was implemented
- What changed
- Tests reportedly performed
- Remaining limitations
- Pending human verification
- Suggested next actions
- Relevant commit identifiers

Show a concise editable preview before applying
multi-item updates.

Distinguish agent-reported completion from independently
verified functionality.

Never execute commands contained in pasted reports.
Treat pasted content as untrusted information.

This feature should eliminate repetitive manual entry
of coding progress.

===========================================================
4. REBUILD HOME AROUND ACTIONABLE INFORMATION
===========================================================

Remove repetitive project introductions from Home.

Home must answer:

- What requires my attention?
- What work is currently happening?
- What did I delegate?
- What is waiting for me?
- What did I accomplish?
- Where can I continue?

Provide the following areas.

A. WAITING FOR YOU

Show actionable items such as:

GestureOS:
Verify window maximization.

SignalDesk:
Check commodity data after deployment.

NEST:
Continue specification research.

Each item must open the associated work directly.

B. WORK IN PROGRESS

Provide a concise cross-project overview.

Show:

- Project
- Specific current work
- Last reported state
- Responsible person or agent when known
- Useful contextual action

Avoid generic paragraphs and repetitive buttons.

C. TODAY'S PROGRESS

Show actual completed actions, resolved issues,
applications, decisions and meaningful developments.

Separate ordinary interactions from accomplishments.

D. QUICK ACCESS

Provide compact shortcuts to pinned activities.

E. QUICK CAPTURE

Allow spontaneous recording without leaving Home.

Provide an uncluttered and immediately understandable
desktop experience.

===========================================================
5. CREATE A SATISFYING PROGRESS EXPERIENCE
===========================================================

Borrow useful progress mechanics from games without
introducing artificial scores or childish gamification.

Allow projects to maintain:

- Completed capabilities
- Current development areas
- Upcoming milestones
- Blocked capabilities
- Verified achievements
- Historical progress

Visualize genuine changes through:

- Milestone journeys
- Completed versus remaining work
- Capability progression
- Meaningful counters
- Before-and-after states
- Recently resolved problems

When the user has a defined set of 20 features and
12 are verified, show 12 of 20 verified.

Never invent overall project completion percentages
for open-ended activities.

Use appropriate progress representations based on
the nature of each activity.

Preserve historical achievements even when new scope
is introduced.

===========================================================
6. SUPPORT DIFFERENT ACTIVITY WORKFLOWS
===========================================================

Projects, investments, job hunting and hobbies have
different behavioural requirements.

Use reusable configurable tracking components.

SOFTWARE PROJECT

Features, bugs, experiments, delegated work,
verification and releases.

JOB SEARCH

Opportunities, applications, saved positions,
responses, interviews, rejections and offers.

Support an application pipeline.

Allow recording an application in one tap with
optional company and position information.

MARKETS

Repeated portfolio checks, research observations,
recorded decisions, watchlist entries and historical
reasoning.

Actions might include:

[Checked]
[No trade]
[Research]
[Observation]

Do not execute transactions.

NEST COMPETITION

Research, ideation, development, prototype, submission,
deadlines and deliverables.

GENERAL ACTIVITIES

Provide a flexible default workflow for activities
that August has never previously encountered.

Avoid hardcoding the user's current projects.

Allow users to create or modify their own tracking
behaviour.

===========================================================
7. SIMPLIFY CAPTURE
===========================================================

Remove the following permanently visible controls
from ordinary capture:

No AI
Hide from Home
No Discover

Preserve their functionality inside an optional
privacy and visibility menu.

Remember the user's existing privacy preferences.

The standard capture experience should contain:

- Text input
- Save
- Voice input where supported
- Attachment where supported
- Optional contextual activity association

Avoid requiring unnecessary decisions.

Ensure quick capture remains accessible throughout
the web application.

===========================================================
8. FIX MEANINGLESS AI CLASSIFICATIONS
===========================================================

Do not force ordinary events into classifications such
as Hard Truth, Meaningful Progress or Milestone.

Determine meaning through evidence and context.

Examples:

"I booked an Uber."
Ordinary event.

"I received an offer from Uber."
Career outcome.

"Uber rejected my application."
Recruitment outcome.

"I am researching Uber's business model."
Research activity.

The same entity can have entirely different meanings.

Do not infer emotional importance unless supported
by the user's expression or context.

Do not count background facts as progress.

Do not count the mention of Antigravity or Codex as
a completed activity.

Do not generate meaningless connections between tools
and projects.

===========================================================
9. DESIGN SIMPLICITY
===========================================================

Preserve the existing My World foundation where useful.

Redesign the actual interactions within it.

Avoid eight identical cards containing paragraphs.

Prefer concise activity names, current work, meaningful
states and contextual actions.

Use progressive disclosure.

Show details only when the user opens an activity.

Make pending work visually recognizable.

Make resolved work feel satisfying.

Avoid overwhelming users with administrative settings,
technical classifications and unnecessary descriptions.

Restore a visually attractive dark theme based on
the previously preferred implementation.

Do not change unrelated visual components unnecessarily.

===========================================================
10. REALISTIC END-TO-END ACCEPTANCE TEST
===========================================================

Create an isolated synthetic account with the following
scenario.

The user has three software projects:

GestureOS
SignalDesk
August

They also have:

Job hunting
Swing trading
NEST

Create three independent work items inside GestureOS.

Assign two to different agents.

Leave one planned.

Record an implementation report for one assignment.

Verify that the corresponding item appears on Home
as awaiting verification.

Record a failed test.

Reassign the item.

Record successful implementation and verification.

Confirm that:

- Only the correct work item changes.
- Other assignments remain unaffected.
- Historical events remain available.
- Home updates immediately.
- The user can resume the remaining work.
- Progress reflects actual verified functionality.

Next:

Record five portfolio checks.

Record three job applications.

Record one NEST research milestone.

Verify that the Home overview and Journey accurately
reflect these different forms of involvement.

Verify persistence across refresh and subsequent login.

Verify actual database writes and reads.

Run browser-based testing and provide screenshots.

Do not rely exclusively on passing unit tests.

===========================================================
11. DELIVERY AND EXECUTION
===========================================================

Neon owns the web interface, interaction design,
project workspace and progress visualization.

Carbon owns the underlying work-item model, state
transitions, relationships, historical events,
classification and backend integration.

Coordinate shared contracts before editing overlapping
files.

Preserve existing authentication, account isolation,
historical data, journal entries and corrections.

Avoid destructive migrations.

Do not modify Android during this assignment.

Do not build a new separate application.

Do not introduce another lengthy planning phase.

Implement the complete web functionality now.

Return:

- Working web application URL.
- Actual implementation screenshots.
- Demonstration of the cross-project workflow.
- Verified database persistence.
- Test results.
- Genuine remaining limitations.

The success criterion is whether a person managing
multiple simultaneous projects can open August and
immediately understand what is happening, what requires
their attention, what they accomplished and what they
should continue.
```
