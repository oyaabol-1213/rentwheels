<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminAuditLog extends Model
{
    protected $table = 'admin_audit_logs';
    const UPDATED_AT = null;

    protected $fillable = ['actor_type', 'actor_id', 'action', 'entity_type', 'entity_id', 'details'];
    protected $casts = ['details' => 'array'];
}
