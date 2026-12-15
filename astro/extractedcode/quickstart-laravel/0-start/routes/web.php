<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    $path = base_path('note.txt');

    return view('notes', ['note' => File::exists($path) ? File::get($path) : '']);
});

Route::post('/', function (Request $request) {
    File::put(base_path('note.txt'), $request->input('content', ''));

    return redirect('/');
});
