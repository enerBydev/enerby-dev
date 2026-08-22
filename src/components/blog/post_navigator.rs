use crate::components::atoms::{Button, ButtonVariant};
use crate::routes::Route;
use dioxus::prelude::*;

#[component]
pub fn BlogPostNavigator() -> Element {
    rsx! {
        nav { class: "mb-12 flex justify-start",
            Button {
                variant: ButtonVariant::Ghost,
                to: Route::BlogPage {},
                "← Back to Blog"
            }
        }
    }
}
