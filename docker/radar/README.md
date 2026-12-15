# Job Radar local index

From the repository root, use Python 3.9+ with SQLite support. No Python packages are required.

```sh
python3 docker/radar/sync.py --directory backend/data/radar
```

Each online invocation checks the [data-latest manifest](https://github.com/lijiaqi-AI-Product-Manager/job_radar/releases/tag/data-latest) once. It uses GitHub CLI if available, with anonymous HTTPS as a fallback. On networks where the public API is rate limited, use a signed-in `gh`. An unchanged generation skips the database downloads once the index includes a calendar.

A fresh generation needs about 1.3 GB of free space for staging. The importer verifies the compressed sizes and SHA-256 digests of the jobs, plain-text and calendar SQLite databases, reads the upstream source catalog and atomically replaces `jobs.jsonl` in the requested directory. Failed refreshes leave the previous index in place. It never opens the OfferPilot database.

To rebuild from a trusted, already verified local snapshot, supply an extracted directory containing `manifest.json`, `jobs.db`, `calendar.db` and the standard `jd_text.db`, plus [source_catalog.json](https://github.com/lijiaqi-AI-Product-Manager/job_radar/blob/main/src/jobradar/_data/source_catalog.json).

```sh
python3 docker/radar/sync.py --directory backend/data/radar \
  --offline /path/to/extracted-snapshot --catalog /path/to/source_catalog.json
```

## Backend

With the packaged backend, run from `backend/`. The working directory determines the relative paths.

```sh
java -jar target/offerpilot-0.1.0-SNAPSHOT.jar \
  --offerpilot.radar.directory=data/radar \
  --offerpilot.radar.sync-script=../docker/radar/sync.py \
  --offerpilot.radar.boards-script=../docker/radar/boards.py \
  --offerpilot.radar.python=python3
```

Configure the sync script to enable manual and hourly Job Radar refreshes. Hourly checks can only pick up snapshots published upstream. Configure the boards script for an independent check on startup and every 30 minutes. Omit both scripts to serve prebuilt files offline.

## Employer board pilot

Run a single check from the repository root with `python3 docker/radar/boards.py --directory backend/data/radar`. The script uses the public [Greenhouse Job Board GET API](https://docs.greenhouse.io/job-board.html#list-jobs) for [AXQ Capital](https://job-boards.greenhouse.io/axq), [WorldQuant](https://job-boards.greenhouse.io/worldquant) and [Qube Research & Technologies](https://job-boards.greenhouse.io/quberesearchandtechnologies). It never submits an application.

The pilot selects explicitly labeled technical internships and graduate roles with a mainland location. For international postings the city filter lists matching mainland locations only. A combined internship and graduate posting appears once as an internship, retaining its full title. The script extracts the role and qualifications from these three employers' templates. It uses the original publication date when provided. A programme year alone cannot establish a required graduation year.

`boards.jsonl` records the last successful check and the jobs. `.boards-state.json` retains ETags and local first-seen times by board and posting ID. HTTP 304 confirms previously seen listings. A successful full response replaces that board's listings. A failed board keeps its previous records and timestamps, and appears under `failed` in the header. If all boards fail the script exits unsuccessfully and leaves both files unchanged. Polling can lag the source and a listed vacancy still needs confirmation on the application page.

## Coverage

The pilot includes enabled official technology positions in the campus and internship channels, with graduation year 2027 or later or unknown. It requires a listed city, an HTTP(S) link of up to 500 characters, and at least 100 non-whitespace characters across the description and requirements. It excludes closed jobs, deadlines before today in China, jobs missing from the source's latest successful run, and three feeds whose sampled links led to error pages. Identical source job number, title, city set, channel and whitespace-stripped text collapse to the most recently observed record.

The first UTF-8 JSON line carries the generation, latest successful source timestamp and a `calendar` array. Each subsequent line describes one position. `recent` describes the last 48 hours at build time. Check `lastSeenAt` and `deadline` against the current clock when reading. A recent listing still needs confirmation on the employer's site.

The calendar covers campus recruitment batches with an explicit batch deadline between today in China and one year ahead, excluding known cohorts before 2027. Sample job dates cannot establish a batch deadline. Entries require an employer link marked OK in the snapshot. The importer prefers the application link, excludes university notice pages and combines cities for matching company, project type, year and deadline. Six batch links remain on hold after the December 2026 review. Each entry's `asOf` records the upstream review date. Recheck the employer's instructions before relying on a date.

Keep the index and third-party descriptions local and out of the submitted archive. See [Job Radar's data use notes](https://github.com/lijiaqi-AI-Product-Manager/job_radar/blob/main/docs/DATA-LICENSE.md).
