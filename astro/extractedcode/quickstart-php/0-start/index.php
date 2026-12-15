<?php
$noteFile = __DIR__ . '/note.txt';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    file_put_contents($noteFile, $_POST['content'] ?? '');
    header('Location: /', true, 303);
    exit;
}

$note = is_file($noteFile) ? file_get_contents($noteFile) : '';
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Notes</title>
</head>
<body>
    <h1>Notes</h1>
    <form method="post" action="/">
        <label for="content">Your note</label><br>
        <textarea id="content" name="content" rows="8" cols="40"><?= htmlspecialchars($note) ?></textarea><br>
        <button type="submit">Save Changes</button>
    </form>
</body>
</html>
