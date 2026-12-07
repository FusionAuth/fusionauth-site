package main

import (
	"context"
	"crypto/rand"
	"html/template"
	"log"
	"net/http"
	"net/url"
	"os"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/gorilla/sessions"
	"golang.org/x/oauth2"
)

const (
	notePath      = "note.txt"
	appURL        = "http://localhost:3000"
	fusionAuthURL = "http://localhost:9011"
	clientID      = "f0510a74-da7a-4101-a474-05e7f1d5ba7e"
	clientSecret  = "super-secret-secret-that-should-be-regenerated-for-production"
)

var (
	page = template.Must(template.ParseFiles("notes.html"))
	// A new key on every start, so restarting the app logs everyone out.
	store           = sessions.NewCookieStore([]byte(rand.Text()))
	oauthConfig     *oauth2.Config
	idTokenVerifier *oidc.IDTokenVerifier
)

func main() {
	provider, err := oidc.NewProvider(context.Background(), fusionAuthURL)
	if err != nil {
		log.Fatal(err)
	}
	oauthConfig = &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		Endpoint:     provider.Endpoint(),
		RedirectURL:  appURL + "/oauth-callback",
		Scopes:       []string{oidc.ScopeOpenID},
	}
	idTokenVerifier = provider.Verifier(&oidc.Config{ClientID: clientID})

	// Add Secure: true when the app runs on HTTPS.
	store.Options = &sessions.Options{Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode}

	http.HandleFunc("GET /{$}", showNote)
	http.HandleFunc("POST /{$}", saveNote)
	http.HandleFunc("GET /login", login)
	http.HandleFunc("GET /oauth-callback", oauthCallback)
	http.HandleFunc("POST /logout", logout)

	log.Println("Listening on http://localhost:3000")
	handler := http.NewCrossOriginProtection().Handler(http.DefaultServeMux)
	log.Fatal(http.ListenAndServe("localhost:3000", handler))
}

func login(w http.ResponseWriter, r *http.Request) {
	state := rand.Text()
	verifier := oauth2.GenerateVerifier()

	session, _ := store.Get(r, "notes")
	session.Values["state"] = state
	session.Values["verifier"] = verifier
	if err := session.Save(r, w); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, oauthConfig.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier)), http.StatusFound)
}

func oauthCallback(w http.ResponseWriter, r *http.Request) {
	session, _ := store.Get(r, "notes")
	state, _ := session.Values["state"].(string)
	verifier, _ := session.Values["verifier"].(string)
	if state == "" || r.URL.Query().Get("state") != state {
		http.Error(w, "Invalid login state", http.StatusBadRequest)
		return
	}

	token, err := oauthConfig.Exchange(r.Context(), r.URL.Query().Get("code"), oauth2.VerifierOption(verifier))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	rawIDToken, _ := token.Extra("id_token").(string)
	idToken, err := idTokenVerifier.Verify(r.Context(), rawIDToken)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	delete(session.Values, "state")
	delete(session.Values, "verifier")
	session.Values["userID"] = idToken.Subject
	if err := session.Save(r, w); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, "/", http.StatusFound)
}

func logout(w http.ResponseWriter, r *http.Request) {
	session, _ := store.Get(r, "notes")
	session.Options.MaxAge = -1
	session.Save(r, w)

	query := url.Values{
		"client_id":                {clientID},
		"post_logout_redirect_uri": {appURL + "/login"},
	}
	http.Redirect(w, r, fusionAuthURL+"/oauth2/logout?"+query.Encode(), http.StatusSeeOther)
}

func loggedIn(r *http.Request) bool {
	session, _ := store.Get(r, "notes")
	_, ok := session.Values["userID"].(string)
	return ok
}

func showNote(w http.ResponseWriter, r *http.Request) {
	if !loggedIn(r) {
		http.Redirect(w, r, "/login", http.StatusFound)
		return
	}
	note, _ := os.ReadFile(notePath)
	page.Execute(w, map[string]string{"Note": string(note)})
}

func saveNote(w http.ResponseWriter, r *http.Request) {
	if !loggedIn(r) {
		http.Redirect(w, r, "/login", http.StatusSeeOther)
		return
	}
	if err := os.WriteFile(notePath, []byte(r.FormValue("content")), 0o644); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, "/", http.StatusSeeOther)
}
