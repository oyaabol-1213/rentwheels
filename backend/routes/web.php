<?php

use Illuminate\Support\Facades\Route;

// Web Routes
$serveApp = function () {
    $index = public_path('index.html');
    abort_unless(file_exists($index), 404, 'Frontend build not found. Run `npm run build` in /frontend.');
    return response()->file($index);
};

Route::get('/{any?}', $serveApp)->where('any', '^(?!api|uploads|needs|css).*$');
