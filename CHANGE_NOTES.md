# Daylight: Change Notes

- **Date:** 2026-12-31
- **Requested by:** weijun
- **Changed by:** AI assistant
- **Reviewed by:** Pending
- **Before changes:** Git commit `6bf9c3a`
- **After changes:** The Git commit right after `6bf9c3a`

To trace a change, search the project (Ctrl+Shift+F) for its Change ID. You will find its row below and each tagged place in the code.

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-01 | #1 | Bug fix | A failed forecast refresh keeps the old data and shows "Couldn't refresh" with a Retry button. The data is cleared only when the city changes. Only the newest request is used. An empty reply counts as a failure. | [app.js](./app.js) | Tested |
| CHG-20261231-02 | #2 | Bug fix | After midnight, "today" moves to the new day and the forecast reloads. A day you picked stays selected. The date is checked every minute and when the tab is shown. | [app.js](./app.js) | Tested |
| CHG-20261231-03 | #3 | Bug fix | Heat warning on hot, wet days. Separate wording for drizzle. Hooded-jacket tip only when rain is possible. Fog is checked before the cold tip. | [app.js](./app.js) | Tested |
| CHG-20261231-04 | #4 | Bug fix | Keyboard focus is kept after selecting, saving, ticking, deleting, retrying, background refreshes and closing the entry dialog. | [app.js](./app.js), [agenda.js](./agenda.js), [editor.js](./editor.js) | Tested |
| CHG-20261231-05 | #6 | Bug fix | Month arrows keep the same day number, limited to the month's last day. | [app.js](./app.js) | Tested |
| CHG-20261231-06 | #8 | Bug fix | The landscape art no longer stretches. | [style.css](./style.css) | Tested |
| CHG-20261231-07 | #9 | Usability | The large temperature is labelled "Daily high". The repeated "High" is removed. | [app.js](./app.js), [style.css](./style.css) | Tested |
| CHG-20261231-08 | #10 | Accessibility | Darker text for dates outside the month (contrast about 2.2:1 to 4.6:1). | [style.css](./style.css) | Tested |
| CHG-20261231-09 | #11 | Accessibility | Arrow keys move between days, with one tab stop. Dates are read in full and today is marked for screen readers. | [app.js](./app.js) | Tested |
| CHG-20261231-10 | #12 | Accessibility | Both dialogs have names for screen readers. | [index.html](./index.html) | Tested |
| CHG-20261231-11 | #13 | Usability | On phones, the calendar shows the weather icon above a 12px temperature. | [style.css](./style.css) | Tested |

**Status:** tested in the built-in browser. Not tested: the Escape key on dialogs (the test browser ignores it) and a real screen reader.

## Phase 1, Chat 03: Travel and preparation engine

- **Before changes:** Git commit `bb8bba2`
- **After changes:** The Git commit that names these IDs in its message
- **Change IDs:** numbers starting with 3 belong to Chat 03, so they don't clash with other chats

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-301 | Part A | New feature | Calculates when to leave and when to start preparing, including across midnight. Defaults: travel 0, preparation 15, buffer 10 minutes. | [travel.js](./travel.js) | Tested |
| CHG-20261231-302 | Part B | New feature | Builds the Google Maps traffic link for a city. | [travel.js](./travel.js) | Tested |
| CHG-20261231-303 | Part C | New feature | Builds the Google Maps driving route link for a destination. | [travel.js](./travel.js) | Tested |

**Status:** tested with [travel.test.html](./travel.test.html). Not yet connected to the app's screens.

## Phase 1, Chat 00: Foundation

- **Before changes:** Git commit `2fee4d3`
- **After changes:** The Git commit that names these IDs in its message
- **Change IDs:** numbers starting with 0 belong to Chat 00

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-001 | Task 7 | Restructure | Storage, the agenda and the entry editor moved out of app.js. The app behaves and looks the same. | [app.js](./app.js), [core.js](./core.js), [agenda.js](./agenda.js), [editor.js](./editor.js) | Tested |
| CHG-20261231-002 | Tasks 2, 3, 5, 9 | Foundation | Task fields with defaults, date and time-zone rules, Plan A and B selection, repeat rules kept apart from entries, and one safe save for several records. | [core.js](./core.js) | Tested |
| CHG-20261231-003 | Task 4 | Bug fix | Editing an entry keeps the fields the form doesn't show, also in "Save as new". Before, they were lost. | [editor.js](./editor.js) | Tested |
| CHG-20261231-004 | Task 6 | Foundation | Places for the other chats to connect: placeholder scripts and stylesheets, empty spots on the page, agenda lines, calendar marks, redraw and every-minute events. The page now loads the travel engine. | [index.html](./index.html), [app.js](./app.js), [agenda.js](./agenda.js), [agenda.css](./agenda.css), [recurrence.js](./recurrence.js), [travel-ui.js](./travel-ui.js), [planb.js](./planb.js), [backup.js](./backup.js) | Tested |

**Status:** tested in the built-in browser with a faked forecast. Old and new builds gave the same screens and saved data, with identical screenshots at 1280, 900 and 375 px. Not tested: a real phone and a real screen reader.

## Phase 1, Chat 01: Task editor and checklists

- **Before changes:** Git commit `e01422b`
- **After changes:** Git commit `3f8c26b`
- **Change IDs:** numbers starting with 1 belong to Chat 01

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-101 | Checklist | New feature | Checklist editor, reusable for Plan B: add, edit, remove, reorder and tick steps, with a count such as 2/4 completed. Cancelling changes nothing. On narrow screens the step buttons move below the text. | [checklist.js](./checklist.js), [index.html](./index.html), [style.css](./style.css) | Tested |
| CHG-20261231-102 | Editor | New feature | Optional task sections: start time, deadline, priority, checklist and repeat. A new task shows them closed and notes don't show them. A section opens when it holds something or stops a save. | [editor.js](./editor.js), [index.html](./index.html), [style.css](./style.css) | Tested |
| CHG-20261231-103 | Integration | Foundation | Other chats can add task fields to the editor through the events daylight:editor-open and daylight:editor-save. | [editor.js](./editor.js), [index.html](./index.html) | Tested with a stand-in module |

**Status:** tested in the built-in browser. The repeat choice works now that Chat 02's engine is merged. Not tested: a real phone, a screen reader and the Escape key.

## Phase 1, Chat 02: Recurrence engine

- **Before changes:** Git commit `e01422b`
- **After changes:** Git commit `2204bbc`
- **Change IDs:** numbers starting with 2 belong to Chat 02

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-201 | Recurrence | New feature | Daily, weekly and monthly repeats. A repeat is one rule, and future dates are worked out when shown, not stored. Each date has its own checklist, and monthly repeats use the last day of short months. | [recurrence.js](./recurrence.js), [recurrence.test.html](./recurrence.test.html) | Tested |
| CHG-20261231-202 | Recurrence | New feature | Repeats that are due (today, or up to a year back) are saved as ordinary tasks, once, also after a refresh or with two tabs open. | [recurrence.js](./recurrence.js) | Tested |
| CHG-20261231-203 | Recurrence | New feature | Editing "this and future ones" splits the repeat. Completed tasks are kept as they were. | [recurrence.js](./recurrence.js) | Tested |
| CHG-20261231-204 | Recurrence | New feature | Asks "this one only" or "this and future ones" when a repeating task is edited or deleted. | [recurrence.js](./recurrence.js) | Tested |

**Status:** tested with [recurrence.test.html](./recurrence.test.html). Chat 02 added no notes, so this section was written during integration.

## Phase 1, Chat 04: Hourly weather engine

- **Before changes:** Git commit `e01422b`
- **After changes:** Git commit `9113dbe`
- **Change IDs:** numbers starting with 4 belong to Chat 04

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-401 | Hourly rain | New feature | Rain chance for a timed activity at any saved place and time zone. The city forecast request now includes hourly data, and other places are requested only when needed. Missing data is reported as unavailable, not 0%. Nothing new on screen yet. | [rain-forecast.js](./rain-forecast.js), [app.js](./app.js), [index.html](./index.html) | Tested |

**Status:** tested in Edge with live and simulated Open-Meteo replies. Not tested: other browsers.

## Phase 1, Chat 00: Integration of the first wave

- **Before changes:** Git commit `e01422b` plus `9113dbe` (Chat 04), `3f8c26b` (Chat 01) and `2204bbc` (Chat 02)
- **After changes:** The Git commit that names these IDs in its message

| Change ID | Review item | Type | Change | Files | Status |
|---|---|---|---|---|---|
| CHG-20261231-005 | Integration | Bug fix | Deleting a repeating task asks one question instead of two. | [editor.js](./editor.js) | Tested |
| CHG-20261231-006 | Integration | Bug fix | A repeating task moved past its last day can be edited again. | [editor.js](./editor.js) | Tested |
| CHG-20261231-007 | Integration | Bug fix | The editor shows the task's own date, so editing it from another day's list doesn't move it. | [editor.js](./editor.js) | Tested |
| CHG-20261231-008 | Integration | Cleanup | The editor and the recurrence engine now save tasks with the same code. | [core.js](./core.js), [recurrence.js](./recurrence.js) | Tested |

**Status:** tested in the built-in browser with a faked forecast. Not tested: a real phone, a screen reader and the Escape key.
