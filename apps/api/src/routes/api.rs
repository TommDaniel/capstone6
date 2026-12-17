use laravel::prelude::*;
use laravel::routing::resource;

use crate::http::handlers::{agents, runs};

pub fn routes(route: &mut Router) {
    resource!(agents);
    resource!(runs::{index, show});
}
