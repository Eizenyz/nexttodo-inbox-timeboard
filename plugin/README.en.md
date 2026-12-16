# Inbox Timeboard 1.27.0

The journal opens with logged time for the selected day, its 24-hour timeline and up to three chronological intervals. Expand to see every interval; the month, insights, budgets and planned-vs-actual views remain available. The active mobile focus page keeps the task, timer, pause and quick note in view. Return to the journal without stopping the timer.

Research notes can store one material pointer for a linked task, separate from the next-session hint. Copy a DOI, Obsidian reference or local path as text. A plain HTTP(S) URL opens only after confirmation. Pointers do not appear in the focus CSV. No new permissions or system-notification changes.

The foreground completion dialog prioritizes recorded duration, task and a user-selected break. More actions keeps round extension, starting the next round, outcomes and progress. Timeline markers show the exact task and time on hover; keyboard and touch can select an interval, including tightly packed entries via the range picker. Hover tips disappear after five seconds without pointer movement if the host does not report mouse exit. No background window activation or new permissions.

Choose a duration, name a routine and set short and long breaks. Start each round explicitly. Stop an older timer and back up before updating. New options include interruption labels, optional post-session notes and rating, daily plan snapshots, task-matched timelines, project and round budgets, a quadrant board and hourly heatmap. The optional Codex handoff uses manually copied aggregates, never automatic submission.

## Earlier features

The new notify permission enables local timer alerts on supported hosts. Web uses a foreground dialog only. Test the device notification before relying on it. Daily goal defaults to four verified countdowns. Insights compares all-time task budgets with elapsed time, and groups time by current folder and assigned quadrant. Refresh the snapshot manually. Select a date to change the annual chart.

Use Focus view for a larger timer, Pick up for a new round on an open task, and Month for intensity, weekly totals within the month and top three by duration. Update the same installed Inbox Timeboard with Update from file; do not uninstall. Open Planner Focus Journal → Month and tap a date for individual daily records. The upper number in each day cell is logged minutes; the lower number is currently visible scheduled minutes. Planned time includes only valid timed blocks visible in the planner, with duplicate native shadows and overlaps counted once. The comparison uses the current plan, not a past snapshot, and compares time on the clock, not task completion. It omits inside/outside when an identifiable input is unavailable.

Choose 25, 50, custom 1–180 minutes, or count up. Extend a finished unarchived countdown for five minutes without counting the gap. Stop a count-up round manually; pauses and breaks are not counted. Old timers outside this plugin retain their own data and are not merged. No task/habit writes, automatic break, new network permissions, guaranteed lock-screen alarms or atomic cross-device locking.


## Manual entries and CSV

Open a specific day and choose Add past focus. Enter one known past interval in Beijing time and optionally link a task. Split at breaks or midnight. Manual entries add time, not completed timer rounds. At the bottom, Manual entries lets you correct, undo, withdraw or restore a manual entry. Validation refuses overlap or future timestamps; touching endpoints are allowed. Native task data and original timer records are not edited. Unknown saves are not retried; concurrent conflicting versions are retained and excluded pending review.

Filter intervals in the chosen day or month, then open CSV preview. It contains computed intervals, not a raw backup. Filtered details never redefine the report totals or reattribute overlaps. CSV uses UTF-8, leaves task names and IDs out by default, and allows currently visible task titles as an explicit option. Select the text and copy using the system, then save as a .csv file; the plugin does not auto-download or write the clipboard.


## Month and quick entry

The Day/Month switch belongs to this plugin. Monday-first months show date-only plans, planned time blocks and real deadlines; select a date to view full detail. Changing the view writes nothing. The Inbox add bar shows the task's native destination folder and can create an optional deadline, blank unless explicitly selected.

## Plan without rescheduling the original

- Today combines active tasks starting or due that day with your chosen tasks, once per ID. The standalone plan spans projects; a folder view scopes the left plan to its subtree. The right pane includes visible projects.
- Choose Do today or drop on Any time for a date-only plan. Drag onto the grid for a 30-minute block, snapped to 15 minutes. Drag a block to move just that block, or resize its bottom edge. Ctrl-drag (Command also works on Mac) to add a plugin segment to the same task. Click Add another segment in the clock dialog to choose a start on any day while keeping the original duration. A copy cannot run past 24:00 or start at the same time as another block for that task. Click a clock or teal plan block to edit without dragging. Blank start or Date only preserves the day without a time. Blank end defaults to 30 minutes; use 00:00 for midnight. Escape cancels. Remove clears the plugin plan, not the task.
- In native mode, move a native block to another future time that day to move the same original. A real same-day start and timed deadline can form a dashed lavender Task interval; different-day endpoints never fill the days between. An exact native-and-plugin match is one segment for progress. Start points, date-only plans and deadline markers do not occupy time. Overlaps are advisory; touching endpoints do not conflict. Expand the deadline summary for the selected date. Flagged blocks are not listed twice.
- Move unfinished plans manually from yesterday or earlier. Moving a plan retains its duration and leaves its siblings untouched. Remove this block removes the selected block only. Use the block count on a task to choose an active/upcoming block and show it. A copy leaves your selected day as-is; use Show block in the success message to jump to the exact new block. Task counts are per original task; completed tasks and their blocks are hidden. Undo restores one previous plan value while the page stays open. A changed plan key is checked before writing. The host has no atomic compare-and-set, so avoid simultaneous edits.
- Old date-only plans are read as-is. Native fields set in older versions are not undone or migrated. To change them, click a task title or Open original task. Plugin plans never change native starts, deadlines, status or reminders, nor do they appear as new native calendar events.

## Native-first scheduling

An eligible first new future schedule now uses the task's real start and deadline (or just a deadline date for a date-only plan). No extra time block is saved for that slot. Edit its native dates in NextTodo; the plugin reads them directly. Tap Plugin only to keep new schedules internal. Existing native dates, previous plugin plans, copies, rescheduling and past times are never written automatically. If native writing is refused, the plan stays in the plugin. If unconfirmed, Check and keep verifies first to avoid a duplicate. Undo native changes from NextTodo's Change history.

## Optional manual native calendar write

From a saved plan's clock editor, choose Write to native calendar. A date-only plan writes a real deadline date. A timed plan can write both start and real deadline or the deadline alone. A newly set start makes the task wait until that time. Existing nonmatching times and relative or recurring due rules are never overwritten; midnight written as 24:00 is not supported. Original reminders and all plugin slots remain. NextTodo's calendar is anchored to due dates and displays timed ranges in half-hour rows while retaining exact task times.

## Access and checks

The existing write permission supports creating a new native task explicitly by typing a title and pressing Enter. Planning uses plugin storage only: the original plan:<task ID> value is unmodified until edited; additional blocks use slot:<task ID>:<block ID>, local HH:mm. NextTodo may sync these. No third-party service, external calendars or background process. Existing restrictions on read-only, recurring, paused and special deadline records remain.

Node 22.12+: npm ci --ignore-scripts, npm run build, npm run check -- --strict, npm test. Tests use an isolated synthetic bridge.

**1.8.1:** In native mode, moving a single verified past-only fallback to a future hour can use the original task directly. Old plans have no provenance and stay manual; use “Write to native calendar” in the slot editor. If a write is uncertain, the old slot is retained and “Check native calendar” reads only; it never retries the native write.

**1.8.2 phone layout:** Open Schedule without dragging. Shortcuts fill the existing editor without saving; the next quarter-hour suggestion lasts 30 minutes and does not imply availability. After saving, Show block / View day jumps to that item in the plugin. The native date rules are unchanged.

**1.8.3:** The task list no longer loses keyboard focus when the window narrows. Phone scheduling behavior is unchanged.

**1.8.4:** Phone layout uses separate Tasks and Schedule panes; today starts near now, switching back restores the scroll position, and Show block / View day opens Schedule. Desktop remains side-by-side.

**Desktop native scheduling:** In native mode, ordinary drag adjusts the same native task and its real deadline. Use the native calendar or original task to change days. Version 1.9.0's Ctrl-copy behavior was replaced; no existing tasks were removed. Unknown results are checked without retrying. Undo native changes in Settings → Change history.

**1.10.0 replaces Ctrl-copy with segmentation:** Ctrl-drag adds a private plugin segment to the same task. Real copies are made from the original NextTodo task. Open the segment-progress button to mark individual segments or add another. Progress counts scheduled ranges on the chosen local day, preserves removed segment marks on their old day, and does not change native completion until you mark the last of all current segments; existing reminders and dependencies are kept. No daily segments are generated automatically.

**1.11.1:** Explicitly checking the last of all scheduled segments can complete the original task. Previously checked tasks are not completed on upgrade. Recurring tasks only complete the verified current occurrence. Finishing focus or rest does not mark a segment or complete a task. Native change history can undo completion without clearing segment marks.
### 1.15.0

Capture a one-line idea without pausing from any of the three timer entry points. Ideas remain with the round and show in the journal on the Beijing date on which they were recorded. The optional continuation hint is explicitly saved and attached to the original task, not its title. Saving a blank hint clears it. No ideas or hints are included in CSV, and neither is shared with other plugins or notebook apps.

From the daily journal, archived timer rounds that can be uniquely verified can be excluded and restored wholesale, including any cross-midnight portion. This affects totals and CSV without deleting or rewriting raw timing. The most recent round is not archived until the next starts. Restore recomputes overlap by union; the original record is never edited. Updates preserve this plugin's existing data, and do not migrate independent timer apps or add automated habits.

### 1.16.0 Quick rail and private captures

The planner and journal expose a pinned, page-local control while focusing or paused. Capture a line without stopping, or open the full timer. Browse the latest notes for the same task or search verified note text over 7 or 30 Beijing days. An existing continuation hint needs explicit confirmation before replacement. Notes are omitted from CSV.

After a round has ended, a capture can be turned into one original NextTodo task. The plugin checks for a single writable private Inbox and asks for explicit confirmation with the destination and title. It does not choose a date, schedule a reminder, or edit the note and timer. No failure-triggered automatic retry; check the Inbox if a save could not be confirmed. Use File Update on the existing Inbox Timeboard plugin.

### 1.17.0 Capture and review

Capture without pausing. Once a round ends the planner and journal may show a quiet seven-day review count; nothing opens automatically. Review, keep for reference, link a confirmed native task, or use a confirmed continuation hint. Returning a note to review does not delete or undo native work. All notes remain available under All notes, searchable over 7 or 30 days.

The journal groups date and filter/export controls. Short intervals retain their real widths and exact start and end, with a keyboard/touch link to the original interval. A separate optional result records what happened in a completed research round; it never changes timer values or CSV. Use File Update with the same Inbox Timeboard identity.



### 1.25.0 Foreground expiry and interval details

Preview the in-app popup separately from the optional existing system test notification. A real foreground countdown ends with a verified, one-time in-app popup; old, manually ended, paused or hidden timers are not replayed. Editing can defer the modal; an unsaved capture remains selectable without being saved automatically. This plugin cannot raise the NextTodo window over other applications or bypass Do Not Disturb.

Select any displayed interval by click, keyboard, or the range dropdown, and read its exact start, end and task attribution. Very short periods keep their true proportions. Plan vs actual, stored snapshots, routines, and budgets remain available with their existing data. No permission changes.
