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
  --offerpilot.radar.python=python3
```

Configure the sync script to enable manual and hourly refreshes. Omit the script to serve a prebuilt local index offline. Hourly checks can only pick up snapshots published upstream.

## Coverage

The pilot includes enabled official technology positions in the campus and internship channels, with graduation year 2027 or later or unknown. It requires a listed city, an HTTP(S) link of up to 500 characters, and at least 100 non-whitespace characters across the description and requirements. It excludes closed jobs, deadlines before today in China, jobs missing from the source's latest successful run, and three feeds whose sampled links led to error pages. Identical source job number, title, city set, channel and whitespace-stripped text collapse to the most recently observed record.

The first UTF-8 JSON line carries the generation, latest successful source timestamp and a `calendar` array. Each subsequent line describes one position. `recent` describes the last 48 hours at build time. Check `lastSeenAt` and `deadline` against the current clock when reading. A recent listing still needs confirmation on the employer's site.

The calendar covers campus recruitment batches with an explicit batch deadline between today in China and one year ahead, excluding known cohorts before 2027. Sample job dates cannot establish a batch deadline. Entries require an employer link marked OK in the snapshot. The importer prefers the application link, excludes university notice pages and combines cities for matching company, project type, year and deadline. Six batch links remain on hold after the December 2026 review. Each entry's `asOf` records the upstream review date. Recheck the employer's instructions before relying on a date.

Keep the index and third-party descriptions local and out of the submitted archive. See [Job Radar's data use notes](https://github.com/lijiaqi-AI-Product-Manager/job_radar/blob/main/docs/DATA-LICENSE.md).
