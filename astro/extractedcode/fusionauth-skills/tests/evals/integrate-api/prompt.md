---
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
tags: [integrate]
---

My Express API on port 4000 gets requests from a React app that logs users in with our local FusionAuth on localhost:9011. How should the API check the access tokens it receives, and how should the React app store tokens and log users out?
