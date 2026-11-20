<?php

use Illuminate\Support\Str;

return [

    // Session

    'driver' => env('SESSION_DRIVER', 'database'),

    // Session

    'lifetime' => (int) env('SESSION_LIFETIME', 120),

    'expire_on_close' => env('SESSION_EXPIRE_ON_CLOSE', false),

    // Session

    'encrypt' => env('SESSION_ENCRYPT', false),

    // Session

    'files' => storage_path('framework/sessions'),

    // Session

    'connection' => env('SESSION_CONNECTION'),

    // Session

    'table' => env('SESSION_TABLE', 'sessions'),

    // Session

    'store' => env('SESSION_STORE'),

    // Session

    'lottery' => [2, 100],

    // Session

    'cookie' => env(
        'SESSION_COOKIE',
        Str::slug((string) env('APP_NAME', 'laravel')).'-session'
    ),

    // Session

    'path' => env('SESSION_PATH', '/'),

    // Session

    'domain' => env('SESSION_DOMAIN'),

    // Session

    'secure' => env('SESSION_SECURE_COOKIE'),

    // Session

    'http_only' => env('SESSION_HTTP_ONLY', true),

    // Session

    'same_site' => env('SESSION_SAME_SITE', 'lax'),

    // Session

    'partitioned' => env('SESSION_PARTITIONED_COOKIE', false),

    // Session

    'serialization' => 'json',

];
