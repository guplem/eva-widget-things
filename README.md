# Things

> **Eva replaces this widget.** Things now live inside Eva, as files in the vault, and her home page shows the session. Eva no longer gives a widget the task app data, so this widget shows nothing on a current Eva. This repository stays as a record.

A widget for [Eva](https://github.com/guplem/eva)'s home page. It shows your day in [Things](https://github.com/guplem/Things): the Thing that you do now, the one that Things would pick next, the Things that are ready to do, and the time left in your session. A Thing is anything to do: a task, a habit, a reminder, an idea, or something to enjoy.

The widget only reads Things. It saves one choice of its own, in Eva: how you sort the ready Things. Each name opens the Thing in the Things web app, in a new tab.

**Demo:** https://guplem.github.io/eva-widget-things/

| Light                                                       | Dark                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![The widget in the light theme](docs/screenshot-light.png) | ![The widget in the dark theme](docs/screenshot-dark.png) |

The demo shows the invented example of [`example/task-app.json`](example/task-app.json), moved to the present time.

## What it shows

- **Now:** the active Thing, with how long it has been active, its group, its importance and its duration.
- **Next:** the Thing that Things would pick now, when it is not the active one. When there is none, the widget says why: no time is left in your session, or nothing can be done now, and when the next Thing becomes available.
- **Ready:** the first Things that are ready to do, with "and N more". A menu sorts them:
  - **Best first**, the default: the Thing that Things would pick now if your time had no limit, as its own pick does. The highest importance first; then a Thing with a deadline, the nearest one first; then the longest expected duration (the minimum and 67 % of the gap to the maximum); then the Thing that you rejected longest ago, or never.
  - **Importance**, **Shortest first**, **Group** and **Name**. Ties keep the best first order.

  Eva keeps your choice, so each of your devices shows the same sort. Outside Eva, the widget forgets it on reload.

  The widget sorts only the Things of the snapshot. Things writes the first 50 by default, by group and name, and `readyThingsTruncated` says when it left some out. To sort all of them, add `"--limit", "1000"` to the command of step 1.

- **The time left** in your session, at the top right.
- **When the data was made:** "updated 3 min ago". Data older than 15 minutes is marked with a warning.
- **The states:** no task app set up, Things not available, data that does not fit, and nothing to do.

Each size shows what fits: the small and header sizes show the active Thing, or else the next one. The medium size adds the next Thing, and the larger sizes add the list. The xlarge and full sizes also show the groups.

## Set it up

Do these three steps once for each Eva.

### 1. Set the task app command

Eva runs one command to read your task app, and gives its output to the widget. For Things, the command is `things snapshot`:

```json
"taskApp": {
  "command": ["/home/you/.local/bin/things", "snapshot", "--out", "-", "--tz", "Europe/Madrid", "--config-dir", "/home/you/.config/eva/things"]
}
```

Change three values:

- **The path of `things`.** `which things` prints it. Write the full path.
- **Your time zone**, after `--tz`. The command fails without it. Use the name of your zone, such as `America/Chicago`, so that summer time is right.
- **The folder of the Things login of that Eva**, after `--config-dir`. It is the folder that you gave to `things login`.

The setting lives in `config.json`, in the home folder of that Eva. There are two ways to write it:

- **Ask Eva in a chat:** "Add `taskApp.command` to your `config.json`, with this value: ...". Eva asks you to approve the change before she writes the file.
- **Edit `config.json` yourself**, and keep it valid JSON.

Eva reads the command at each run, so you do not restart her. The command runs with the rights of Eva. For that reason, a widget or a web page cannot set it, and Eva always asks before she changes it. Eva's guide has the details: [The task app command](https://github.com/guplem/eva/blob/main/docs/guide/reference.md#the-task-app-command).

To test the command, run it in a terminal. It must print JSON that starts with `"version": 1`.

### 2. Add the widget

Add the widget to Eva by its address: `https://github.com/guplem/eva-widget-things`. In the Eva of the person who owns this repository, the widget project shows in the list of widgets by itself.

### 3. Turn it on

Eva asks you to allow the widget to read your task app. Allow it.

### When it does not work

- **"No task app yet":** the command is not set. Do step 1.
- **"Things is not available now":** the command failed. Run it in a terminal to see the error. Eva's log names the reason too. A missing `--tz`, a wrong path, or a login that ended are the usual causes.

The widget needs Eva with [widget contract](https://github.com/guplem/eva/blob/main/docs/widgets.md) 6, which adds the task app input. To set up Things itself for Eva, see [Recommended task app: Things](https://github.com/guplem/eva/blob/main/docs/guide/setup.md#recommended-task-app-things) in Eva's guide.

## The snapshot that it reads

Eva answers `eva/task-app.json` with what the command printed. Any command that prints this JSON works:

| Field                  | What it holds                                                                    |
| ---------------------- | -------------------------------------------------------------------------------- |
| `version`              | `1`. Any other value shows "This data does not fit".                             |
| `generatedAt`          | When the snapshot was made, in UTC ISO 8601.                                     |
| `instanceUrl`          | The address of the web app, or `null`. It gives the link "Open Things".          |
| `availableMinutes`     | The minutes left in your session.                                                |
| `activeThing`          | The Thing that you do now, or `null`.                                            |
| `activeThingSince`     | When it became active, in ISO 8601, or `null`.                                   |
| `nextThing`            | The Thing that the app would pick now, or `null`.                                |
| `nextThingReason`      | Why there is no next Thing: `null`, `"noAvailableTime"` or `"nothingAvailable"`. |
| `nextAvailableAt`      | When the next Thing becomes available, in ISO 8601, or `null`.                   |
| `groups`               | Each group: `{ id, name, url, readyThingCount }`.                                |
| `readyThingCount`      | How many Things are ready.                                                       |
| `readyThingsTruncated` | `true` when `readyThings` holds only the first ones.                             |
| `readyThings`          | The ready Things, by group, then by name.                                        |

A Thing has `id`, `groupId`, `groupName`, `name`, `description`, `importance` (0 to 1), `importanceLevel` (`negligible`, `desirable`, `mandatory` or `critical`), `durationMinimumMinutes`, `durationMaximumMinutes`, `state` (`ready` or `blocked`), `blockReason`, `completion`, `finishDate`, `frequency` (`repetitionsUnit` is `total` when `finishDate` is a deadline), `lastRejection` and `url`. A Thing needs a `name` or a `description`: with only a description, the widget shows the description as its title.

The widget ignores unknown fields, and reads a missing field, or one of another type, as missing. It shows each text as text, never as HTML, and makes a link only of an `https` address.

## Run it on your computer

A browser does not run the widget from a double-click on `index.html`. Run a small web server instead:

```sh
npm install
npm start
```

Then open http://localhost:3000/. Add `?size=small`, `medium`, `large`, `tall`, `xlarge`, `header` or `full` to the address to see each size.

## Change it

The widget follows the [widget contract](https://github.com/guplem/eva/blob/main/docs/widgets.md) of Eva. `AGENTS.md` says how to work on it, for people and for coding agents. `npm run check` runs every check.

## License

MIT. See [`LICENSE`](LICENSE).
