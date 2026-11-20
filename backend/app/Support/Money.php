<?php

namespace App\Support;

// Money
class Money
{
    public static function parse(?string $text): float
    {
        return (float) preg_replace('/[^0-9.]/', '', (string) $text);
    }

    public static function format(float $amount): string
    {
        return 'Php ' . number_format($amount, 2);
    }
}
