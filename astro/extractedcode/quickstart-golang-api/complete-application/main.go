package main

import (
	"encoding/json"
	"log"
	"net/http"
	"slices"
	"sync"
)

type message struct {
	UUID   string `json:"uuid"`
	UserID string `json:"userId"`
	Text   string `json:"text"`
}

var (
	mu       sync.Mutex
	messages = []message{
		{UUID: "00000000-0000-0000-0000-000000000001", UserID: "00000000-0000-0000-0000-222222222222", Text: "Welcome to the forum."},
	}
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /read", hasRole(read, "free", "premium"))
	mux.HandleFunc("POST /write", hasRole(write, "premium"))
	log.Println("API available at http://localhost:3000")
	log.Fatal(http.ListenAndServe(":3000", verifyJWT(mux)))
}

func read(w http.ResponseWriter, r *http.Request) {
	mu.Lock()
	defer mu.Unlock()
	writeJSON(w, http.StatusOK, messages)
}

func write(w http.ResponseWriter, r *http.Request) {
	var post message
	if err := json.NewDecoder(r.Body).Decode(&post); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	post.UserID = auth(r).Subject
	mu.Lock()
	defer mu.Unlock()
	i := slices.IndexFunc(messages, func(m message) bool { return m.UUID == post.UUID })
	if i >= 0 && messages[i].UserID != post.UserID {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "You may edit only your own posts."})
		return
	}
	if i >= 0 {
		messages[i] = post
	} else {
		messages = append(messages, post)
	}
	writeJSON(w, http.StatusOK, "Write successful")
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}
