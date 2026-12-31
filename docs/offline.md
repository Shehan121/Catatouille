# Installing the app and using it offline

## What works without a connection

After one visit with a connection, Catatouille opens without one and shows:

- your pantry, reminders, recipe ideas, saved recipes, shopping list and history as the server last sent them, with the time they are from
- recipes you have opened before, including cooking mode

Reminders are worked out again for the current day.

## What does not

**Changes need a connection.** They are never kept for later: a change is shown as saved only after the server has confirmed it. Without a connection the app says that nothing was saved, and a form keeps what you typed. The app tries to reconnect every 20 seconds and then loads the latest data.

Also not available offline: signing in or out, recipes you have never opened, and scanning a label.

"Offline" also covers a server that cannot be reached, for example your home server when you are not at home.

## Installing

Browsers offer this only over `https`, or on the computer that runs the server at `localhost`. Over plain `http` on a home network the app works as a normal web page, without installing or opening offline.

| Browser | How |
| --- | --- |
| Chrome or Edge on Android, Windows, macOS, Linux | "Install" in the address bar or menu |
| Safari on iPhone and iPad | Share, then "Add to Home Screen" |
| Safari on macOS 14 or newer | File, then "Add to Dock" |
| Firefox | On Android, "Install" or "Add to Home screen" in the menu. On a computer it opens offline, but may not offer installing. |

The app needs a browser from 2024 or newer. Automated tests run in Chromium only. Safari may remove the offline files and the copy of your pantry if you do not open the app for some weeks; the data on the server is not affected.

## What is stored on the device

The copy is kept in the browser's local storage, unencrypted. Signing out removes it, and so does signing in with another account. On a shared computer, sign out when you are done.

## How it works

`npm run build` writes the list of built files into `dist/sw.js`, see `offlineShell` in `vite.config.ts`. Files over 1 MB, which is only the label reader, are left out. The service worker never answers `/api` requests. A new version is used on the next visit with a connection; its offline files replace the old ones once every open tab of the app is closed.

If a proxy or web server sets long cache times, exclude `/index.html`, `/sw.js` and `/manifest.json`.
