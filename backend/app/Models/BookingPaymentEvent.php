<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BookingPaymentEvent extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'booking_payment_id',
        'transaction_reference',
        'action',
        'amount',
        'gcash_reference',
        'receipt_path',
        'payment_date',
        'actor_type',
        'actor_id',
        'reason',
        'created_at',
    ];

    protected $casts = ['amount' => 'decimal:2', 'created_at' => 'datetime'];
}
