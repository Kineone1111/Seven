# Tests

Run `npm test` before pushing to main. It takes about ten minutes. `npm test -- board` runs one file.

It starts Seven with a throwaway Postgres on this computer and plays it on simulated phones. It never touches the live database.

It needs Postgres installed (or `TEST_DATABASE_URL` set to a local database) and Playwright with Chrome:

    npm install --no-save playwright && npx playwright install chromium

Simulated phones can't check real notifications, haptics, or adding Seven to a real iPhone's home screen. Test those by hand.

## Changing words, or adding a language

The English in the code is the key to each file in `lang/`. If you change or add words people read, wrap them in `tr` and change the key in every file there. `npm test -- languages` lists what's missing. To add a language, copy one of the files, translate it and give it its own name under `_name`.
