# GELA

Open-source AI orchestration. Connect multiple AI models (with your own API keys) and run them as a team: a **Leader** plans, **Workers** do the parts in parallel, **Managers** review, and the Leader writes the final answer.

Runs on your computer. No database. No `npm install`. No account.

## Run it

1. Install [Node.js](https://nodejs.org) 18 or newer.
2. In this folder run:

```
node server.js
```

(Windows: double-click `start.bat`. Mac/Linux: `./start.sh`.)

3. Open http://localhost:3000

It starts with a built-in **Demo** model so you can try the whole flow without any key.

## Use real models

Open the **Models** tab → add a model → paste your API key → click **Test**.
Then open the **Team** tab and give each agent the model you want.

| Provider | Notes |
|---|---|
| OpenAI, Anthropic, Google Gemini | paste key + model id |
| OpenRouter, Groq | paste key + model id |
| Ollama, LM Studio | local models, no key needed |
| Custom OpenAI-compatible | set the Base URL (ending in `/v1`) |

Different agents can use different providers in the same team.

## How a run works

1. **Leader** splits your task into subtasks and assigns them to Workers (JSON plan).
2. **Workers** run their subtasks in parallel.
3. **Managers** (optional) review and merge the outputs.
4. **Leader** writes the final answer.

If the Leader's plan is not valid JSON, GELA falls back to giving every Worker the full task.

## Your data

Everything is stored in plain JSON in the `data/` folder (`config.json`, `runs.json`). API keys are stored there in plain text and are only sent to the provider you chose. Do not commit or share that folder (it is in `.gitignore`).

The server only listens on `127.0.0.1`, checks the Host header, and requires a custom header on every write request, so other websites cannot use it.

## Change the port

```
PORT=3001 node server.js
```

## Files

- `server.js` : server, provider calls, orchestration
- `public/index.html` : the whole UI
- `data/` : created on first run

## Contributing

Pull requests welcome. Ideas: more providers, streaming tokens, per-agent tools, saved team templates, export runs.

MIT License.
