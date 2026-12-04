# CodeDesk

CodeDesk is an optional interface for web and desktop. Instead of a full-width thread, it shows your work as a small pixel-art office: each project is a room, and each thread is a character at a desk. Open a thread and it appears in a glass window over the office; close it to go back to the office.

## Turn it on

Open **Settings → CodeDesk → Interface** and choose **CodeDesk**, or run **Switch to CodeDesk** from the command palette. Run **Switch to Classic interface** to go back. The choice, your team, and your office are saved per device or browser.

## The thread window

Drag the bar at the top of the window to move it, and drag an edge or a corner to resize it. Double-click the bar to put it back where it started. The window keeps its place and size on this device, and stays where it is when you open another thread or send the first message of a new one. Close it with **✕**, or press `Escape` while the composer is not focused.

Under its bar, a strip shows the thread at a glance: who handles it and its state, its branch and pull request, how full its context is, its uncommitted changes (click them to open the diff), the machine it runs on when you use several, its folder with a copy button, and its subagents (click to list them).

To show threads beside the office instead, choose **Side panel** in **Settings → CodeDesk → Thread display**.

The thread list floats over the office the same way, in its own glass window on the left. Move, resize and reset it like the thread window; close it with **✕** and bring it back with the sidebar button in the top-left corner or its shortcut. Pressing either window brings it in front of the other. To dock the list as in Classic, choose **Side panel** in **Settings → CodeDesk → Sidebar display**. On a narrow screen the list keeps its usual drawer.

## Read the office

- **Rooms** are projects with recent threads. Click a room to zoom in; press `Escape` to zoom out. Right-click a room to pin it or pick its ambiance, and run **CodeDesk: Show pinned rooms only** to hide the rest.
- **Characters** are threads from the last 24 hours. A character typing at its desk is working; a bubble shows when it finished (✓) or hit an error (✗). Characters doze off when their thread has been quiet for a while. Click a character to open its thread, and click it again to close it; clicking the open thread in the thread list closes it too.
- **Empty desks** start a new thread in their room's project when you click them, from all rooms or zoomed in.
- **Home** is your own room in the middle, where your character and your pet live. Click the pet to pet it.
- **Your character** sits at your desk at home. Zoom into a room and click the floor to walk there, or a couch, bed or bean bag to sit on it. In other rooms it comes in through the door; click the door to walk out and back to all rooms.
- **Your PC** at home toggles the terminal of the open thread, or opens your most recent thread with its terminal. Right-click it to start a new thread instead.
- **Wall clocks** show the time when you click them.
- **Wall boards** in project rooms open the board on that room's project, when the board is turned on.

## The toolbar

The bar over the office takes you around without leaving it:

- **Global view** shows every room, **Break room** zooms into the lounge, and **Board** opens the board when it is turned on.
- **All rooms** and **Pinned rooms** choose which rooms the global view shows.
- The **radio** plays live lo-fi stations: play, skip to the next station, and set the volume. In the desktop app on Windows and macOS, the small menu at its start can switch it to **Spotify** or **Music**, which it then controls instead. Open the app first, and on macOS allow T3 Code to control it when asked. The station, volume, and source are saved per device.
- On the right: the **Search** field opens the command palette. The rings show how much of your usage limits you have spent, with a tick where even spending would be; click them to open Usage. **Team** opens the team editor over the office, **Updates** appears when an app update is ready or a provider CLI has a newer version, and the last button opens Settings.

To rearrange the toolbar, point at a block and drag the grip at its corner anywhere over the office, or drag its bottom-right corner to resize it. With the keyboard, focus the grip and use the arrow keys to move it, or Shift and the arrow keys to resize it. Double-click a grip to put that block back. To put them all back, right-click a grip and choose **Reset toolbar layout**, or run **CodeDesk: Reset toolbar layout**. The layout is saved per device.

## Your team

Threads show strangers until you add people: choose **Edit team** in **Settings → CodeDesk → Team**, or run **CodeDesk: Team** from the command palette. Each thread takes a free team member; right-click a character to assign someone else. The name of whoever handles a thread also shows in the thread list and in the thread's header while the office is open. Mark one member as yourself to put them at home. Add a birthday and they get a party on the day.

Use **Export** and **Import** to copy a team to another device. Imported members join the end of your team. To bring your OpenSpace team, import `crew.json` from the `.open-space` folder of your home folder; members whose name is already in your team are skipped.

## Festivals and office life

Rooms and the team dress up for festivals and birthdays. Turn this off with **Settings → CodeDesk → Events → Festivals**. **Try a festival** and **Try an hour** preview a look until the app is reloaded; nothing is saved.

With **Office life** on, free team members drop by the rooms to chat. **Hide names** shows a character's name only while the pointer is on it.

## Keyboard and motion

Press `Tab` to move through the characters, the pet, and the rooms; the focused one is outlined in the office. Press `Enter` to open it.

The office animates at a low frame rate and stops while it is hidden. With your system's reduced motion setting on, it stays still.
