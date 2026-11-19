<?php

return [
    'deposit_percent' => (int) env('BOOKING_DEPOSIT_PERCENT', 50),
    'gcash_recipient' => env('GCASH_RECIPIENT_NAME', 'I** AN***O S.'),
    'gcash_qr_image' => env('GCASH_QR_IMAGE', '/needs/gcash-qr.jpg'),
];
