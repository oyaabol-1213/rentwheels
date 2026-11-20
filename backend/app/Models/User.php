<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

// Users
class User extends Authenticatable
{
    use Notifiable;

    protected $table = 'users';
    const UPDATED_AT = null;           // table only has created_at

    protected $fillable = ['name', 'email', 'password', 'phone', 'profile_image'];
    protected $hidden = ['password'];
    protected $casts = ['email_verified_at' => 'datetime'];

    // Users
    public function hasVerifiedEmail(): bool
    {
        return $this->email_verified_at !== null;
    }

    // Users
    public function getRememberTokenName() { return ''; }
}
