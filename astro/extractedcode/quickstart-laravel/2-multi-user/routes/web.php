<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Laravel\Socialite\Facades\Socialite;

Route::get('/login', function () {
    return view('login');
});

Route::get('/login/start', function () {
    return Socialite::driver('fusionauth')->enablePKCE()->redirect();
});

Route::get('/oauth-callback', function (Request $request) {
    $user = Socialite::driver('fusionauth')->enablePKCE()->user();

    $request->session()->regenerate();
    $request->session()->put('user', [
        'id' => $user->getId(),
        'name' => $user->getName() ?: 'writer',
    ]);

    return redirect('/');
});

Route::post('/logout', function (Request $request) {
    $request->session()->invalidate();

    return redirect(config('services.fusionauth.base_url').'/oauth2/logout?'.http_build_query([
        'client_id' => config('services.fusionauth.client_id'),
        'post_logout_redirect_uri' => url('/login'),
    ]));
});

Route::get('/', function (Request $request) {
    $user = $request->session()->get('user');
    if (! $user) {
        return redirect('/login');
    }

    $path = base_path("user_data/note-{$user['id']}.txt");

    return view('notes', [
        'name' => $user['name'],
        'note' => File::exists($path) ? File::get($path) : "Write a note, {$user['name']}.",
    ]);
});

Route::post('/', function (Request $request) {
    $user = $request->session()->get('user');
    if (! $user) {
        return redirect('/login');
    }

    File::ensureDirectoryExists(base_path('user_data'));
    File::put(base_path("user_data/note-{$user['id']}.txt"), $request->input('content', ''));

    return redirect('/');
});
