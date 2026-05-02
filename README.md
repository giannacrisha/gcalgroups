# Google Calendar Groups

A Chrome extension that lets you organize your Google Calendar calendars into named, collapsible groups — and toggle their visibility all at once.

## Features

- Create named groups of calendars
- Show or hide all calendars in a group with one click
- Collapse/expand groups to keep your sidebar tidy
- Edit or delete groups at any time
- Groups sync across devices via Chrome Sync

## Installation

This extension is not on the Chrome Web Store. Install it manually in a few steps:

1. **Download** — Clone or download this repository to your computer
   ```
   git clone https://github.com/giannacrisha/gcalgroups.git
   ```

2. **Open Chrome extensions** — In Chrome, navigate to `chrome://extensions`

3. **Enable Developer Mode** — Toggle the **Developer mode** switch in the top-right corner

4. **Load the extension** — Click **Load unpacked**, then select the folder you cloned/downloaded

5. The **Calendar Groups** icon will appear in your Chrome toolbar

## Usage

### Creating a group

1. Open [Google Calendar](https://calendar.google.com)
2. In the left sidebar, click **Add calendar group**
3. Enter a name for the group (e.g. "Work" or "Personal")
4. Check the calendars you want to include
5. Click **Create**

### Toggling group visibility

Click the **eye icon** next to a group name to show or hide all calendars in that group at once.

### Editing a group

Hover over a group header and click the **edit icon** to rename the group or change which calendars belong to it.

### Removing a calendar from a group

Expand the group, then click the **✕** button next to any calendar to remove it from the group. The calendar itself is not affected in Google Calendar.

### Deleting a group

Hover over a group header and click the **delete icon**, or open the edit modal and click **Delete**.

### Viewing your groups

Click the **Calendar Groups** icon in the Chrome toolbar to see a summary of all your groups and how many calendars each one contains.

## Permissions

| Permission | Reason |
|---|---|
| `storage` | Save and sync your group configuration |
| `calendar.google.com` | Read calendar names and colors from the sidebar |

No data is collected, transmitted, or shared. All configuration is stored locally via `chrome.storage.sync`. See [privacy.html](privacy.html) for the full privacy policy.

## Requirements

- Google Chrome (or any Chromium-based browser)
- A Google account with Google Calendar
