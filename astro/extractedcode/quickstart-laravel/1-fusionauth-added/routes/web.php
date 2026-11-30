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
    $request->session()->put('user', ['id' => $user->getId()]);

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
    if (! $request->session()->has('user')) {
        return redirect('/login');
    }

    $path = base_path('note.txt');

    return view('notes', ['note' => File::exists($path) ? File::get($path) : '']);
});

Route::post('/', function (Request $request) {
    if (! $request->session()->has('user')) {
        return redirect('/login');
    }

    File::put(base_path('note.txt'), $request->input('content', ''));

    return redirect('/');
});
