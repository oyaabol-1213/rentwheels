<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Customer reviews displayed on the public home page. */
class Review extends Model
{
    protected $table = 'reviews';
    const UPDATED_AT = null;
    protected $fillable = ['user_id', 'reviewer_name', 'rating', 'review_text', 'status'];

    public function user() { return $this->belongsTo(User::class); }
}
