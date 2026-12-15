<?php
require __DIR__ . '/vendor/autoload.php';

use League\OAuth2\Client\Provider\GenericProvider;

$config = require __DIR__ . '/config.php';
$provider = new GenericProvider([
    'clientId' => $config['clientId'],
    'clientSecret' => $config['clientSecret'],
    'redirectUri' => $config['redirectUri'],
    'urlAuthorize' => $config['fusionAuthUrl'] . '/oauth2/authorize',
    'urlAccessToken' => $config['fusionAuthUrl'] . '/oauth2/token',
    'urlResourceOwnerDetails' => $config['fusionAuthUrl'] . '/oauth2/userinfo',
    'scopes' => ['openid', 'profile'],
    'scopeSeparator' => ' ',
    'pkceMethod' => GenericProvider::PKCE_METHOD_S256,
]);

function redirect(string $url): never
{
    header('Location: ' . $url, true, 303);
    exit;
}

session_start();
$_SESSION['csrf_token'] ??= bin2hex(random_bytes(32));
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';

if ($isPost && !hash_equals($_SESSION['csrf_token'], $_POST['csrf_token'] ?? '')) {
    http_response_code(400);
    exit('Invalid CSRF token');
}

if ($path === '/login/start') {
    $authorizationUrl = $provider->getAuthorizationUrl();
    $_SESSION['oauth_state'] = $provider->getState();
    $_SESSION['oauth_pkce_code'] = $provider->getPkceCode();
    redirect($authorizationUrl);
}

if ($path === '/oauth-callback') {
    if (!isset($_GET['code'], $_GET['state'], $_SESSION['oauth_state']) || $_GET['state'] !== $_SESSION['oauth_state']) {
        http_response_code(400);
        exit('Invalid login response');
    }
    $provider->setPkceCode($_SESSION['oauth_pkce_code']);
    $accessToken = $provider->getAccessToken('authorization_code', ['code' => $_GET['code']]);
    $user = $provider->getResourceOwner($accessToken)->toArray();

    session_regenerate_id(true);
    unset($_SESSION['oauth_state'], $_SESSION['oauth_pkce_code']);
    $_SESSION['user_id'] = $user['sub'];
    $_SESSION['user_name'] = trim(($user['given_name'] ?? '') . ' ' . ($user['family_name'] ?? '')) ?: 'writer';
    redirect('/');
}

if ($path === '/logout' && $isPost) {
    session_destroy();
    redirect($config['fusionAuthUrl'] . '/oauth2/logout?' . http_build_query(['client_id' => $config['clientId']]));
}

if ($path === '/login') { ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Log in</title>
</head>
<body>
    <h1>Log in to Notes</h1>
    <a href="/login/start">Log in with FusionAuth</a>
</body>
</html>
<?php
    exit;
}

if (!isset($_SESSION['user_id'])) {
    redirect('/login');
}

$name = $_SESSION['user_name'];
$noteFile = __DIR__ . '/user_data/note-' . $_SESSION['user_id'] . '.txt';

if ($isPost) {
    if (!is_dir(__DIR__ . '/user_data')) {
        mkdir(__DIR__ . '/user_data');
    }
    file_put_contents($noteFile, $_POST['content'] ?? '');
    redirect('/');
}

$note = is_file($noteFile) ? file_get_contents($noteFile) : "Write a note, $name.";
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Notes</title>
</head>
<body>
    <h1>Welcome, <?= htmlspecialchars($name) ?></h1>
    <form method="post" action="/">
        <input type="hidden" name="csrf_token" value="<?= $_SESSION['csrf_token'] ?>">
        <label for="content">Your note</label><br>
        <textarea id="content" name="content" rows="8" cols="40"><?= htmlspecialchars($note) ?></textarea><br>
        <button type="submit">Save Changes</button>
    </form>
    <form method="post" action="/logout">
        <input type="hidden" name="csrf_token" value="<?= $_SESSION['csrf_token'] ?>">
        <button type="submit">Logout</button>
    </form>
</body>
</html>
