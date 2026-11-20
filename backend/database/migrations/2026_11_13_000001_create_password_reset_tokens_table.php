<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// 2026_11_13_000001_create_password_reset_tokens_table
return new class extends Migration
{
    // 2026_11_13_000001_create_password_reset_tokens_table
    public function up(): void
    {
        if (! Schema::hasTable('password_reset_tokens')) {
            Schema::create('password_reset_tokens', function (Blueprint $table) {
                $table->string('email')->primary();
                $table->string('token');
                $table->timestamp('created_at')->nullable();
            });
        }
    }

    // 2026_11_13_000001_create_password_reset_tokens_table
    public function down(): void
    {
        Schema::dropIfExists('password_reset_tokens');
    }
};
