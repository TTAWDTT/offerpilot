"""Build the local OfferPilot index from a Job Radar release."""

import argparse
import base64
import gzip
import hashlib
import json
import re
import shutil
import sqlite3
import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

REPO = "repos/lijiaqi-AI-Product-Manager/job_radar"
# The pilot found soft 404s at these sources, even with HTTP 200.
HELD_SOURCES = {"baidu", "hotjob-su611a641a0dcad4106f04950e", "hotjob-su6135d6092f9d245c993d009e"}
# December 2026 review: HTTP errors, redirect loop, unidentified JS shells or help page only.
HELD_BATCHES = {
    "zhongguozhongmei-2027-xz", "zhanghong-2027-xz", "songxia-2027-xz",
    "huarun-2027-xz", "huarunpijiu-2027-xz", "zhongguodatang-2027-xz",
}
POSITIONS = """
    WITH latest AS (
        SELECT source_id, MAX(ts) AS observed FROM source_run
        WHERE status = 'ok' GROUP BY source_id
    )
    SELECT j.*, c.name, t.description, t.requirements
    FROM job j JOIN company c ON c.id = j.company_id
    JOIN jd.job_text t ON t.job_id = j.id
    JOIN latest ON latest.source_id = j.source_id AND latest.observed = j.last_seen
    WHERE j.closed_at IS NULL AND (j.apply_end IS NULL OR j.apply_end >= ?)
      AND j.recruit_type IN ('campus', 'intern') AND j.category = '技术'
      AND (j.grad_year >= 2027 OR j.grad_year IS NULL)
      AND length(j.url) <= 500 AND (j.url LIKE 'https://%' OR j.url LIKE 'http://%')
      AND j.last_seen <= ?
    ORDER BY j.last_seen DESC, j.id
"""


def main():
    args = arguments()
    args.directory.mkdir(parents=True, exist_ok=True)
    output = args.directory / "jobs.jsonl"
    with TemporaryDirectory(dir=args.directory) as staging:
        stage = Path(staging)
        if args.offline:
            manifest = json.loads((args.offline / "manifest.json").read_bytes())
        else:
            manifest, assets = release(stage)
            if output.exists() and current_generation(output) == manifest["generation"]:
                print(f"Already synced {manifest['generation']}")
                return
            fetch_snapshot(stage, manifest, assets)
        catalog = json.loads((args.catalog or stage / "catalog.json").read_bytes())
        index = stage / output.name
        write_index(index, args.offline or stage, manifest["generation"], catalog, datetime.now(timezone.utc))
        index.chmod(0o444)
        index.replace(output)


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--offline", type=Path)
    parser.add_argument("--catalog", type=Path)
    args = parser.parse_args()
    if bool(args.offline) != bool(args.catalog):
        parser.error("Provide --offline and --catalog together")
    return args


def current_generation(output):
    with output.open(encoding="utf-8") as current:
        header = json.loads(current.readline())
        return header["generation"] if "calendar" in header else None


def fetch_snapshot(stage, manifest, assets):
    download("contents/src/jobradar/_data/source_catalog.json", stage / "catalog.json",
             "application/vnd.github.raw+json")
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks = [pool.submit(database, stage, key, manifest["files"][key], assets)
                 for key in ("jobs.db.gz", "jd_text.db.gz", "calendar.db.gz")]
        for task in tasks:
            task.result()


def download(endpoint, path, accept="application/vnd.github+json"):
    route = f"{REPO}/{endpoint}"
    if shutil.which("gh"):
        with path.open("wb") as out:
            result = subprocess.run(["gh", "api", "--hostname", "github.com", "-H",
                                     f"Accept: {accept}", route], stdout=out, timeout=240)
        if result.returncode == 0:
            return
    request = Request(f"https://api.github.com/{route}", headers={"Accept": accept})
    with urlopen(request, timeout=60) as response, path.open("wb") as out:
        shutil.copyfileobj(response, out)


def release(stage):
    path = stage / "release.json"
    download("releases/tags/data-latest", path)
    data = json.loads(path.read_bytes())
    marker = re.search(r"<!--jobradar-snapshot:(.*?)-->", data["body"])
    if not marker:
        raise ValueError("Missing Job Radar release manifest")
    manifest = json.loads(base64.b64decode(marker[1], validate=True))
    return manifest, {asset["name"]: asset["id"] for asset in data["assets"]}


def database(stage, key, entry, assets):
    archive = stage / key
    download(f"releases/assets/{assets[entry['asset']]}", archive, "application/octet-stream")
    digest = hashlib.sha256()
    with archive.open("rb") as src:
        for block in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(block)
    if archive.stat().st_size != entry["size"] or digest.hexdigest() != entry["sha256"]:
        raise ValueError(f"Invalid file size or SHA-256 for {key}")
    with gzip.open(archive, "rb") as src, archive.with_suffix("").open("wb") as dest:
        shutil.copyfileobj(src, dest)


def write_index(index, source, generation, catalog, now):
    def uri(name):
        return (source.resolve() / name).as_uri() + "?mode=ro&immutable=1"

    today = now.astimezone(timezone(timedelta(hours=8))).date()
    with closing(sqlite3.connect(uri("jobs.db"), uri=True)) as db, index.open("w", encoding="utf-8") as out:
        db.row_factory = sqlite3.Row
        db.execute("ATTACH DATABASE ? AS jd", (uri("jd_text.db"),))
        db.execute("ATTACH DATABASE ? AS cal", (uri("calendar.db"),))
        as_of = db.execute("SELECT MAX(ts) FROM source_run WHERE status='ok'").fetchone()[0]
        calendar = batches(db, today)
        header = {"generation": generation, "asOf": as_of, "calendar": calendar}
        print(json.dumps(header, ensure_ascii=False, separators=(",", ":")), file=out)
        count = recent = 0
        for job in positions(db, catalog, now, today):
            print(json.dumps(job, ensure_ascii=False, separators=(",", ":")), file=out)
            count += 1
            recent += job["recent"]
        if not count:
            raise ValueError("No eligible positions in this snapshot")
        print(f"{generation} as of {as_of}: {count} positions, {recent} recent, {len(calendar)} batches")


def batches(db, today):
    # A job sample's deadline cannot stand in for the entire hiring batch.
    rows = db.execute("""
        SELECT e.* FROM cal.entry e JOIN cal.entry_field_evidence f ON f.entry_id = e.id
        WHERE json_extract(f.fields, '$.apply_end.scope') = 'batch'
          AND e.apply_end BETWEEN ? AND date(?, '+1 year')
          AND (e.apply_start IS NULL OR e.apply_start <= e.apply_end)
          AND (e.grad_year >= 2027 OR e.grad_year IS NULL)
          AND e.project_type NOT LIKE '%社招%'
        ORDER BY e.apply_end, e.company, e.apply_url <> '' DESC, e.as_of DESC, e.id
    """, (today.isoformat(), today.isoformat()))
    checked = {url for url, in db.execute("SELECT url FROM cal.link_check WHERE status = 'ok'")}
    results = {}
    for row in rows:
        company = (row["company"] or row["group_name"]).strip()
        url = next((u for u in (row["apply_url"], row["source_url"])
                    if u in checked and employer_url(u)), None)
        if not company or not url or row["id"] in HELD_BATCHES:
            continue
        key = company, row["project_type"], row["grad_year"], row["apply_end"]
        batch = results.setdefault(key, {
            "company": company, "type": row["project_type"], "year": row["grad_year"],
            "cities": [], "start": row["apply_start"], "end": row["apply_end"],
            "url": url, "asOf": row["as_of"],
        })
        batch["cities"] = list(dict.fromkeys(batch["cities"] + json.loads(row["cities"])))
    return list(results.values())


def employer_url(url):
    # A university notice can expire independently of the application window.
    parts = urlsplit(url)
    host = parts.hostname or ""
    return (parts.scheme in ("http", "https") and "." in host and not parts.username
            and not host.endswith(".edu.cn") and not re.search(r"\s", url))


def positions(db, catalog, now, today):
    eligible = {key for key, info in catalog.items() if info["enabled"]
                and info["source_kind"] == "official" and info["record_kind"] == "position"}
    eligible -= HELD_SOURCES
    cutoff = (now - timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")
    seen = set()
    for row in db.execute(POSITIONS, (today.isoformat(), now.strftime("%Y-%m-%dT%H:%M:%SZ"))):
        if row["source_id"] not in eligible:
            continue
        cities = json.loads(row["cities"])
        description = "\n\n".join(filter(None, [row["description"], row["requirements"]])).strip()
        text = "".join(description.split())
        if not cities or len(text) < 100:
            continue
        key = (row["source_job_id"], row["title"], frozenset(cities), row["recruit_type"], text)
        if key in seen:
            continue
        seen.add(key)
        yield {
            "id": row["id"], "sourceId": row["source_id"], "title": row["title"],
            "organization": row["name"], "cities": cities,
            "applicationType": "INTERNSHIP" if row["recruit_type"] == "intern" else "JOB",
            "degree": row["degree_min"], "graduateYear": row["grad_year"],
            "category": row["subcategory"] or row["category"], "description": description,
            "sourceUrl": row["url"], "publishedAt": row["publish_at"],
            "firstSeenAt": row["first_seen"], "lastSeenAt": row["last_seen"],
            "deadline": row["apply_end"], "recent": row["last_seen"] >= cutoff,
        }


if __name__ == "__main__":
    main()
