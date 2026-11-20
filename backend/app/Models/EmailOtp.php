<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

// Email OTP
class EmailOtp extends Model
{
    protected $table = 'email_otps';

    protected $fillable = ['user_id', 'email', 'purpose', 'otp_hash', 'expires_at', 'attempts', 'verified_at'];

    // Email OTP
    protected $hidden = ['otp_hash'];

    protected $casts = [
        'expires_at' => 'datetime',
        'verified_at' => 'datetime',
        'attempts' => 'integer',
    ];
}
