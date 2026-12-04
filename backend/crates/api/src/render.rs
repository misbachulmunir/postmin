//! `POST /api/render`: resolve `{{vars}}` without sending. Always masked.
//!
//! There is deliberately no "reveal" mode: a resolved secret leaving the process over
//! HTTP is a leak no matter who asked. The real values are only ever used inside
//! `/proxy/send`, on the way out to the target.

use crate::auth::Auth;
use crate::AppState;
use axum::{extract::State, response::IntoResponse, response::Response, Json};
use postmin_core::{Request as CoreRequest, Var};
use serde::Deserialize;
use serde_json::json;
use std::collections::BTreeMap;

#[derive(Deserialize)]
pub struct RenderBody {
    pub request: CoreRequest,
    #[serde(default)]
    pub vars: BTreeMap<String, Var>,
    /// Load secret values from this workspace's environment before resolving.
    #[serde(default)]
    pub workspace_id: Option<i64>,
    /// Environment aktif; tanpa id, environment pertama workspace.
    #[serde(default)]
    pub environment_id: Option<i64>,
}

pub async fn render(
    State(state): State<AppState>,
    auth: Option<Auth>,
    Json(body): Json<RenderBody>,
) -> Response {
    let mut vars = body.vars;
    // Secret values are absent from the client payload by design; fetch them here.
    // `workspace_id` berasal dari klien: cek keanggotaan dulu, karena meresolve secret
    // (walau ter-mask) tetap tidak boleh dilakukan untuk workspace orang lain.
    if let Some(ws) = body.workspace_id {
        match auth.as_ref() {
            Some(a) => {
                if let Err(r) = crate::routes_data::require_read(&state.db, a.0.user_id, ws).await {
                    return *r;
                }
            }
            None => {
                return (
                    axum::http::StatusCode::UNAUTHORIZED,
                    Json(json!({
                        "error": "unauthorized",
                        "message": "login diperlukan untuk membaca environment"
                    })),
                )
                    .into_response()
            }
        }
        let env_id =
            crate::routes_data::environment_scope(&state.db, ws, body.environment_id).await;
        if let Some(env_id) = env_id {
            if let Ok(secrets) =
                crate::routes_share::load_secrets(&state.db, &state.secrets, env_id).await
            {
                for (k, v) in secrets {
                    vars.insert(k, v);
                }
            }
        }
    }

    let scopes: Vec<&BTreeMap<String, Var>> = vec![&vars];
    // Masked resolution: the mask is applied while substituting, so the real value is
    // never materialised into the response string at all.
    let rendered = postmin_core::render_masked(&body.request, &scopes);

    Json(json!({
        "url": rendered.url,
        "headers": rendered.headers,
        "missing": rendered.missing,
    }))
    .into_response()
}
