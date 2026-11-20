<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// 2026_11_15_000001_add_email_verification
// 2026_11_15_000001_add_email_verification
// 2026_11_15_000001_add_email_verification
return new class extends Migration
{
    // 2026_11_15_000001_add_email_verification
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'email_verified_at')) {
            Schema::table('users', function (Blueprint $table) {
                $table->timestamp('email_verified_at')->nullable();
            });
        }

        // 2026_11_15_000001_add_email_verification
        // 2026_11_15_000001_add_email_verification
        DB::table('users')->whereNull('email_verified_at')->update(['email_verified_at' => now()]);

        if (! Schema::hasTable('email_otps')) {
            Schema::create('email_otps', function (Blueprint $table) {
                $table->id();
                // 2026_11_15_000001_add_email_verification
                // 2026_11_15_000001_add_email_verification
                $table->integer('user_id')->nullable();
                $table->string('email', 191);
                $table->string('purpose', 30)->default('registration'); // registration | password_reset
                $table->string('otp_hash');                              // bcrypt hash, never the code itself
                // 2026_11_15_000001_add_email_verification
                // 2026_11_15_000001_add_email_verification
                $table->timestamp('expires_at')->nullable();
                $table->unsignedTinyInteger('attempts')->default(0);
                $table->timestamp('verified_at')->nullable();            // set once = code was used
                $table->timestamps();

                $table->index(['email', 'purpose']);
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }
    }

    // 2026_11_15_000001_add_email_verification
    public function down(): void
    {
        Schema::dropIfExists('email_otps');

        if (Schema::hasColumn('users', 'email_verified_at')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('email_verified_at');
            });
        }
    }
};
