# adityakad.github.io

Source for my portfolio: **https://adityakad.github.io**

The home page is a drive round a small Bengaluru: scroll, and an auto-rickshaw takes you past one
building per project, from breakfast to night. Hand-built with Jekyll and three.js, no theme, no 3D
models: every building is drawn in code. Hosted on GitHub Pages.

## Structure

| Path | What it is |
|---|---|
| `index.html` | Home: the drive, experience, skills, about, contact |
| `assets/js/city.js` | The city: road, buildings, traffic, daylight, camera |
| `assets/js/ride.js` | Turns page scroll into driving; signs, meter, route, keyboard |
| `assets/js/main.js` | Menu, "Where to?" search, skills, diagrams, filters, contact form |
| `assets/js/festive.js` | December snow |
| `assets/css/main.css` | All styles |
| `_data/city.yml` | Each project's sign: name, colours, wording, search words, skills it proves |
| `_projects/*.md` | One case study per file |
| `_data/flows.yml`, `_includes/flows/` | Animated diagrams in the case studies |
| `_includes/play/`, `assets/css/play.css` | Playable demos on the project pages. Each has its own script, with the maths kept in a `*-core.js` file |
| `_data/experience.yml`, `_data/skills.yml` | Work history and skills |
| `assets/img/city/` | Still pictures of the city, used on other pages and as the fallback |

Visitors who prefer reduced motion, save data or have no WebGL 2 get the same stops as pictures.

### Adding a project

1. Write `_projects/my-project.md`. Copy the front matter from an existing one; `order` sets its place on the road.
2. Add its sign to `_data/city.yml`, under the same name as the file.
3. Draw its building in `assets/js/city.js`. The places are numbered in the same order.
4. Add a 1600x900 still of it to `assets/img/city/`, plus a 480x300 one ending in `-s`.

## Run locally

With Ruby:

```bash
bundle install
bundle exec jekyll serve
```

Or with Docker:

```bash
docker run --rm -v "$PWD:/srv/jekyll" -p 4000:4000 jekyll/jekyll:pages jekyll serve
```

Then open http://localhost:4000.
