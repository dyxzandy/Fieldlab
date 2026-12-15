# Contributing to Fieldlab

A small reproducible experiment is the most useful starting point. [Report a bug or suggest a lab](https://github.com/dyxzandy/Fieldlab/issues/new/choose) with the setup, the quantity you measured, and the result you expected. Include units. Check exported files and screenshots for personal information before attaching them to a public issue.

## Browser

Use Node.js 22 or later. From the repository root, run

```sh
cd Browser
npm ci
npm test
npm run build
```

Open the rebuilt `Fieldlab.html` in the project root. Run a mechanics trial and a circuit, then try importing an [example SVG](examples). For a field map or guided experiment, check the measurements against a known case and verify the exported graph data. Make browser changes in [Browser](Browser) and include the rebuilt HTML and [PWA](PWA) directory with changes to the app. Serve the PWA directory from localhost or HTTPS to test installation. Confirm **Ready offline**, disconnect, reopen the lab and run a trial before reconnecting.

## Unity

Open the project in Unity 2022.3.62f1 and load [Classroom.unity](Assets/Scenes/Classroom.unity). Run **Fieldlab → Test experiment layouts**, **Fieldlab → Test DC circuits** and **Fieldlab → Test magnetism**. For motion changes, enter Play mode and run **Fieldlab → Test motion in Play mode** before starting a trial. Follow the [AR checks](docs/Manual.md#place-and-check-the-lab) for changes to tracking or placement.

## Changes that cross both apps

- Keep saved experiment and component IDs stable. Add new IDs at the end and set the display order independently.
- For a physics change, include an example with initial conditions, expected values and tolerances. Use the same simulator for each run of a comparison.
- For a file format change, import an older design and round-trip a new one in both directions.
- In a pull request, describe what changed, how you tested it and which devices you used. Include a screenshot for a visible change.

See the [source map](docs/Manual.md#source-map) and [model notes](docs/Manual.md#model-and-verification) for implementation details.
