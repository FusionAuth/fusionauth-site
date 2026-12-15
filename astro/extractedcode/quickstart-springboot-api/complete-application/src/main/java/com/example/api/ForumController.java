package com.example.api;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ForumController {

    record Post(String uuid, String userId, String text) {}

    private final Map<String, Post> posts = new LinkedHashMap<>(Map.of(
        "00000000-0000-0000-0000-000000000001",
        new Post("00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-222222222222", "Welcome to the forum.")));

    @GetMapping("/read")
    Collection<Post> read() {
        return posts.values();
    }

    @PostMapping("/write")
    ResponseEntity<?> write(@RequestBody Post body, @AuthenticationPrincipal Jwt jwt) {
        String userId = jwt.getSubject();
        Post post = posts.get(body.uuid());
        if (post != null && !post.userId().equals(userId)) {
            return ResponseEntity.status(403).body(Map.of("error", "You may edit only your own posts."));
        }
        posts.put(body.uuid(), new Post(body.uuid(), userId, body.text()));
        return ResponseEntity.ok("Write successful");
    }
}
