use crate::components::blog::BlogPost;
use crate::i18n::Language;
use dioxus::prelude::*;

#[component]
pub fn BlogPostContent(post: BlogPost, lang: Language) -> Element {
    rsx! {
        // La tipografía de prosa vive en input.css (.prosa). Antes había aquí un
        // bloque <style> con !important «to bypass CSS pipeline issues»: un parche
        // sobre un pipeline que ya no existe, y que además fijaba colores fuera de
        // la paleta del kit.
        article { class: "prosa",
            div { dangerous_inner_html: "{post.content(&lang)}" }
        }
    }
}
