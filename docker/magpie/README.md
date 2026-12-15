# OfferPilot with Magpie

## Build once, then start

Use Java 21, Node 22+, Python 3.9+ and the local Magpie gateway. From the repository root run

```bash
./backend/mvnw -f backend/pom.xml -B package
npm --prefix frontend ci
npm --prefix frontend run build
```

The launchers use the OpenCode Go route `opencode-go/deepseek-v4.1-flash` at `http://127.0.0.1:3425/v1/chat/completions`. The sample and personal services use separate H2 files under `backend/data/` and read the same optional public job index. Start the personal service or follow [the index instructions](../radar/README.md) to populate the index first. Check the returned mode for every task. Neither client-side setup nor an HTTP success code proves that the model produced a usable result.

## Start the sample workspace

From the repository root, run the launcher with access to Magpie OpenCode Go.

```bash
bash docker/magpie/start.sh sample
```

Open [the sample workspace](http://127.0.0.1:8089/). If it already has the example applications, go straight to the walkthrough. Starting the service and loading the sample are separate actions.

### Populate an empty sample workspace

Only run this command when you want to create the sample records and make live requests to DeepSeek through Magpie OpenCode Go. It uses Python 3 and its standard library. Run it from the repository root in a second terminal.

```bash
python3 docker/magpie/seed_example.py
```

The script targets only `127.0.0.1:8089`. It checks `GET /api/ai/status` for `sample=true` and `mode=LLM` and stops before writing if a profile, experience cards or applications already exist. It never resets the workspace. If a run stops partway through, inspect the existing records and job status before continuing. A second run will leave those records intact.

All candidate information, projects, practice answers, interview notes and simulated employers in [examples](examples/) are fictional. The first role uses the [ByteDance listing](https://jobs.bytedance.com/campus/position/7719046528383617333/detail) when available in the local Job Radar catalog, or a ByteDance listing with the same title. If neither is available, the script creates a clearly labeled fictional chip testing internship. The two other roles are fictional. Tracking and stage changes happen inside OfferPilot. No application is submitted to an employer.

## Walkthrough

1. Refresh the page and open the experience library. Compare the imported cards with [resume.txt](examples/resume.txt). The script submits the text to the resume parser and waits for the background job.
2. Open the application board. The chip role is in the first interview, the Java internship is marked applied and the data internship is saved. Compare the three tailored resumes with the source projects. The script waits for each match and the chip role's interview pack.
3. In the chip role, open the interview coach. Select a relevant question, adapt [answer.txt](examples/answer.txt) to the question and request feedback. Inspect the suggested improvement and follow-up question.
4. Open analytics and request a career review. Compare its observations with the stage history and [two practice notes](examples/notes.json), especially the recurring topic of boundary testing.
5. If the catalog has jobs, open job recommendations, filter for testing or backend roles and request recommendations for the visible candidates.

The last three actions require a click in the browser. The script prints the actual mode of each background job. `FALLBACK` means the local rules produced that result. A configured model alone does not demonstrate that a particular request succeeded.

## Personal workspace

Run `bash docker/magpie/start.sh personal` for your own data. Keep the sample files separate. With live AI enabled, the service can send resume content, job descriptions, interview answers and review excerpts to the model. Check the text before using those features and omit sensitive details.
