{
  description = "enerby.dev — Nuxt 4 / Vue 3 / TypeScript sobre Cloudflare Pages";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs = { self, nixpkgs }:
    let
      # Multi-sistema (ADR-0008): la MISMA configuracion en la dev instance aarch64 y en
      # cualquier maquina x86_64 (GCP, runners de CI). La identidad la da el flake.lock.
      sistemas = [ "aarch64-linux" "x86_64-linux" ];
      porSistema = f: nixpkgs.lib.genAttrs sistemas (system: f nixpkgs.legacyPackages.${system});
    in {
      devShells = porSistema (pkgs: {
        default = pkgs.mkShell {
        packages = with pkgs; [
          just
          nodejs_22
          pnpm
          typescript
          typescript-language-server
          vscode-langservers-extracted   # LSP de eslint, html, css, json
          biome                          # linter y formatter
          # wrangler de nixpkgs (4.93.0) va MUY por detras de npm (4.120.0) y le falta
          # 'login --device', el unico flujo headless que sirve sin navegador.
          # Declaralo como devDependency del proyecto:  pnpm add -D wrangler@latest
          # y usalo con 'pnpm exec wrangler'. Se deja aqui solo como respaldo.
          wrangler
          gitleaks                       # escaneo de secretos: el gate lo exige (ADR-0009)
          # Campaña CV LaTeX (CV-02). Tectonic compila con un bundle FIJADO y
          # cacheado: la verificación debe poder correr con --only-cached sin red.
          # Ver docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md.
          tectonic                       # motor LaTeX hermético (XeTeX + bundle)
          poppler-utils                  # pdffonts/pdfinfo: fuentes y metadatos del PDF
          qpdf                           # validación estructural del PDF
          mupdf                          # mutool: inspección del PDF
          actionlint                     # gate de los workflows de GitHub Actions
          shellcheck                     # gate de los scripts de shell
          # CV-25 (DOCX): pandoc compone el Word desde el ModeloCV, y unzip/zip
          # inspeccionan el OOXML y construyen el reference.docx del build.
          pandoc
          unzip
          zip
        ];
        shellHook = ''
          export npm_config_store_dir="/workspace/.cache/pnpm"

          # WRANGLER_HOME NO EXISTE en wrangler 4.x (verificado: solo aparece en source-maps).
          # Lo que si respeta es WRANGLER_CACHE_DIR. Y como aqui autenticamos por
          # CLOUDFLARE_API_TOKEN (no por OAuth), no hay estado de sesion que persistir.
          export WRANGLER_CACHE_DIR="/workspace/.cache/wrangler"
          mkdir -p "$WRANGLER_CACHE_DIR"

          echo "Node $(node --version) | pnpm $(pnpm --version) | biome $(biome --version 2>&1 | awk "{print \$2}")"
        '';
        };
      });
    };
}
