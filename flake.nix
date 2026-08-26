{
  description = "enerby.dev - Dioxus SSG (WASM) -> Cloudflare Pages";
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
        # pkg-config y openssl son lo que pide dioxus-cli (y reqwest) para TLS.
        nativeBuildInputs = [ pkgs.pkg-config ];
        buildInputs = [ pkgs.openssl ];

        packages = with pkgs; [
          just
          cargo-audit
          # OJO: este rustc es el de nixpkgs, NO el de rustup. Es el unico que
          # trae wasm32-unknown-unknown, y fullstack compila a los dos targets:
          # el servidor a aarch64 nativo y el cliente a wasm32.
          rustc
          cargo
          rustfmt
          clippy
          rust-analyzer

          dioxus-cli          # el binario se llama 'dx'
          lld                 # wasm-ld: el rustc de nixpkgs NO trae rust-lld (2026-08-20)
          binaryen            # wasm-opt, adelgaza el bundle del cliente
          cacert

          # nodejs: SOLO para el CLI de Tailwind v4. nixpkgs se ha quedado en
          # tailwindcss 3.4.17 y este proyecto va en v4, donde la configuracion es
          # CSS-first (@theme dentro de input.css) y no hay tailwind.config.js. Bajar
          # a v3 seria retroceder, asi que el CLI viene por npm y node lo ejecuta.
          # Node vive AQUI, en el devshell, nunca en el sistema.
          nodejs_24

          # gitleaks: escaneo de secretos, BLOQUEANTE (methodOS ADR-0009 y CODE-5).
          # Se anadio el 2026-08-22 al descubrir que methodos-doctor daba CODE-5 por
          # cumplido solo porque el CI ejecuta `just ci` -- cierto para la accion
          # compuesta de methodOS, que si corre gitleaks, y falso para este repo, que
          # la ejecuta inline. Era un verde falso; ahora es verdad.
          gitleaks

          # wrangler: despliegue a Cloudflare Pages por direct upload. El build
          # git-conectado del proyecto compila dioxus-cli desde fuente en cada deploy y
          # supera el limite de 20 min de Pages (ultimo build de produccion que paso:
          # 2026-06-05). Mientras eso no se arregle, se sube desde aqui. Va en el
          # devshell y no global, para que la version quede fijada en flake.lock.
          wrangler

          # NOTA: aqui NO va wasm-bindgen-cli. El de nixpkgs es 0.2.121 y dx exige
          # que la version del CLI coincida EXACTAMENTE con la del crate del
          # proyecto. Ver el bloque de abajo en el shellHook.
        ];
        # BUILD-1: el entorno de compilacion lo declara el proyecto, no la maquina.
        # ~/.cargo/config.toml fuerza linker="clang" + -fuse-ld=<ruta absoluta a mold>
        # para TODO build de esta maquina. Dentro del devshell ese clang es el de
        # /usr/bin (sistema) mientras las librerias vienen del store de Nix, y el binario
        # resultante mezcla el loader del sistema con la glibc de Nix (2026-08-19):
        #
        #   symbol lookup error: .../glibc-2.42-67/lib/libc.so.6:
        #   undefined symbol: __tunable_is_initialized, version GLIBC_PRIVATE
        #
        # RUSTFLAGS es la UNICA con precedencia total: cuando esta definida, cargo ignora
        # build.rustflags y target.*.rustflags. Ni .cargo/config.toml del repo ni
        # CARGO_TARGET_*_RUSTFLAGS sirven: cargo FUSIONA esos arrays y llegan los dos
        # -fuse-ld juntos.
        #
        # Va VACIA, no con mold: este devshell compila a DOS targets y RUSTFLAGS se
        # aplica a ambos. Un -fuse-ld=mold llegaria tambien a wasm32-unknown-unknown, que
        # enlaza con rust-lld y no lo entiende. Si el enlazado nativo se vuelve lento, la
        # salida es un wrapper `cc-mold` como linker del target nativo, no tocar RUSTFLAGS.
        CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER = "cc";
        # El sysroot del rustc de nixpkgs no incluye rust-lld: el primer crate con
        # crate-type cdylib muere al enlazar wasm32 con un criptico "No such file or
        # directory" (descubierto 2026-08-20 en la primera build de Dioxus en GCP
        # x86_64; en aarch64 nunca se habia compilado un cdylib intermedio).
        CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_LINKER = "wasm-ld";
        CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER = "cc";
        RUSTFLAGS = "";


        shellHook = ''
          # dx descarga y cachea sus propias herramientas (wasm-bindgen, etc.).
          export XDG_CACHE_HOME="/workspace/.cache"
          mkdir -p "$XDG_CACHE_HOME"

          # DESVIACION DELIBERADA de la politica global del .bashrc, que apunta
          # CARGO_TARGET_DIR a /workspace/.cargo-target compartido entre proyectos.
          # dx espera sus artefactos en ./target/dx/... y con un target dir
          # compartido no los encuentra.
          #
          # Se hace con 'unset', no con "$PWD/target": $PWD se evalua al ENTRAR al
          # shell, asi que si entras desde otro directorio apuntaria al sitio
          # equivocado. Sin la variable, cargo usa su default, que es el target/
          # junto al Cargo.toml del proyecto. Como los proyectos viven en
          # /workspace, sigue estando en el volumen persistente.
          unset CARGO_TARGET_DIR

          # sccache (rustc-wrapper del ~/.cargo/config.toml) es incompatible con
          # la compilacion incremental. Se mantiene en 0, igual que en el resto.
          export CARGO_INCREMENTAL=0

          # --- wasm-bindgen: la trampa numero uno de Dioxus ---------------------
          # dx exige que wasm-bindgen-cli sea EXACTAMENTE la misma version que el
          # crate wasm-bindgen del Cargo.lock. Si no, falla al empaquetar el
          # cliente con "Incorrect wasm-bindgen-cli version".
          #
          # No se puede resolver bajando el crate: wasm-bindgen-futures y js-sys
          # arrastran hacia arriba y cargo rechaza el downgrade (verificado).
          # La salida es instalar el CLI de la version que pida el proyecto:
          #
          #   V=$(grep -A1 '^name = "wasm-bindgen"$' Cargo.lock | grep -oP '\d+\.\d+\.\d+')
          #   cargo install wasm-bindgen-cli --version "$V" --locked
          #
          # Queda en ~/.cargo/bin, fuera de Nix. Es la parte NO reproducible de
          # esta plantilla; si algun dia hace falta que lo sea, hay que hacer un
          # override de pkgs.wasm-bindgen-cli con esa version y sus hashes.
          if [ -f Cargo.lock ] && command -v wasm-bindgen >/dev/null 2>&1; then
            _wb_crate=$(grep -A1 '^name = "wasm-bindgen"$' Cargo.lock | grep -oP '\d+\.\d+\.\d+' | head -1)
            _wb_cli=$(wasm-bindgen --version 2>/dev/null | grep -oP '\d+\.\d+\.\d+' | head -1)
            if [ -n "$_wb_crate" ] && [ "$_wb_crate" != "$_wb_cli" ]; then
              echo "AVISO: wasm-bindgen crate $_wb_crate != CLI $_wb_cli"
              echo "       cargo install wasm-bindgen-cli --version $_wb_crate --locked"
            fi
          fi

          echo "rustc $(rustc --version | cut -d' ' -f2) desde $(command -v rustc)"
          echo "dx $(dx --version 2>/dev/null | tail -1)"
          echo "targets: $(rustc -vV | grep host | cut -d\  -f2) (servidor) + wasm32-unknown-unknown (cliente)"
          echo "target dir: ./target (default de cargo)"
        '';
        };
      });
    };
}
