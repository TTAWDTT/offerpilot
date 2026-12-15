"""Populate only an empty OfferPilot sample workspace after explicit invocation."""

import json
import time
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlencode


EXAMPLES = Path(__file__).resolve().parent / "examples"


def main():
    require_empty_sample()
    profile = json.loads((EXAMPLES / "profile.json").read_text(encoding="utf-8"))
    resume = (EXAMPLES / "resume.txt").read_text(encoding="utf-8")
    positions = json.loads((EXAMPLES / "positions.json").read_text(encoding="utf-8"))
    notes = json.loads((EXAMPLES / "notes.json").read_text(encoding="utf-8"))

    request("profile", profile, "PUT")
    parse = request("resumes/parse-text", {"rawText": resume, "sourceLabel": "本地演示 · 虚构项目原始简历"})
    wait_for_job(parse["jobId"])
    cards = request("experiences")
    if not cards:
        raise SystemExit("No experience cards were produced. No applications were created.")
    print(f"Imported {len(cards)} experience cards.")

    first = track_chip_role()
    wait_for_match(first)
    app = first["application"]
    for stage in ("APPLIED", "INTERVIEW_1"):
        change = request(f"applications/{app['id']}/stage", {"stage": stage, "version": app["version"]}, "PATCH")
        app = change["application"]

    others = [request("applications", position) for position in positions]
    for item, note in zip([first, others[0]], notes):
        request(f"applications/{item['application']['id']}/notes", note)
    wait_for_job(change["prepJobId"])
    for item in others:
        wait_for_match(item)
    print("Sample ready. Open http://127.0.0.1:8089/ to review the three applications.")


def require_empty_sample():
    status = request("ai/status")
    if status.get("sample") is not True or status.get("mode") != "LLM":
        raise SystemExit("Stopped. The service must be a model-enabled sample workspace.")
    # The empty profile shell still carries a fresh updatedAt timestamp.
    profile = request("profile")
    has_profile = any(value for key, value in profile.items() if key != "updatedAt")
    if has_profile or request("experiences") or request("applications"):
        raise SystemExit("Stopped. Sample data already exists. Nothing was changed.")


def track_chip_role():
    title = "工程测试实习生（存算与AI） - 芯片研发"
    results = request("radar/jobs?" + urlencode({"query": title}))
    matches = [item for item in results["items"] if item["sourceId"] == "bytedance" and item["title"] == title]
    if matches:
        item = next((job for job in matches if job["externalId"] == "bytedance:7719046528383617333"), matches[0])
        print(f"Using Job Radar posting {item['externalId']}.")
        return request(f"radar/jobs/{item['id']}/track", {})
    print("The original posting is unavailable. Using a fictional chip testing role.")
    return request("applications", {
        "applicationType": "INTERNSHIP",
        "targetTitle": "芯片推理测试开发实习生（模拟）",
        "organization": "海岬计算（示例）",
        "description": "使用 Python、pytest 和 NumPy 设计芯片推理回归测试，定位定点计算误差。"
                       "需掌握 Linux、边界用例设计和故障复现，能说明如何接入板卡并验证结果。",
        "initialStage": "SAVED",
        "topN": 3,
    })


def wait_for_match(item):
    wait_for_job(item["matchJobId"])
    report = request(f"applications/{item['application']['id']}/match")
    if not report["selectedCardIds"] or not report["tailoredResumeMarkdown"].strip():
        raise SystemExit("The latest match did not produce a resume with selected experience.")


def wait_for_job(job_id):
    deadline = time.monotonic() + 270
    while time.monotonic() < deadline:
        job = request(f"jobs/{job_id}")
        if job["status"] == "COMPLETED":
            print(f"{job['jobType']} completed in {job['aiMode']} mode.", flush=True)
            return
        if job["status"] == "FAILED":
            raise SystemExit(f"{job['jobType']} failed. Inspect the sample workspace before continuing.")
        time.sleep(1)
    raise SystemExit(f"Timed out waiting for job {job_id}. It may still be running.")


def request(path, data=None, method=None):
    connection = HTTPConnection("127.0.0.1", 8089, timeout=130)
    try:
        body = json.dumps(data, ensure_ascii=False).encode() if data is not None else None
        connection.request(method or ("GET" if body is None else "POST"), "/api/" + path, body,
                           {"Content-Type": "application/json"})
        response = connection.getresponse()
        if not 200 <= response.status < 300:
            raise SystemExit(f"Request to {path} returned HTTP {response.status}. No data was reset.")
        return json.load(response)
    finally:
        connection.close()


if __name__ == "__main__":
    main()
