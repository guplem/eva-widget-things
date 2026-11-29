# Things

A widget for [Eva](https://github.com/guplem/eva)'s home page. It shows your day in [Things](https://github.com/guplem/Things): the Thing that you do now, the one that Things would pick next, the Things that are ready to do, and the time left in your session. A Thing is anything to do: a task, a habit, a reminder, an idea, or something to enjoy.

The widget only reads. Each name opens the Thing in the Things web app, in a new tab.

**Demo:** https://guplem.github.io/eva-widget-things/

| Light                                                       | Dark                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![The widget in the light theme](docs/screenshot-light.png) | ![The widget in the dark theme](docs/screenshot-dark.png) |

The demo shows the invented example of [`example/task-app.json`](example/task-app.json), moved to the present time.

## What it shows

- **Now:** the active Thing, with how long it has been active, its group, its importance and its duration.
- **Next:** the Thing that Things would pick now, when it is not the active one. When there is none, the widget says why: no time is left in your session, or nothing can be done now, and when the next Thing becomes available.
- **Ready:** the first Things that are ready to do, in Things' order, with "and N more".
- **The time left** in your session, at the top right.
- **When the data was made:** "updated 3 min ago". Data older than 15 minutes is marked with a warning.
- **The states:** no task app set up, Things not available, data that does not fit, and nothing to do.

Each size shows what fits: the small and header sizes show the active Thing, or else the next one. The medium size adds the next Thing, and the larger sizes add the list. The xlarge and full sizes also show the groups.

## Set it up

1. Set the task app command of your Eva so that it prints the snapshot. For Things, that is `things snapshot --out -`, with the `--config-dir` of that Eva. Eva's guide explains the command: [The task app command](https://github.com/guplem/eva/blob/main/docs/guide/reference.md#the-task-app-command).
2. Add the widget to Eva by its address: `https://github.com/guplem/eva-widget-things`. In the Eva of the person who owns this repository, the widget project shows in the list of widgets by itself.
3. Turn it on. Eva asks you to allow it to read your task app.

The widget needs Eva with [widget contract](https://github.com/guplem/eva/blob/main/docs/widgets.md) 6, which adds the task app input.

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
| `readyThings`          | The ready Things, in priority order.                                             |

A Thing has `id`, `groupId`, `groupName`, `name`, `description`, `importance` (0 to 1), `importanceLevel` (`negligible`, `desirable`, `mandatory` or `critical`), `durationMinimumMinutes`, `durationMaximumMinutes`, `state` (`ready` or `blocked`), `blockReason`, `completion` and `url`. A Thing needs a `name` or a `description`: with only a description, the widget shows the description as its title.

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
