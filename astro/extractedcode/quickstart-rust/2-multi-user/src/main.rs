use actix_session::{storage::CookieSessionStore, Session, SessionMiddleware};
use actix_web::{
    cookie::Key, error, get, http::header, post, web, App, HttpResponse, HttpServer,
};
use openidconnect::core::{CoreClient, CoreProviderMetadata, CoreResponseType};
use openidconnect::{
    reqwest, url::Url, AuthenticationFlow, AuthorizationCode, ClientId, ClientSecret, CsrfToken,
    EndpointMaybeSet, EndpointNotSet, EndpointSet, IssuerUrl, Nonce, PkceCodeChallenge,
    PkceCodeVerifier, RedirectUrl, Scope,
};
use serde::Deserialize;
use std::fs;
use std::path::PathBuf;

const FUSIONAUTH_URL: &str = "http://localhost:9011";
const CLIENT_ID: &str = "f0510a74-da7a-4101-a474-05e7f1d5ba7e";
const CLIENT_SECRET: &str = "super-secret-secret-that-should-be-regenerated-for-production";
const CALLBACK_URL: &str = "http://localhost:3000/oauth-callback";
const LOGOUT_REDIRECT_URL: &str = "http://localhost:3000/login";

type FusionAuthClient =
    CoreClient<EndpointSet, EndpointNotSet, EndpointNotSet, EndpointNotSet, EndpointMaybeSet, EndpointMaybeSet>;

struct AppState {
    client: FusionAuthClient,
    http: reqwest::Client,
}

#[derive(Deserialize)]
struct NoteForm {
    content: String,
    csrf_token: String,
}

#[derive(Deserialize)]
struct LogoutForm {
    csrf_token: String,
}

#[derive(Deserialize)]
struct CallbackQuery {
    code: String,
    state: String,
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn note_path(user_id: &str) -> PathBuf {
    PathBuf::from("user_data").join(format!("note-{user_id}.txt"))
}

fn redirect(location: &str) -> HttpResponse {
    HttpResponse::SeeOther()
        .insert_header((header::LOCATION, location))
        .finish()
}

fn html(body: String) -> HttpResponse {
    HttpResponse::Ok().content_type("text/html; charset=utf-8").body(body)
}

fn check_csrf(session: &Session, token: &str) -> actix_web::Result<()> {
    match session.get::<String>("csrf_token")? {
        Some(expected) if expected == token => Ok(()),
        _ => Err(error::ErrorBadRequest("Invalid CSRF token")),
    }
}

#[get("/login")]
async fn login_page() -> HttpResponse {
    html(r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Log in</title>
</head>
<body>
    <h1>Log in to Notes</h1>
    <a href="/login/start">Log in with FusionAuth</a>
</body>
</html>"#
        .to_string())
}

#[get("/login/start")]
async fn login_start(state: web::Data<AppState>, session: Session) -> actix_web::Result<HttpResponse> {
    let (pkce_challenge, pkce_verifier) = PkceCodeChallenge::new_random_sha256();
    let (auth_url, csrf_state, nonce) = state
        .client
        .authorize_url(
            AuthenticationFlow::<CoreResponseType>::AuthorizationCode,
            CsrfToken::new_random,
            Nonce::new_random,
        )
        .add_scope(Scope::new("profile".to_string()))
        .set_pkce_challenge(pkce_challenge)
        .url();

    session.insert("oauth_state", csrf_state.secret())?;
    session.insert("nonce", nonce.secret())?;
    session.insert("pkce_verifier", pkce_verifier.secret())?;
    Ok(redirect(auth_url.as_str()))
}

#[get("/oauth-callback")]
async fn oauth_callback(
    state: web::Data<AppState>,
    session: Session,
    query: web::Query<CallbackQuery>,
) -> actix_web::Result<HttpResponse> {
    let (Some(expected_state), Some(nonce), Some(pkce_verifier)) = (
        session.remove_as::<String>("oauth_state").and_then(Result::ok),
        session.remove_as::<String>("nonce").and_then(Result::ok),
        session.remove_as::<String>("pkce_verifier").and_then(Result::ok),
    ) else {
        return Ok(redirect("/login"));
    };
    if query.state != expected_state {
        return Err(error::ErrorBadRequest("Invalid state"));
    }

    let token_response = state
        .client
        .exchange_code(AuthorizationCode::new(query.code.clone()))
        .map_err(error::ErrorInternalServerError)?
        .set_pkce_verifier(PkceCodeVerifier::new(pkce_verifier))
        .request_async(&state.http)
        .await
        .map_err(error::ErrorUnauthorized)?;

    let id_token = token_response
        .extra_fields()
        .id_token()
        .ok_or_else(|| error::ErrorUnauthorized("No ID token in response"))?;
    let claims = id_token
        .claims(&state.client.id_token_verifier(), &Nonce::new(nonce))
        .map_err(error::ErrorUnauthorized)?;

    session.renew();
    let first_name = claims.given_name().and_then(|name| name.get(None));
    let last_name = claims.family_name().and_then(|name| name.get(None));
    let name = format!(
        "{} {}",
        first_name.map(|name| name.as_str()).unwrap_or_default(),
        last_name.map(|name| name.as_str()).unwrap_or_default()
    );
    let name = if name.trim().is_empty() { "writer" } else { name.trim() };

    session.insert("user_id", claims.subject().as_str())?;
    session.insert("name", name)?;
    session.insert("csrf_token", CsrfToken::new_random().secret())?;
    Ok(redirect("/"))
}

#[get("/")]
async fn index(session: Session) -> actix_web::Result<HttpResponse> {
    let Some(user_id) = session.get::<String>("user_id")? else {
        return Ok(redirect("/login"));
    };
    let name = session.get::<String>("name")?.unwrap_or_default();
    let csrf_token = session.get::<String>("csrf_token")?.unwrap_or_default();
    let note = fs::read_to_string(note_path(&user_id))
        .unwrap_or_else(|_| format!("Write a note, {name}."));
    Ok(html(format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Notes</title>
</head>
<body>
    <h1>Welcome, {name}</h1>
    <form method="post" action="/">
        <input type="hidden" name="csrf_token" value="{csrf_token}">
        <label for="content">Your note</label><br>
        <textarea id="content" name="content" rows="8" cols="40">{note}</textarea><br>
        <button type="submit">Save Changes</button>
    </form>
    <form method="post" action="/logout">
        <input type="hidden" name="csrf_token" value="{csrf_token}">
        <button type="submit">Logout</button>
    </form>
</body>
</html>"#,
        csrf_token = escape(&csrf_token),
        name = escape(&name),
        note = escape(&note),
    )))
}

#[post("/")]
async fn save(session: Session, form: web::Form<NoteForm>) -> actix_web::Result<HttpResponse> {
    let Some(user_id) = session.get::<String>("user_id")? else {
        return Ok(redirect("/login"));
    };
    check_csrf(&session, &form.csrf_token)?;
    fs::create_dir_all("user_data")?;
    fs::write(note_path(&user_id), &form.content)?;
    Ok(redirect("/"))
}

#[post("/logout")]
async fn logout(session: Session, form: web::Form<LogoutForm>) -> actix_web::Result<HttpResponse> {
    check_csrf(&session, &form.csrf_token)?;
    session.purge();
    let logout_url = Url::parse_with_params(
        &format!("{FUSIONAUTH_URL}/oauth2/logout"),
        &[("client_id", CLIENT_ID), ("post_logout_redirect_uri", LOGOUT_REDIRECT_URL)],
    )
    .map_err(error::ErrorInternalServerError)?;
    Ok(redirect(logout_url.as_str()))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let http = reqwest::ClientBuilder::new()
        // prevents SSRF through redirects, as recommended by the openidconnect crate
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("Failed to build HTTP client");
    let metadata = CoreProviderMetadata::discover_async(
        IssuerUrl::new(FUSIONAUTH_URL.to_string()).unwrap(),
        &http,
    )
    .await
    .expect("Failed to read FusionAuth's OpenID Connect configuration");
    let client = CoreClient::from_provider_metadata(
        metadata,
        ClientId::new(CLIENT_ID.to_string()),
        Some(ClientSecret::new(CLIENT_SECRET.to_string())),
    )
    .set_redirect_uri(RedirectUrl::new(CALLBACK_URL.to_string()).unwrap());

    let state = web::Data::new(AppState { client, http });
    let key = Key::generate();
    HttpServer::new(move || {
        App::new()
            .app_data(state.clone())
            .wrap(
                SessionMiddleware::builder(CookieSessionStore::default(), key.clone())
                    // the app runs on plain HTTP during development
                    .cookie_secure(false)
                    .build(),
            )
            .service(login_page)
            .service(login_start)
            .service(oauth_callback)
            .service(index)
            .service(save)
            .service(logout)
    })
    .bind(("localhost", 3000))?
    .run()
    .await
}
