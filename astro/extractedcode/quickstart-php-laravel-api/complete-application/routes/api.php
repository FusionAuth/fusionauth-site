<?php

use App\Http\Middleware\FusionAuth;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;

$welcome = ['00000000-0000-0000-0000-000000000001' => ['uuid' => '00000000-0000-0000-0000-000000000001', 'userId' => '00000000-0000-0000-0000-222222222222', 'text' => 'Welcome to the forum.']];

Route::get('/read', function () use ($welcome) {
    return array_values(Cache::get('posts', $welcome));
})->middleware(FusionAuth::class.':free,premium');

Route::post('/write', function (Request $request) use ($welcome) {
    $posts = Cache::get('posts', $welcome);
    $uuid = $request->input('uuid');
    $userId = $request->attributes->get('auth')->sub;
    if (isset($posts[$uuid]) && $posts[$uuid]['userId'] !== $userId) {
        return response()->json(['error' => 'You may edit only your own posts.'], 403);
    }
    $posts[$uuid] = ['uuid' => $uuid, 'userId' => $userId, 'text' => $request->input('text')];
    Cache::forever('posts', $posts);

    return response()->json('Write successful');
})->middleware(FusionAuth::class.':premium');
