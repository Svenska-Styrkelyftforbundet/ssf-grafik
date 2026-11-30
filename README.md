# ssf-grafik

Svensk Styrkelyft – tävlingsgrafik (prototyp).

## Live

| Källa | URL |
| --- | --- |
| **main** | https://svenska-styrkelyftforbundet.github.io/ssf-grafik/ |
| PR-förhandsvisning | `…/ssf-grafik/pr-preview/pr-<nummer>/` |
| Branch-förhandsvisning | `…/ssf-grafik/preview/<branch>/` |

Öppna [index.html](index.html) lokalt eller använd den publicerade Pages-sidan.

## Deployment

GitHub Actions publicerar automatiskt till GitHub Pages (`gh-pages`-branchen):

- Push till **main** → root (`/ssf-grafik/`)
- **Pull requests** → `pr-preview/pr-<n>/` (tas bort när PR stängs)
- Push till **andra brancher** → `preview/<branch-slug>/`

Repo-inställningar som krävs:

1. **Settings → Pages**: Source = Deploy from a branch → `gh-pages` / `/ (root)`
2. **Settings → Actions → General → Workflow permissions**: Read and write permissions
