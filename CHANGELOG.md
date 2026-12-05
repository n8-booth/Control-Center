# Changelog

All notable changes to Control Centre. Newest first. Each version below can be pasted straight into its GitHub release notes.

## 0.5.0

Groundwork for running Control Centre as your Windows shell.

### Added
- Window previews for every running app, not only apps with several windows. Once one preview is open, moving across the taskbar switches previews quickly.
- Drag taskbar icons left or right to rearrange them, like Windows. The order is remembered, including for pinned apps. Dragging an icon no longer opens the Shelf.
- Middle-click or Shift+click a taskbar icon to open a new window of that app.
- Right-click the closed tab for Show desktop, Search, File Explorer, Task Manager, Customize and Restart Control Centre.
- Show desktop: minimizes every window, and choosing it again brings them all back. Also in the tray menu. It does not depend on File Explorer, so it will keep working in shell mode.
- Search:
  - Arrow keys move through results and Enter opens the highlighted one.
  - Built-in calculator: type a sum like `12*4.5+3` to see the answer, and press Enter to copy it.
  - Type a folder or file path (`C:\Games`, `%appdata%`, `~\Downloads`) to open it, or a website address to go to it.
  - "Run" any command, like the Windows Run box (`cmd`, `notepad`, `control`).
- Multiple monitors: choose which display the panel lives on, under the pen icon (only shown when you have more than one display). The panel follows if displays are added, removed or rearranged.
- Safety nets before shell mode:
  - Ctrl+Alt+Shift+E opens File Explorer from anywhere.
  - Ctrl+Alt+Shift+R restarts Control Centre from anywhere.
  - If the panel ever crashes it reloads itself, and unexpected errors are logged instead of closing the app.
  - The tray menu adds Show desktop, File Explorer, Task Manager and Restart Control Centre.

## 0.4.5

### Added
- Right-click menu on taskbar icons, like Windows:
  - The app's name opens a new window of it (or brings it up, for apps that only allow one).
  - Pin to taskbar / Unpin from taskbar. Pinned apps stay on the taskbar when they aren't running (without the dot underneath), and clicking one launches it.
  - End task closes the app immediately, including its helper processes. For File Explorer it closes its windows instead, so it can't take down the Windows shell.
  - Close window (or Close all windows when there are several).
- The menu works with the arrow keys and Esc, and closes when you click anywhere else.
- Taskbar tooltips and the menu show the app's proper name (for example "Google Chrome" instead of "chrome").

## 0.4.4

### Fixed
- Mouse problems in games. The overlay used to route every mouse movement on the PC through Control Centre (a system-wide mouse hook) so it could pass clicks through its transparent areas, even while the panel was closed. With high-polling gaming mice this could add input lag or make the mouse feel wrong. Now, while the panel is closed, the overlay window is cut down to just the tab, so the rest of the screen is untouched and no mouse hook runs. The hook is only used while the panel is open.
- Control Centre no longer sits on top of full-screen games and apps. When a full-screen game or app is in front, the overlay hides itself completely and the Windows key goes to Windows as normal, so it can't pull you out of the game. It comes back as soon as you leave full screen. Ctrl+Alt+Space still opens it on demand.

### Added
- Settings under the pen icon: "Full-screen games and apps" (Hide Control Centre, or Stay visible) and "Mouse handling" (Lightweight, the new default, or Compatibility, the old behavior, in case the lightweight mode causes problems on your PC).

## 0.4.3

### Added
- The taskbar now appears at the bottom of Search too, with the same previews and click behavior as on Controls.
- Apps that want your attention (for example a new Discord message) flash orange on the taskbar, like on Windows, then stay highlighted until you switch to them.
- The notification dot on the closed tab slowly blinks while you have notifications or an app wants your attention. Hovering the tab tells you which app it is.

### Fixed
- The Windows key sometimes opened the panel and closed it again immediately, so you had to press it twice. A momentary loss of focus right after opening is now ignored (the panel takes focus back instead), and duplicate key events are filtered out. Windows-key events are now written to the log to help track down any remaining cases.

## 0.4.2

### Fixed
- The panel now closes on its own when you move the mouse away from the Search tab. Before, the cursor sitting in the search box kept it open indefinitely. It now only stays open while you are actively typing (or when it is locked). A panel opened with the Windows key also starts closing normally once you have moved the mouse into it and back out.
- App, master, microphone and brightness sliders change the volume live while you drag, instead of only after you let go.
- The panel no longer closes if you drag a slider past its edge.
- Closing a window from the preview animates that card away and the remaining previews slide back to center over the app icon. The preview stays open when the window list refreshes instead of disappearing.

## 0.4.1

### Changed
- Redesigned calendar. The week strip uses round day markers with today highlighted in your accent color and weekends dimmed. Hovering opens a full month view with weekday headers, days from the neighboring months shown faintly, today circled, and the current week highlighted. Use the arrows to move between months, and Today to jump back.
- Buttons and tabs fall back to the Windows system font instead of a serif font if the Rubik font can't load (for example when offline).
- Drives show their name (for example "D: Games") and type (Local, USB, Network), and the Drives card grows to fit however many drives you have.

### Fixed
- Store and built-in Windows app icons (Settings, Calculator, Camera, Snipping Tool, Game Bar, Windows Security, Spotify, Claude and others) are now read directly from each app's package instead of through PowerShell, so they show up in Search, Pinned, Recent and on the taskbar. Apps that failed to get an icon are retried on every launch instead of being remembered as failed.
- Drives that were missing from Stats: every drive letter (A to Z) is checked, and a slow drive such as a sleeping hard disk or a network share is no longer cut off after 1.5 seconds. It appears as soon as it answers, without holding up the others.

## 0.4.0

### Added
- Window previews: when an app has more than one window open, hovering its icon on the Controls taskbar shows a live preview of each window with its title. Click a preview to switch to that window, or use the close button on it. Apps with several windows get a wider indicator under the icon.
- Taskbar clicks now behave like the Windows taskbar: clicking an app brings its last-used window forward, clicking again cycles through its windows, and clicking a single-window app that is already in front minimizes it. The app in front is highlighted.
- Store apps (Settings, Calculator, Photos and others) now appear on the taskbar.
- Windows key: pressing the Windows key on its own opens Control Centre straight to Search with the cursor in the search box. Press it again (or Esc) to close and return to the app you were in. Shortcuts like Win+E and Win+D still work normally. You can switch the Windows key back to the Start menu from the pen icon (Themes).

### Changed
- Much lower idle usage:
  - Clipboard history is event-driven: nothing runs until you actually copy something (it used to check every second).
  - Nothing polls while the panel is closed. Media info is fetched when you hover the tab or open the panel, and the progress clock only runs while visible.
  - The Stats tab stops measuring as soon as the panel closes (it used to keep going in the background if Stats was the last tab).
  - The closed panel is fully hidden from rendering and its contents are released from memory.
  - Battery and network readings use fast native calls instead of WMI queries.
  - Drive checks are asynchronous and can no longer freeze the app on a slow or disconnected network drive.
  - App icons are cached on disk, so they load instantly after the first run and are not rebuilt every launch. The app list refreshes when you open Search instead of on a timer.
  - Notifications are checked every 5 minutes and weather every 30 minutes.
  - Spellcheck is turned off in the panel.

## 0.3.6

### Fixed
- App icons now show for Store and system apps (Snipping Tool, Settings, Calculator, Camera, Game Bar, Windows Security, Spotify, Claude and others). Icons are now fetched the same way the Start menu gets them, and pinned, recent and search results fetch any missing icons when they open instead of waiting for a background pass.

## 0.3.5

### Fixed
- Controls taskbar only lists apps that really have a visible window open. Background helpers and apps hidden in the tray (for example Razer, Steam or Discord when closed to the tray) no longer show up. Icons keep a steady order.
- Night light now uses Windows' screen color effect (the same mechanism as the Magnifier) instead of the old gamma method that many displays ignore. It applies to all screens, and is cleared when you turn it off or quit.
- Per-app volume is now reliable: sliders control the whole app (all of its audio sessions, such as every Chrome tab or Discord and Spotify helper process) by app, instead of a single process that could be the wrong one.

### Added
- Search shows your recently used apps as soon as it opens, including apps you launched outside Control Centre (read from Windows' own launch history), plus anything you open from here. Pinned apps stay on top.

## 0.3.4

### Fixed
- Taskbar focus again: windows no longer flash orange instead of coming forward, and the app picks the app's real main window (not a hidden or tool window) and never moves or resizes it.

## 0.3.3

### Fixed
- Clicking an app on the Controls taskbar now just brings its window to the front. Before, it forced every window to restore, which resized and moved maximized windows. It now only restores a window if it was minimized, and keeps its size and position.

## 0.3.2

### Added
- The collapsed tab now shows the time and a short date (for example `3:07 PM 11/29`) before anything is open. It fades out when you hover. On the left and right edges the text runs sideways.
- Album art: the hover popup and the media card on Controls show the cover or thumbnail of what is playing (Spotify, YouTube in a browser, and other players that share artwork with Windows). Falls back to a colored placeholder when no artwork is provided.

### Changed
- The notification dot on the tab moved to the left end so it does not cover the time.
- The clock now updates once a minute, right on the minute, instead of on a timer.

## 0.3.1

### Added
- Panel position: choose Top, Bottom, Left or Right, plus alignment along that edge, from the pen icon (Themes). The tab, panel, animations and overlay window all move together, and the choice is remembered.
- Opening by scroll follows the edge: scroll up at the bottom, down at the top, either way on the sides.

### Changed
- Volume tab: every app is now its own card with a full-width, taller slider, two to a row. Master and microphone sliders are taller too.
- Themes view is now two columns. The wallpaper picker is hidden in the installed app (your real wallpaper shows); Reset theme stays.

### Fixed
- Today: hovering "This week" now shows the full month grid and expands far enough to show six-row months.
- Slider percentage labels were hard to read on the colored fill.

## 0.3.0

### Added
- Controls tiles are real: Wi-Fi and Bluetooth switch the actual radios (Wi-Fi tile shows your network name), Dark mode changes the Windows light/dark setting, Audio mutes and unmutes and shows your default speaker, and Night light warms the screen (our own implementation; resets when turned off or when you quit).
- The Tray tab is back as a placeholder until Control Centre becomes the Windows shell.
- Stats paints instantly: the layout and last known values appear right away, then update.

### Changed
- Much lower resource use: one resident PowerShell helper replaces many short-lived processes (volume, brightness, media, running apps, app search, network, battery, GPU).
- Removed the `systeminformation` and `loudness` dependencies. CPU, memory and drives are read directly.
- Volume and brightness sync, running-app checks and the progress clock only run while the panel is open. Media state is checked every 20 seconds when closed and on hover. Clipboard is checked once a second and does not re-decode large images.
- Notifications are checked every 2 minutes, weather every 15 minutes, app index every 30 minutes.

### Removed
- `media.ps1` (merged into the resident helper).

### Notes
- CPU temperature often shows "n/a" because Windows hides it from regular apps.

## 0.2.0

### Added
- Stats: a Drives card listing every drive with how full it is and free space.
- Stats: hover any card to see what is using it (top apps for CPU and memory, adapter details for GPU and network, health and cycles for battery).
- Today: each panel expands over its neighbors on hover with more detail (full date and time zone, weather details, month calendar, written forecast).
- Today: notifications can be cleared individually and show where they came from. Sources are real: Windows Update needing a restart, low battery, and nearly full drives.
- Shelf: large squares with previews. Shows what you copy (text, images, copied files), recent downloads, and files you drop on it. Drag files and images out into other apps. Copied history stays in memory only and skips password managers.
- Search and Apps are now one tab: pinned apps, recent apps, and search, all with real app icons. Pin from the hover pin icon or right-click.
- Real weather: location from your IP (ipwho.is) and forecast from Open-Meteo.

### Changed
- Previous, play, pause and next are clean icons instead of emoji.
- Everything starts empty on first launch: no sample to-dos, notifications, shelf items, running apps, player, weather or Wi-Fi name.

### Removed
- The Apps tab (merged into Search) and, temporarily, the Tray tab.

## 0.1.2

### Added
- Volume: real per-app volume sliders, output devices listed by their Windows names (click to make default), and a microphone section with volume and mute.
- Accessibility: Narrator, Magnifier, On-screen keyboard and Live captions start and stop for real. High contrast, Sticky keys and Mono audio change the Windows setting. Text size opens Windows settings.
- Search: every installed app (including Store apps), Windows settings pages, Task Manager, Device Manager, and the web.
- A resident PowerShell helper (`host.ps1`). If something misbehaves, the log is at `%APPDATA%\Control Centre\host.log`.

### Fixed
- Brightness did nothing because of a wrong command. It now works on laptop screens (not external monitors).

## 0.1.1

### Added
- Controls taskbar shows the real icons of your open apps.
- Real now-playing info from Windows media controls. When nothing is playing, the hover popup shows time, date and weather instead.

### Changed
- The panel closes faster once the mouse leaves it (about 40 pixels, quarter of a second).
- Stats tab is taller so its content fits without scrolling.

### Fixed
- Battery showed "On battery" when plugged in. It now shows "Plugged in" or "Charging".
- Removed scroll bars throughout the panel.

## 0.1.0

First desktop version.

### Added
- Windows overlay built with Electron: transparent, always-on-top, bottom-center, with click-through so your desktop stays usable.
- Tray icon with Toggle, Start with Windows, and Quit. Ctrl+Alt+Space toggles the panel.
- Panel with Search, Controls, Volume, Today, Stats, Shelf, Apps and Tray tabs, a notch that opens it, pen (Themes) and lock buttons, clock, and a Power button.
- Real actions: volume and mute, media keys, live CPU/GPU/memory/disk/network/battery stats, running apps (click to focus), Task Manager and quick actions, Windows settings pages, Cast and Project, and Lock/Sleep/Hibernate/Sign out/Shut down/Restart.
- Automatic laptop detection.
- Installer build via electron-builder and a GitHub Actions workflow that builds the setup `.exe` and attaches it to a release.

### Known issues
- Brightness did not work in this version (fixed in 0.1.2).
- Unsigned installer: Windows SmartScreen shows a warning ("More info", then "Run anyway").
