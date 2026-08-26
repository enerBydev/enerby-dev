//! Root Layout
//! Puts it all together: Header + Main + Footer + Global Overlays

use crate::layouts::footer::Footer;
use crate::layouts::header::Header;
use crate::routes::Route;
use dioxus::prelude::*;

#[component]
pub fn RootLayout() -> Element {
    rsx! {
        div { class: "app-wrapper min-h-screen flex flex-col relative overflow-x-hidden",

            // Retícula ambiental: la de 38 px de los banners del kit, a su opacidad
            // exacta. Sustituye a scanlines y grain, que el kit prohíbe y que además
            // no tenían estilo porque el CSS que las definía no lo cargaba nadie.
            div { class: "reticula fixed inset-0 pointer-events-none z-0" }

            // Header
            Header {}

            // Main Content
            main { class: "main-content flex-grow relative z-10 animate-fade-in",
                Outlet::<Route> {}
            }

            // Footer
            Footer {}
        }
    }
}
