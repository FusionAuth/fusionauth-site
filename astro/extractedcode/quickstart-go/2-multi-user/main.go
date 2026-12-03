package main

import (
	"context"
	"crypto/rand"
	"html/template"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/gorilla/sessions"
	"golang.org/x/oauth2"
)

const (
	dataDir       = "user_data"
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
		Scopes:       []string{oidc.ScopeOpenID, "profile"},
	}
	idTokenVerifier = provider.Verifier(&oidc.Config{ClientID: clientID})

	// Add Secure: true when the app runs on HTTPS.
	store.Options = &sessions.Options{Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode}

	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		log.Fatal(err)
	}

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
	var claims struct {
		GivenName  string `json:"given_name"`
		FamilyName string `json:"family_name"`
	}
	if err := idToken.Claims(&claims); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	name := strings.TrimSpace(claims.GivenName + " " + claims.FamilyName)
	if name == "" {
		name = "writer"
	}

	delete(session.Values, "state")
	delete(session.Values, "verifier")
	session.Values["userID"] = idToken.Subject
	session.Values["name"] = name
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

func currentUser(r *http.Request) (userID, name string, ok bool) {
	session, _ := store.Get(r, "notes")
	userID, ok = session.Values["userID"].(string)
	name, _ = session.Values["name"].(string)
	return userID, name, ok
}

func notePath(userID string) string {
	return filepath.Join(dataDir, "note-"+userID+".txt")
}

func showNote(w http.ResponseWriter, r *http.Request) {
	userID, name, ok := currentUser(r)
	if !ok {
		http.Redirect(w, r, "/login", http.StatusFound)
		return
	}
	note, err := os.ReadFile(notePath(userID))
	if err != nil {
		note = []byte("Write a note, " + name + ".")
	}
	page.Execute(w, map[string]string{"Name": name, "Note": string(note)})
}

func saveNote(w http.ResponseWriter, r *http.Request) {
	userID, _, ok := currentUser(r)
	if !ok {
		http.Redirect(w, r, "/login", http.StatusSeeOther)
		return
	}
	if err := os.WriteFile(notePath(userID), []byte(r.FormValue("content")), 0o644); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, "/", http.StatusSeeOther)
}
