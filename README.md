# 3D model preview for DeepSeek Harness

A [DeepSeek Harness](https://github.com/deepseek-ai) plugin that adds a 3D
model renderer to the workspace file preview.

Click a `.glb`, `.gltf`, `.fbx`, `.obj`, `.stl` or `.ply` file in the workspace
file browser and the existing right-side preview pane renders it with
three.js. No separate page and no agent tool is involved.

- **View:** orbit, zoom, pan, reset view, grid, wireframe, auto-rotate.
- **Animation:** clip picker, play/pause, timeline scrub, 0.25×–2× speed, loop.
- **Facts:** meshes, vertices, triangles, material/texture counts.
- **Formats:** glTF/GLB, FBX, OBJ, STL, PLY.
- **glTF resources:** external `.bin` and texture references are read from the
  workspace and resolved automatically.
- **Limits:** 200 MB per model. Draco, meshopt and KTX2 decoders are not
  bundled; export an uncompressed glTF/GLB for those files.

## Use

1. Open a session.
2. Open the right sidebar and choose **Workspace files**.
3. Click a 3D model file. The preview pane shows the model and its animation
   controls.

The model is read through the Session's workspace files; nothing is uploaded.
The existing file preview decides which renderer handles the suffix, so 3D
files open automatically when this plugin is active.

## Install from source

```sh
git clone https://github.com/YOUR_NAME/dsh-3d-inspector.git
```

Then install the checkout as a Harness bundle, for example through the Harness
plugin manager with `install_bundle` and the absolute path to the checkout.
`client.js` is committed, so no build step is needed to use the plugin.

If you publish the package to npm, `install_bundle` can also take the package
spec instead of a path.

## Development

`client.js` is a prebuilt single-file bundle of three.js and the loaders.
Only the build needs Node.js and dev dependencies.

```sh
npm ci
npm run build
```

The build is deterministic: `devDependencies` pins `three` and `esbuild`, and
CI fails when `client.js` does not match the committed source.

Project layout:

| Path | Purpose |
|---|---|
| `index.js` | Host half (empty: this is a Client-only preview plugin) |
| `client-src.jsx` | Source of the document-preview renderer |
| `client.js` | Generated bundle loaded by the Web module loader |
| `build.mjs` | Deterministic bundle script |
| `locale/en.json`, `locale/zh.json` | Plugin title and description |
| `cordis.patch.yml` | Bundle installation row |

## License

MIT. The bundled `client.js` includes three.js and its example modules, which
are MIT-licensed; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
