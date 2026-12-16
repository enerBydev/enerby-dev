# Fuentes vendorizadas del CV

Estas son las fuentes REALES que consume el CV LaTeX. **No** se usan las WOFF2 de
`public/fonts/`: XeTeX (Tectonic) no las entiende.

Origen: los paquetes del nixpkgs fijado por `flake.lock` (nixos-unstable,
rev `56c02bc00adcf003215cc4bd996d6efaf4cff188`).

| Archivo | Peso | Origen |
|---|---|---|
| `Jost-300-Light.ttf` | Light 300 | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `Jost-400-Book.ttf` | Book 400 | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `Jost-500-Medium.ttf` | Medium 500 | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `JetBrainsMono-Regular.ttf` | Regular 400 | `nixpkgs#jetbrains-mono` 2.304 · `share/fonts/truetype/` |

Licencias: SIL Open Font License 1.1 (`OFL-Jost.txt`, `OFL-JetBrainsMono.txt`).
Créditos de JetBrains Mono: `AUTORES-JetBrainsMono.txt`.

SHA256:

```text
88027c9e1ff51b10373b950c962d2430b38523a76496a6d8cdc65ccd99408d6e  Jost-300-Light.ttf
60de951651870fd2dbbd099a96f9321f183171cd7d73047905787f37d2ec2a13  Jost-400-Book.ttf
70a969b31bb2089340e442d4520f1b418eb389b881418451d22824a389648a31  Jost-500-Medium.ttf
c5d0ee74c4e0d7705e4c5790b477e2d336e39d390dc379588f5a2b929bc56c66  JetBrainsMono-Regular.ttf
```

Detalle de toolchain, bundle y verificación: `docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md`.