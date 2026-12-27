# Mi Atril

**Mi Atril ("my music stand"): a free, ad-free guitar songbook.** Keep your songs with chords over the lyrics and read them on your phone: transpose, set the capo, switch between Spanish (Do, Re, Mi) and English (C, D, E) chord names, see how to play each chord, and export to PDF. No accounts, no server, no trackers.

[Versión en español](README.md)

| Library | Reader | Fingering | Dark mode |
|---|---|---|---|
| ![Library](screenshots/biblioteca.png) | ![Reader](screenshots/lector.png) | ![Fingering](screenshots/digitacion.png) | ![Dark mode](screenshots/lector-oscuro.png) |

## Features

- Chords aligned over the lyrics, scaled to fit the screen width.
- Transposition by semitones, capo with comfortable-shape suggestions (★), Spanish/English notation.
- **Sharps or flats, never mixed.** Sharps by default (Bb is shown as A#); configurable.
- **Setlists:** ordered song lists (More → Repertorios). Build, reorder and play them one after another with Previous and Next, or add songs from each song's menu. They are included in the backup.
- **Reading:** full-screen button (only the text and a circle to exit remain; double-tap starts or pauses autoscroll), two-column lyrics on wide screens, a metronome inside the song, and autoscroll down to 2 px/s for very slow songs. Android's Back button returns to the previous screen and only closes the app from the library.
- **Metronome:** 30–240 BPM, 4/4, 3/4, 2/4, 6/8 and 5/4, accented downbeat and tap tempo. It stops when you leave the screen.
- **Appearance:** automatic, light or dark; six accent colours and Standard, Paper or Black (for OLED) backgrounds, all checked for 4.5:1 contrast.
- **Tablature:** read and written inside the song (`{start_of_tab}` … `{end_of_tab}` blocks, or pasted ASCII rows, which are detected automatically). A grid editor covers guitar, Drop D, bass and ukulele with techniques (h, p, /, \\, b, ~). Tabs are not transposed, and the PDF splits wide ones at bars. Photo import with AI transcribes them too, and a button asks the AI for an approximate tab (a proposal you must check). No audio playback and no web search for tabs.
- **Tuner:** its own section with guitar (standard, Drop D, half and full step down, DADGAD, open G and D), bass, ukulele and chromatic. A4 is adjustable from 415 to 466 Hz, notes can show as Do Re Mi or C D E, with automatic or single-string mode and a reference tone. Audio is processed on the device: never stored or sent.
- **Chord mode:** tap a chord to see its guitar fingering with 3 to 6 common variants (open position, barre shapes from E, A, C, G and D, easy 4-string versions and power chords). Pick one from the thumbnails; the app remembers it for the chord strip and the PDF. All the song's chord shapes are shown at the start or the end, your choice.
- Autoscroll with adjustable speed; keeps the screen awake.
- PDF export (with chord diagrams), copy as text, full JSON backup.
- Editor with live preview; understands chords-over-lyrics and [ChordPro](https://www.chordpro.org/).
- **Considered motion:** screens slide smoothly (the song title travels from the list to the reader), the chord sheet opens with a spring and is dismissed by dragging it down, and buttons respond to touch. Only `transform` and `opacity` are animated, and everything is turned off when the system asks for *reduced motion*.
- Works offline and installs as an app.
- **Optional AI** with your own API key: turn a photo of a song into text, and find chords for plain lyrics.

## Use it

Web version on GitHub Pages: `https://YOUR-USER.github.io/YOUR-REPO/` (replace with your address once published).

- **Android (Chrome):** menu ⋮ → *Install app*. **iPhone/iPad (Safari):** Share → *Add to Home Screen*.
- **Android APK:** see *Releases*. Android asks to allow installs from unknown sources. It is not on Google Play.

Songs are stored **only on your device**. Export a backup from time to time, since browsers can clear their storage.

### Fill in chords (lyrics → song → chords)

The app never downloads chord pages itself. Paste your lyrics, open a search in your browser from step 2, copy the text of a chord page you choose, paste it in step 3, and Mi Atril re-places the chords over **your** lyrics (even adapted ones) without changing your words or inventing chords. It works without AI; AI only helps recognise the song and refine the result. *Share → Mi Atril* sends text from other apps to the assistant (installed PWA and APK).

### Local AI

*AI settings → OpenAI-compatible* has one-tap presets for Ollama (`http://localhost:11434/v1`, set `OLLAMA_ORIGINS`) and LM Studio (`http://localhost:1234/v1`). Model names are suggestions only. Good for tidying text and moving chords, not for recalling songs or reading photos. Tested only with simulated responses.

## Optional AI (bring your own key)

Off until you add an API key in *Ajustes de IA* (AI settings). Providers: Anthropic (Claude), OpenAI, Google Gemini, or any OpenAI-compatible server (OpenRouter, Groq, Ollama, LM Studio…). The key stays on your device and is sent only to the chosen provider along with the photo or lyrics you choose to process; usage is billed to your account there. Web search works with Anthropic, OpenAI and Gemini (it must be enabled on your account); compatible servers have none, so the app warns that chords come from the model's memory. Models that cannot read images hide the *Desde foto* button. Model names change often, so they are editable and there is a *Probar conexión* (test) button. Providers were tested only against mocked responses, not real accounts. Chord suggestions are **proposals to check by ear**; if no reliable chords are found, none are invented. Only use it with material you may copy for personal use.

## Publish your own copy

Fork or upload the repo, then *Settings → Pages → Source: GitHub Actions* (the *Publicar la web* workflow deploys on every push to `main`). For the APK: *Actions → APK de Android → Run workflow*, or publish a release / push a tag like `v1.1.0` and the APK appears in *Releases* with a `.sha256` file and generated notes. To keep updates installable over older versions, sign with your own key: create a keystore with `keytool -genkeypair -v -keystore miatril.jks -alias miatril -keyalg RSA -keysize 2048 -validity 10000`, then add the repository secrets `KEYSTORE_BASE64` (`base64 -w0 miatril.jks`), `KS_PASS`, `KS_ALIAS`, `KS_KEY_PASS`. Never commit the keystore, and keep a backup: without it you cannot ship updates. Without the secrets the APK uses a throwaway debug key. Release flow: bump `package.json`, update `CHANGELOG.md`, run `python3 build.py`, tag `vX.Y.Z` (the tag becomes the app version). To enable *Buscar actualizaciones* in the app, set `{"repo": "user/repo"}` in `project.json`.

## Development

No runtime dependencies. `python3 build.py` generates `docs/` and `dist/`; `npm test` runs the logic tests (needs `qpdf` and `poppler-utils`); UI tests use Playwright with a mocked API.

## Supporting the project

To support this project: [ko-fi.com/lazylom](https://ko-fi.com/lazylom). It is voluntary and the app works the same without it.

Mi Atril is free and will stay free. To offer a way to contribute in your copy, fill in `support.json` with `https` links (Ko-fi, Liberapay, GitHub Sponsors…) and `.github/FUNDING.yml`. An empty list shows nothing. Payments happen on the platform's own site, never inside the app. If you publish on Google Play, check its payments policy on external donation links first.

## Content policy

The repository does not and will not include a song catalog (most lyrics and chord charts are copyrighted) nor scrapers for other sites. Examples are traditional songs. No ads, no trackers.

## License

[GNU GPL v3.0 or later](LICENSE).
