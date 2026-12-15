"""Refresh public Greenhouse boards for mainland campus and internship roles."""

import argparse
import html
import json
import re
import sys
from datetime import datetime, timezone
from http.client import HTTPException
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BOARDS = ("axq", "worldquant", "quberesearchandtechnologies")
CITIES = {"Beijing": "北京", "Shanghai": "上海", "Shenzhen": "深圳", "Hangzhou": "杭州",
          "Guangzhou": "广州", "Chengdu": "成都"}
DIRECTIONS = {
    "算法": r"量化研究|quantitative research",
    "数据": r"数据科学|data science",
    "运维": r"infrastructure engineering",
    "软件开发": r"量化开发|软件开发|software engineer|quantitative developer",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True)
    directory = parser.parse_args().directory
    directory.mkdir(parents=True, exist_ok=True)
    output = directory / "boards.jsonl"
    cache = directory / ".boards-state.json"
    previous, tags, first_seen = restore(output, cache)
    header, records = refresh(previous, tags, first_seen)
    with TemporaryDirectory(dir=directory) as staging:
        write(Path(staging), output, [header, *records])
        write(Path(staging), cache, [{"generation": header["generation"], "tags": tags, "firstSeen": first_seen}])


def restore(output, cache):
    state = json.loads(cache.read_bytes()) if cache.exists() else {}
    first_seen = state.get("firstSeen", {})
    if not output.exists():
        return [], {}, first_seen
    with output.open(encoding="utf-8") as stream:
        header = json.loads(next(stream))
        previous = list(map(json.loads, stream))
    first_seen.update({row["id"]: row["firstSeenAt"] for row in previous})
    tags = state["tags"] if header["generation"] == state.get("generation") else {}
    return previous, tags, first_seen


def refresh(previous, tags, first_seen):
    records, failed = [], []
    for board in BOARDS:
        source = "greenhouse-" + board
        old = [row for row in previous if row["sourceId"] == source]
        try:
            rows, tag = fetch(board, tags.get(board), old)
        except (OSError, HTTPException, ValueError, KeyError, TypeError) as exc:
            print(f"{board}: {exc}. Keeping {len(old)} previous jobs.", file=sys.stderr)
            failed.append(board)
            records.extend(old)
            continue
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        tags[board] = tag
        for row in rows:
            row["firstSeenAt"] = first_seen.setdefault(row["id"], now)
            row["lastSeenAt"] = now
        records.extend(rows)
        print(f"{board}: {len(rows)} jobs")
    if len(failed) == len(BOARDS):
        sys.exit("No board could be refreshed")
    header = {"generation": now, "asOf": now}
    if failed:
        header["failed"] = failed
    return header, records


def write(stage, output, rows):
    temp = stage / output.name
    with temp.open("w", encoding="utf-8") as stream:
        for row in rows:
            print(json.dumps(row, ensure_ascii=False, separators=(",", ":")), file=stream)
    temp.chmod(0o444)
    temp.replace(output)


def fetch(board, tag, old):
    request = Request(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true")
    if tag:
        request.add_header("If-None-Match", tag)
    try:
        with urlopen(request, timeout=12) as response:
            payload = json.load(response)
            tag = response.headers.get("ETag")
    except HTTPError as exc:
        if exc.code == 304:
            return old, tag
        raise
    jobs = payload["jobs"]
    if len(jobs) != payload["meta"]["total"]:
        raise ValueError("Incomplete job list")
    return [row for job in jobs if (row := posting(board, job))], tag


def posting(board, job):
    title = job["title"].strip()
    internship = re.search(r"实习|\bintern(?:ship)?\b", title, re.I)
    if not internship and not re.search(r"校园招聘|校招|\bgraduate\b", title, re.I):
        return None
    category = next((name for name, pattern in DIRECTIONS.items() if re.search(pattern, title, re.I)), None)
    location = job["location"]["name"]
    cities = [cn for en, cn in CITIES.items() if en.lower() in location.lower() or cn in location]
    if not category or not cities:
        return None
    text = description(job["content"])
    if not text:
        return None
    source = "greenhouse-" + board
    # A summer programme year need not identify the candidate's graduation year.
    year = re.search(r"(20\d{2})\s*届", text)
    return {
        "id": f"{source}:{job['id']}", "sourceId": source, "title": title,
        "organization": job["company_name"], "cities": cities,
        "applicationType": "INTERNSHIP" if internship else "JOB",
        "degree": "本科" if "本科及以上" in text else None,
        "graduateYear": int(year[1]) if year else None, "category": category,
        "description": text, "sourceUrl": job["absolute_url"],
        "publishedAt": (job.get("first_published") or "")[:10] or None,
        "deadline": (job.get("application_deadline") or "")[:10] or None, "recent": True,
    }


def description(content):
    markup = re.sub(r"</(?:p|li|h[1-6]|div)>|<br\s*/?>", "\n", html.unescape(content), flags=re.I)
    text = html.unescape(re.sub(r"<[^>]+>", "", markup))
    lines = [" ".join(line.split()) for line in text.splitlines() if line.strip()]
    body = []
    for line in lines:
        if line.startswith(("如遇任何问题", "If any issues", "WorldQuant Privacy", "QRT is an equal")):
            break
        if line.startswith(("Qube Research & Technologies", "Technology is central to how QRT",
                            "Research is central to how QRT", "Our internships are designed")):
            continue
        if not body and not line.startswith(("岗位职责", "项目概览", "THE ROLE", "Location:", "Programme duration:")):
            continue
        body.append(line)
    return "\n".join(body)


if __name__ == "__main__":
    main()
