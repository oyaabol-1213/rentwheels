<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BookingPayment extends Model
{
    protected $fillable = [
        'booking_type',
        'booking_id',
        'booking_reference',
        'transaction_reference',
        'payment_method',
        'total_amount',
        'deposit_amount',
        'amount_due',
        'amount_paid',
        'submitted_amount',
        'gcash_reference',
        'receipt_path',
        'payment_date',
        'status',
        'rejection_reason',
        'verified_by',
        'guest_token_hash',
        'submitted_at',
        'verified_at',
    ];

    protected $casts = [
        'total_amount' => 'decimal:2',
        'deposit_amount' => 'decimal:2',
        'amount_due' => 'decimal:2',
        'amount_paid' => 'decimal:2',
        'submitted_amount' => 'decimal:2',
        'submitted_at' => 'datetime',
        'verified_at' => 'datetime',
        'payment_date' => 'date',
    ];

    public function events(): HasMany
    {
        return $this->hasMany(BookingPaymentEvent::class)->orderBy('created_at');
    }
}
