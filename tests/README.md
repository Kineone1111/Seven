# Tests

Run `npm test` before pushing to main. It takes about ten minutes. `npm test -- board` runs one file. To run files side by side, give each its own port, at least 20 apart: `TEST_PORT=4020 npm test -- board`.

It starts Seven with a throwaway Postgres on this computer and plays it on simulated phones. It never touches the live database.

It needs Postgres installed (or `TEST_DATABASE_URL` set to a local database) and Playwright with Chrome:

    npm install --no-save playwright && npx playwright install chromium

Payments use a stand-in for Stripe (stripe.js), so no money or account is touched. It only knows what Stripe's documents say, so try a real test-mode checkout before opening payments.

Simulated phones can't check real notifications, haptics, or adding Seven to a real iPhone's home screen. Test those by hand.

devices.test.js is one person on two devices at once. If you add something new that Seven keeps on the phone (a name starting `ft-`), it goes to their other devices by itself. Decide what should happen when both have changed it: `BOTH` in index.html says so for each one, and `OWN` lists the few that belong to a device.

## Changing words, or adding a language

The English in the code is the key to each file in `lang/`. If you change or add words people read, wrap them in `tr` and change the key in every file there. `npm test -- languages` lists what's missing. To add a language, copy one of the files, translate it and give it its own name under `_name`.
