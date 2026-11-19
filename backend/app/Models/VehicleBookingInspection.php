<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VehicleBookingInspection extends Model
{
    protected $fillable = [
        'vehicle_booking_id',
        'stage',
        'odometer_km',
        'fuel_level',
        'condition_notes',
        'keys_confirmed',
        'customer_acknowledged',
        'recorded_by',
    ];

    protected $casts = [
        'odometer_km' => 'integer',
        'keys_confirmed' => 'boolean',
        'customer_acknowledged' => 'boolean',
    ];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(VehicleBooking::class, 'vehicle_booking_id');
    }
}
