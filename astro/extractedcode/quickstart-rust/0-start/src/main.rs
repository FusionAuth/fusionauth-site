use actix_web::{get, http::header, post, web, App, HttpResponse, HttpServer};
use serde::Deserialize;
use std::fs;

const NOTE_PATH: &str = "note.txt";

#[derive(Deserialize)]
struct NoteForm {
    content: String,
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

#[get("/")]
async fn index() -> HttpResponse {
    let note = fs::read_to_string(NOTE_PATH).unwrap_or_default();
    HttpResponse::Ok().content_type("text/html; charset=utf-8").body(format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Notes</title>
</head>
<body>
    <h1>Notes</h1>
    <form method="post" action="/">
        <label for="content">Your note</label><br>
        <textarea id="content" name="content" rows="8" cols="40">{}</textarea><br>
        <button type="submit">Save Changes</button>
    </form>
</body>
</html>"#,
        escape(&note)
    ))
}

#[post("/")]
async fn save(form: web::Form<NoteForm>) -> std::io::Result<HttpResponse> {
    fs::write(NOTE_PATH, &form.content)?;
    Ok(HttpResponse::SeeOther()
        .insert_header((header::LOCATION, "/"))
        .finish())
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    HttpServer::new(|| App::new().service(index).service(save))
        .bind(("localhost", 3000))?
        .run()
        .await
}
