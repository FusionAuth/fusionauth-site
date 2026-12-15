<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Notes</title>
</head>
<body>
    <h1>Welcome, {{ $name }}</h1>
    <form method="post" action="/">
        @csrf
        <label for="content">Your note</label><br>
        <textarea id="content" name="content" rows="8" cols="40">{{ $note }}</textarea><br>
        <button type="submit">Save Changes</button>
    </form>
    <form method="post" action="/logout">
        @csrf
        <button type="submit">Logout</button>
    </form>
</body>
</html>
