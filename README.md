# Docs Editor

A web-based documentation/table editor with local autosave and GitHub integration. Users edit table definitions in the browser and submit them as Pull Requests to a separate docs repository.

## How it works

```
Browser  →  Cloudflare Worker  →  GitHub API  →  PR on docs repo
```

Two components deploy independently:

- **Frontend** — Vite app, auto-deployed to GitHub Pages on push to `main`
- **Cloudflare Worker** — serverless middleware that holds GitHub App credentials and calls the GitHub API on behalf of the browser (the private key cannot live in frontend code)

## Prerequisites

- GitHub account
- [Cloudflare account](https://dash.cloudflare.com/sign-up) (free tier works)
- Node.js 20+
- Wrangler CLI: `npm install -g wrangler`

---

## Setup

### 1. Fork and clone this repo

All config changes below go in your fork.

---

### 2. Create the docs repo

Create a new GitHub repository that will receive Pull Requests. It needs this structure:

```
table-definitions/
  data/
    .gitkeep
  definition/
    .gitkeep
```

The `.gitkeep` files are required — Git won't track empty directories, and the worker returns a 404 on `/tables` if these paths don't exist.

---

### 3. Create a GitHub App

1. Go to **GitHub Settings → Developer Settings → GitHub Apps → New GitHub App**
2. Fill in:
   - **Name**: anything (e.g. `my-docs-editor`)
   - **Homepage URL**: your fork's URL or any URL
   - **Webhooks**: uncheck **Active**
3. Set **Repository permissions**:
   - **Contents**: Read and write
   - **Pull requests**: Read and write
4. Under **Where can this GitHub App be installed?**, select **Only on this account**
5. Click **Create GitHub App**
6. Note the **App ID** shown at the top of the settings page
7. Scroll down and click **Generate a private key** — this downloads a `.pem` file

**Install the app on your docs repo:**

1. In the app settings sidebar, click **Install App**
2. Choose your account and select only the docs repo from Step 2
3. After installing, look at the browser URL: `https://github.com/settings/installations/XXXXXXXXX` — that number is your **Installation ID**

---

### 4. Convert the private key

GitHub issues private keys in PKCS#1 format. Cloudflare Workers requires PKCS#8. Run the included conversion script:

```bash
cd worker
node convert-key.js /path/to/your-downloaded-key.pem
```

This produces a `*-pkcs8.pem` file alongside the input. Keep both files out of version control — they're in `.gitignore`.

---

### 5. Deploy the Cloudflare Worker

**a. Authenticate Wrangler:**
```bash
npx wrangler login
```

**b. Update `worker/wrangler.toml`:**
```toml
[vars]
GITHUB_APP_ID          = "YOUR_APP_ID"
GITHUB_INSTALLATION_ID = "YOUR_INSTALLATION_ID"
GH_OWNER               = "your-github-username-or-org"
DOCS_REPO              = "your-docs-repo-name"
ALLOWED_ORIGIN         = "https://YOUR_USERNAME.github.io/YOUR_FORK_REPO_NAME"
```

> `ALLOWED_ORIGIN` must exactly match where your frontend will be hosted. For GitHub Pages it is `https://USERNAME.github.io/REPO_NAME` — include the repo path, no trailing slash.

**c. Add the private key as a Wrangler secret:**
```bash
cd worker
cat /path/to/your-key-pkcs8.pem | npx wrangler secret put GITHUB_PRIVATE_KEY
```

**d. Deploy:**
```bash
npx wrangler deploy
```

The output will show your Worker URL, e.g. `https://your-worker-name.YOUR_USERNAME.workers.dev`. Save it for the next step.

---

### 6. Configure the frontend

**a. Set the Worker URL** in [`src/github.ts`](src/github.ts) line 9:
```ts
const WORKER_URL = 'https://your-worker-name.YOUR_USERNAME.workers.dev';
```

**b. Set the base path** in [`vite.config.ts`](vite.config.ts) to match your fork's repo name:
```ts
base: '/YOUR_FORK_REPO_NAME/',
```

---

### 7. Deploy the frontend

Push to `main`. The [`deploy.yml`](.github/workflows/deploy.yml) workflow builds the app and pushes to the `gh-pages` branch automatically.

After the first run, enable GitHub Pages in your repo:

1. Go to **Settings → Pages**
2. Source: **Deploy from a branch**
3. Branch: **gh-pages** / **root**
4. Save

Your editor will be live at `https://YOUR_USERNAME.github.io/YOUR_FORK_REPO_NAME/`.

---

### 8. Add GitHub Actions secrets

The [`forward-submission.yml`](.github/workflows/forward-submission.yml) workflow forwards any files pushed to `submissions/` in this repo to the docs repo as a PR. It needs two repository secrets.

Go to **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `APP_ID` | Your GitHub App ID (same value as `GITHUB_APP_ID` in wrangler.toml) |
| `APP_PRIVATE_KEY` | Full contents of your PKCS#8 `.pem` file |

Also update the three hardcoded placeholders in [`.github/workflows/forward-submission.yml`](.github/workflows/forward-submission.yml) — search for `YOUR_GITHUB_USERNAME_OR_ORG` and `YOUR_DOCS_REPO_NAME`:

```yaml
# Line ~25
owner: your-github-username-or-org
repositories: your-docs-repo-name

# Line ~45
git clone https://x-access-token:${GH_TOKEN}@github.com/your-github-username-or-org/your-docs-repo-name.git prod-repo

# Line ~70
gh pr create --repo your-github-username-or-org/your-docs-repo-name \
```

---

## Configuration reference

| File / Location | Key | Description |
|---|---|---|
| `worker/wrangler.toml` | `GITHUB_APP_ID` | GitHub App ID |
| `worker/wrangler.toml` | `GITHUB_INSTALLATION_ID` | App installation ID on the docs repo |
| `worker/wrangler.toml` | `GH_OWNER` | GitHub username or org that owns the docs repo |
| `worker/wrangler.toml` | `DOCS_REPO` | Docs repo name |
| `worker/wrangler.toml` | `ALLOWED_ORIGIN` | Frontend URL — must match exactly, no trailing slash |
| Wrangler secret | `GITHUB_PRIVATE_KEY` | PKCS#8 private key for the GitHub App |
| `src/github.ts` | `WORKER_URL` | Deployed Cloudflare Worker URL |
| `vite.config.ts` | `base` | Must match your GitHub Pages repo path |
| Actions secret | `APP_ID` | Same as `GITHUB_APP_ID` |
| Actions secret | `APP_PRIVATE_KEY` | Same as `GITHUB_PRIVATE_KEY` Wrangler secret |
| `forward-submission.yml` | `owner` / `repositories` | Docs repo owner and name (3 places in file) |

---

## Development

```bash
npm install
npm run dev
```

For local worker development:
```bash
cd worker
npm install
npx wrangler dev
```

When testing locally, temporarily set `WORKER_URL` in `src/github.ts` to `http://localhost:8787`.

---

## License

MIT
