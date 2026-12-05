# <div align="center">

# 

# \# GELA

# 

# \*\*Open-source AI orchestration. Turn multiple AI models into one team.\*\*

# 

# Connect any models with your own API keys. A \*\*Leader\*\* plans, \*\*Workers\*\* run in parallel, \*\*Managers\*\* review, and the Leader delivers the final answer.

# 

# !\[License](https://img.shields.io/badge/license-MIT-green) !\[Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen) !\[Dependencies](https://img.shields.io/badge/dependencies-0-blue) !\[Database](https://img.shields.io/badge/database-none-orange)

# 

# !\[GELA](gela-screenshot.png)

# 

# </div>

# 

# \---

# 

# \## Why GELA

# 

# \- \*\*Runs on your computer.\*\* No cloud, no account, no database.

# \- \*\*Zero dependencies.\*\* No `npm install`. Just Node.js.

# \- \*\*Bring your own keys.\*\* Your API keys stay in a local file and go only to the provider you pick.

# \- \*\*Mix models in one team.\*\* Claude as Leader, GPT as Worker, a local Llama as Reviewer. Your call.

# \- \*\*Role-based teams.\*\* Leader, Manager and Worker roles with custom instructions per agent.

# \- \*\*Live view.\*\* Watch every agent work in real time, then browse past runs in History.

# \- \*\*Easy to hack.\*\* The whole app is two files: `server.js` and `public/index.html`.

# 

# \## Quick start

# 

# 1\. Install \[Node.js](https://nodejs.org) 18 or newer.

# 2\. Get GELA:

# 

# ```

# git clone https://github.com/ayushranaapps-blip/gela.git

# cd gela

# node server.js

# ```

# 

# &#x20;  (Or download the ZIP from GitHub and run `node server.js` inside the folder. Windows: double-click `start.bat`. Mac/Linux: `./start.sh`.)

# 

# 3\. Open \*\*http://localhost:3000\*\*

# 

# GELA starts with a built-in \*\*Demo\*\* model, so you can try the full flow without any API key.

# 

# \## Use real models

# 

# 1\. Open the \*\*Models\*\* tab, click add, paste your API key, then press \*\*Test\*\*.

# 2\. Open the \*\*Team\*\* tab and give each agent the model you want.

# 3\. Go to \*\*Run\*\*, describe a task, and press \*\*Run team\*\*.

# 

# | Provider | What you need |

# |---|---|

# | OpenAI | API key + model id |

# | Anthropic (Claude) | API key + model id |

# | Google Gemini | API key + model id |

# | OpenRouter | API key + model id (e.g. `openai/gpt-4o-mini`) |

# | Groq | API key + model id |

# | Ollama (local) | Model name. No key needed. |

# | LM Studio (local) | Loaded model name. No key needed. |

# | Custom OpenAI-compatible | Base URL ending in `/v1` + model id |

# 

# Different agents can use different providers in the same team.

# 

# \## How a run works

# 

# ```

# &#x20;Your task

# &#x20;   |

# &#x20;   v

# &#x20;LEADER  -- splits the task into subtasks (JSON plan)

# &#x20;   |

# &#x20;   v

# &#x20;WORKERS -- each does a subtask, in parallel

# &#x20;   |

# &#x20;   v

# &#x20;MANAGERS (optional) -- review, find gaps, merge

# &#x20;   |

# &#x20;   v

# &#x20;LEADER  -- writes the final answer

# ```

# 

# If the Leader's plan is not valid JSON, GELA falls back to giving every Worker the full task. If one Worker fails, the rest continue. If the Leader fails, the run stops and shows the error.

# 

# \## Roles

# 

# | Role | Job | Needed? |

# |---|---|---|

# | Leader | Plans the work and writes the final answer | Yes, at least one |

# | Worker | Executes subtasks in parallel | Yes, at least one |

# | Manager | Reviews the Workers' output and merges it | Optional |

# 

# Agent names must be unique, because the Leader assigns work by name.

# 

# \## Your data and security

# 

# \- Everything is stored as plain JSON in the `data/` folder (`config.json`, `runs.json`).

# \- API keys are stored there \*\*in plain text\*\* and sent only to the provider you chose. Never commit or share `data/` (it is in `.gitignore`).

# \- The server listens only on `127.0.0.1`, checks the Host header, and requires a custom header on every write request, so other websites cannot talk to it.

# \- Don't expose the port to the internet. GELA has no login.

# 

# \## Configuration

# 

# Change the port:

# 

# ```

# \# Mac / Linux

# PORT=3001 node server.js

# 

# \# Windows (cmd)

# set PORT=3001 \&\& node server.js

# ```

# 

# \## Troubleshooting

# 

# | Problem | Fix |

# |---|---|

# | `Port 3000 is busy` | Use another port (see above) |

# | `HTTP 401` in Test | Wrong or missing API key |

# | `HTTP 404` / model not found | Wrong model id for that provider |

# | `Network error: ENOTFOUND` | No internet, or wrong Base URL |

# | Ollama / LM Studio fails | Make sure the app is running and the model is loaded |

# | "No Leader / No Worker" warning | Add one in the Team tab |

# 

# \## Project structure

# 

# ```

# gela/

# &#x20; server.js          server, provider calls, orchestration

# &#x20; public/index.html  the whole UI

# &#x20; data/              created on first run (your settings + history)

# &#x20; start.bat          Windows launcher

# &#x20; start.sh           Mac / Linux launcher

# ```

# 

# \## Roadmap

# 

# \- \[ ] Streaming tokens

# \- \[ ] Per-agent tools

# \- \[ ] Saved team templates

# \- \[ ] Export runs (Markdown / JSON)

# \- \[ ] More providers

# \- \[ ] Cost and token tracking

# 

# \## Contributing

# 

# Pull requests are welcome. Fork the repo, make your change, and open a PR. Bug reports and ideas go in Issues.

# 

# \## Follow the project

# 

# Built by \*\*Ayush\*\*. Instagram: \[@elcohole](https://instagram.com/elcohole)

# 

# If GELA is useful to you, give it a star on GitHub.

# 

# \## License

# 

# MIT. See \[LICENSE](LICENSE).

