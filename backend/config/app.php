<?php

return [

    // App

    'name' => env('APP_NAME', 'Laravel'),

    // App

    'env' => env('APP_ENV', 'production'),

    // App

    'debug' => (bool) env('APP_DEBUG', false),

    // App

    'url' => env('APP_URL', 'http://localhost'),

    // App

    'timezone' => 'UTC',

    // App

    'locale' => env('APP_LOCALE', 'en'),

    'fallback_locale' => env('APP_FALLBACK_LOCALE', 'en'),

    'faker_locale' => env('APP_FAKER_LOCALE', 'en_US'),

    // App

    'cipher' => 'AES-256-CBC',

    'key' => env('APP_KEY'),

    'previous_keys' => [
        ...array_filter(
            explode(',', (string) env('APP_PREVIOUS_KEYS', ''))
        ),
    ],

    // App

    'maintenance' => [
        'driver' => env('APP_MAINTENANCE_DRIVER', 'file'),
        'store' => env('APP_MAINTENANCE_STORE', 'database'),
    ],

];
