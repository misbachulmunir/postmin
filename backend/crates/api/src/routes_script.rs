//! `POST /api/script/run`: run a post-response script (tests) against a response the
//! browser already holds.
//!
//! The proxy streams the response body, so tests cannot see it server-side without
//! buffering 50 MB. Instead the client posts the body it already received. Nothing is
//! trusted: the script gets only the object handed to it, and the sandbox has no network.

use crate::auth::Auth;
use crate::AppState;
use axum::{extract::State, response::IntoResponse, response::Response, Json};
use postmin_core::script::{Host, LogLine, TestResult};
use postmin_core::Var;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use std::time::Duration;

/// A 50 MB body would be pointless to script against and expensive to parse.
const MAX_BODY: usize = 8 * 1024 * 1024;

#[derive(Deserialize)]
pub struct RunScript {
    pub script: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub status: Option<u16>,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    #[serde(default)]
    pub body: String,
    #[serde(default)]
    pub ms: u64,
    #[serde(default)]
    pub vars: BTreeMap<String, Var>,
    /// Load this workspace's environment secrets into the script's variable scope.
    #[serde(default)]
    pub workspace_id: Option<i64>,
    /// Environment aktif; tanpa id, environment pertama workspace.
    #[serde(default)]
    pub environment_id: Option<i64>,
}

#[derive(Serialize)]
struct RunResult {
    tests: Vec<TestResult>,
    logs: Vec<LogLine>,
    set: BTreeMap<String, String>,
    unset: Vec<String>,
    error: Option<String>,
}

pub async fn run_script(
    State(state): State<AppState>,
    auth: Auth,
    Json(body): Json<RunScript>,
) -> Response {
    if body.script.trim().is_empty() {
        return Json(json!({
            "tests": [], "logs": [], "set": {}, "unset": [], "error": null
        }))
        .into_response();
    }
    if body.body.len() > MAX_BODY {
        return (
            axum::http::StatusCode::PAYLOAD_TOO_LARGE,
            Json(json!({
                "error": "too_large",
                "message": format!("body {} byte melebihi batas skrip 8 MB", body.body.len())
            })),
        )
            .into_response();
    }

    let mut vars = body.vars;
    // Secrets are absent from the browser payload by design; the script may reference
    // them and must not see them leak back out (only names are returned).
    //
    // `workspace_id` dikirim klien, jadi keanggotaan wajib dicek: tanpa itu siapa pun
    // bisa menjalankan skrip dengan secret workspace lain di scope-nya.
    if let Some(ws) = body.workspace_id {
        if let Err(r) = crate::routes_data::require_read(&state.db, auth.0.user_id, ws).await {
            return *r;
        }
        let env_id =
            crate::routes_data::environment_scope(&state.db, ws, body.environment_id).await;
        if let Some(env_id) = env_id {
            if let Ok(secrets) =
                crate::routes_share::load_secrets(&state.db, &state.secrets, env_id).await
            {
                for (k, v) in secrets {
                    vars.entry(k).or_insert(v);
                }
            }
        }
    }

    let host = Host {
        method: body.method,
        url: postmin_core::mask_url(&body.url),
        status: body.status,
        headers: body.headers,
        body: body.body,
        ms: body.ms,
    };
    let out = postmin_core::script::run(&body.script, &host, &vars, Duration::from_secs(5));

    // A script can write a secret variable; echo only that it changed, never the value.
    let set: BTreeMap<String, String> = out
        .set
        .iter()
        .map(|(k, v)| {
            let secret = vars.get(k).map(|x| x.secret).unwrap_or(false);
            (
                k.clone(),
                if secret {
                    "••••".into()
                } else {
                    v.clone()
                },
            )
        })
        .collect();

    Json(RunResult {
        tests: out.tests,
        logs: out.logs,
        set,
        unset: out.unset,
        error: out.error,
    })
    .into_response()
}
