# WT2 Assignment 1 — Variant 16 (Music Library and Playlists)

Tempo and delay calculator by Серикбеккызы Жибек (student ID 251056). A plain Node.js HTTP server with a browser form, JSON API, and file-based calculation history.

## Requirements and run instructions

Use Node.js 24 LTS and npm. No runtime dependencies are required.

```bash
npm install
npm test
npm start
```

Open http://localhost:3000 in a browser. Stop the server with Ctrl+C. For watch mode, use `npm run dev` instead of `npm start`.

Optional: before starting the server, run `npm run seed` once to add a sample calculation with the author's full name and student ID from `data/seed.json`. History is created as an empty array if it is missing; the seed command adds a record without overwriting existing history. Do not run the seed command while another server is writing to the same history file.

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| PORT | 3000 | HTTP listening port |

See `.env.example`. To use a different port, set the environment variable before starting:

```powershell
$env:PORT = "3001"
npm start
```

On macOS/Linux: `PORT=3001 npm start`. No secrets are required.

## Inputs and calculation

- BPM: numeric value from 40 to 240 (decimals allowed).
- Time signature: `4/4`, `3/4`, or `6/8`.
- Bars: integer from 1 to 128 (application limit).

BPM is interpreted as quarter notes per minute. A quarter note takes `60000 / BPM` milliseconds; eighth and sixteenth notes take half and a quarter of that time, respectively. A dotted eighth note takes 1.5 eighth notes. For 6/8, the notated beat unit is an eighth note, so each bar is six eighth notes. For 4/4 and 3/4, a bar contains four or three quarter notes. Total length is the exact bar length multiplied by the number of bars. Output values are rounded only after calculation. The application additionally labels BPM below 80 as slow, 80–130 as moderate, and above 130 as fast; these labels are a UI choice, not a formula imposed by the variant.

Example: 120 BPM, 4/4, 4 bars gives 500 ms per beat, delays of 500 / 250 / 125 / 375 ms, a 2-second bar and an 8-second total.

## Endpoints

| Method | Path | Input | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/` | None | 200 HTML form | 500 |
| GET | `/style.css` | None | 200 CSS | 500 |
| POST | `/calculate` | URL-encoded bpm, timeSignature, bars | 200 HTML result | 400, 413, 500 |
| GET | `/api/calculate` | Same fields in query string | 200 JSON | 400, 500 |
| GET | `/api/history` | Optional limit (1–100, default 20) | 200 JSON, newest first | 400, 500 |
| DELETE | `/api/history` | None | 204, empty body | 500 |
| GET | `/about` | None | 200 HTML | 500 |
| GET | `/api/history.csv` | None | 200 CSV attachment | 500 |

Unknown routes return 404. Unsupported methods on known routes return 405 with an Allow header. Both calculation routes save successful results. POST bodies are limited to 10 KB. Validation errors return 400 and all field errors; corrupt history returns a generic 500. The CSV route is a bonus and exports all records.

Example API request in a browser or Postman:

```text
http://localhost:3000/api/calculate?bpm=120&timeSignature=4%2F4&bars=4
```

## Project structure

```text
server.js             HTTP routing, views and request logging
lib/calculator.js     Pure calculation function
lib/validate.js       Server-side validation
lib/storage.js        Asynchronous JSON storage and write queue
lib/http-utils.js    HTTP response and streamed body helpers
public/              HTML form and CSS
data/seed.json       Personal seed data
data/history.json    Runtime history (created automatically, ignored by Git)
scripts/seed.js      Optional sample calculation
tests/               Calculator, validation and HTTP tests
screenshots/         Original browser and Postman screenshots
```

## Decisions

The calculator is a pure function so it can be tested independently and reused in later assignments. Built-in Node.js modules keep the project free of runtime dependencies. A Map stores routes and centralizes 404 and 405 handling. A promise queue serializes changes to history, while temporary-file replacement prevents readers from seeing partially written JSON. Client and server enforce the same input limits, but the server remains responsible for validation.

## Screenshots

### Home form (`GET /`)
![Home form](screenshots/form.png)

### Calculation result (`POST /calculate`)
![Calculation result](screenshots/result.png)

### Validation error (`400 Bad Request`)
![Validation error](screenshots/error-400.png)

### API request in Postman (`GET /api/calculate`, original capture)
![Postman API calculation](screenshots/postman-api.png)

### About page (`GET /about`)
![About page](screenshots/about.png)
