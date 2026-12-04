//! `POST /api/curl/parse`: turn a pasted `curl ...` command into a request the UI can open.
//!
//! Pure text transformation, no I/O: the parser lives in `postmin_core::share` and is the
//! same one used by collection import, so a pasted command lands in the editor with the
//! same interpretation it would have had inside an export file.

use axum::{response::IntoResponse, response::Response, Json};
use serde::Deserialize;
use serde_json::json;

const MAX_CURL: usize = 64 * 1024;

#[derive(Deserialize)]
pub struct ParseCurl {
    pub input: String,
    #[serde(default)]
    pub name: String,
}

pub async fn parse_curl(Json(body): Json<ParseCurl>) -> Response {
    if body.input.len() > MAX_CURL {
        return (
            axum::http::StatusCode::PAYLOAD_TOO_LARGE,
            Json(json!({
                "error": "too_large",
                "message": format!("perintah cURL {} byte melebihi batas 64 KB", body.input.len())
            })),
        )
            .into_response();
    }
    let name = if body.name.trim().is_empty() {
        "Imported request"
    } else {
        body.name.trim()
    };
    match postmin_core::share::from_curl(&body.input, name) {
        Ok(req) => Json(json!({ "request": req })).into_response(),
        Err(e) => (
            axum::http::StatusCode::BAD_REQUEST,
            Json(json!({ "error": "bad_curl", "message": e })),
        )
            .into_response(),
    }
}
