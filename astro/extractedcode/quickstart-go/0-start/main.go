package main

import (
	"html/template"
	"log"
	"net/http"
	"os"
)

const notePath = "note.txt"

var page = template.Must(template.ParseFiles("notes.html"))

func main() {
	http.HandleFunc("GET /{$}", showNote)
	http.HandleFunc("POST /{$}", saveNote)

	log.Println("Listening on http://localhost:3000")
	log.Fatal(http.ListenAndServe("localhost:3000", nil))
}

func showNote(w http.ResponseWriter, r *http.Request) {
	note, _ := os.ReadFile(notePath)
	page.Execute(w, map[string]string{"Note": string(note)})
}

func saveNote(w http.ResponseWriter, r *http.Request) {
	if err := os.WriteFile(notePath, []byte(r.FormValue("content")), 0o644); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, "/", http.StatusSeeOther)
}
