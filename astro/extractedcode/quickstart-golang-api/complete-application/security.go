package main

import (
	"context"
	"log"
	"net/http"
	"slices"
	"strings"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/golang-jwt/jwt/v5"
)

const baseURL = "http://localhost:9011"
const clientID = "e9fdb985-9173-4e01-9d73-ac2d60d1dc8e"

type claims struct {
	jwt.RegisteredClaims
	Roles []string `json:"roles"`
}

type claimsKey struct{}

func verifyJWT(next http.Handler) http.Handler {
	jwks, err := keyfunc.NewDefault([]string{baseURL + "/.well-known/jwks.json"})
	if err != nil {
		log.Fatal(err)
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		accessToken, found := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !found || accessToken == "" {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Missing bearer token in authorization header"})
			return
		}
		token, err := jwt.ParseWithClaims(accessToken, &claims{}, jwks.Keyfunc,
			jwt.WithValidMethods([]string{"RS256"}), jwt.WithIssuer(baseURL), jwt.WithAudience(clientID))
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), claimsKey{}, token.Claims)))
	})
}

func auth(r *http.Request) *claims {
	return r.Context().Value(claimsKey{}).(*claims)
}

func hasRole(next http.HandlerFunc, roles ...string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if slices.ContainsFunc(auth(r).Roles, func(role string) bool { return slices.Contains(roles, role) }) {
			next(w, r)
			return
		}
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "You do not have a role with permissions to do this."})
	}
}
